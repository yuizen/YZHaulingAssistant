import { MapNode, ShowLocationCoord, SystemName, Vector3M } from '../types';
import { STARMAP_SYSTEMS } from '../data/starmapData';

const SYSTEMS: SystemName[] = ['Stanton', 'Pyro', 'Nyx'];

/**
 * Parses Star Citizen `/showlocation` output (copied to clipboard by typing `/showlocation` in chat).
 * Supports:
 *  - `Coordinates: x:12850457093.12 y:-10042.5 z:502.3`
 *  - `x: 12850457093 y: 0 z: 0`
 *  - `12850457093, 0, 0` or `12850457093 0 0`
 */
export function parseShowLocationText(raw: string): Vector3M | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Format 1: labeled x:..., y:..., z:...
  const xMatch = trimmed.match(/x\s*[:=]\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/i);
  const yMatch = trimmed.match(/y\s*[:=]\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/i);
  const zMatch = trimmed.match(/z\s*[:=]\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/i);
  if (xMatch && yMatch && zMatch) {
    const x = Number(xMatch[1]);
    const y = Number(yMatch[1]);
    const z = Number(zMatch[1]);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      return { x, y, z };
    }
  }

  // Format 2: three plain numbers separated by commas, semicolons, or whitespace
  const bare = trimmed.replace(/^coordinates\s*[:=]?\s*/i, '');
  const parts = bare.split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 3) {
    const nums = parts.map((p) => Number(p));
    if (nums.every((n) => Number.isFinite(n))) {
      return { x: nums[0], y: nums[1], z: nums[2] };
    }
  }

  return null;
}

/**
 * Returns the 3D position in meters of a MapNode, preferring exact VerseGuide coordsM
 * and falling back to polar projection (`realGm`, `angle`, `z = 0`).
 */
export function getNodeCoordsM(node: MapNode): Vector3M {
  if (node.coordsM) return node.coordsM;
  const rM = node.realGm * 1e9;
  return {
    x: rM * Math.cos(node.angle),
    y: rM * Math.sin(node.angle),
    z: 0,
  };
}

/**
 * Computes exact 3D Euclidean distance in Gm between a meter coordinate and a MapNode.
 */
export function getDistanceGmFromCoordToNode(coord: Vector3M, node: MapNode): number {
  const target = getNodeCoordsM(node);
  const dx = coord.x - target.x;
  const dy = coord.y - target.y;
  const dz = coord.z - target.z;
  const distM = Math.sqrt(dx * dx + dy * dy + dz * dz);
  return Math.round((distM / 1e9) * 10) / 10;
}

/**
 * Computes exact 3D Euclidean distance in Gm between two MapNodes.
 */
export function getDistanceGmBetweenNodes(n1?: MapNode, n2?: MapNode): number {
  if (!n1 || !n2) return 0;
  if (n1.id === n2.id) return 0.2;
  const a = getNodeCoordsM(n1);
  const b = getNodeCoordsM(n2);
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  const distM = Math.sqrt(dx * dx + dy * dy + dz * dz);
  return Math.round((distM / 1e9) * 10) / 10;
}

/**
 * Resolves a `/showlocation` coordinate to the nearest body in `STARMAP_SYSTEMS`.
 * Searches `preferredSystem` first if supplied (since `/showlocation` omits system name),
 * and falls back across all systems if none is provided.
 */
export function resolveShowLocation(
  coords: Vector3M,
  options?: { preferredSystem?: SystemName; raw?: string }
): ShowLocationCoord {
  const searchSystems: SystemName[] = options?.preferredSystem
    ? [options.preferredSystem]
    : SYSTEMS;

  let bestNode: MapNode | null = null;
  let bestDistM = Infinity;

  const scan = (systemsToScan: SystemName[]) => {
    for (const sys of systemsToScan) {
      for (const node of STARMAP_SYSTEMS[sys].nodes) {
        // Prefer nodes with exact VerseGuide coordsM when matching `/showlocation`
        const hasExact = Boolean(node.coordsM);
        if (!hasExact && bestNode?.coordsM) continue;
        const target = getNodeCoordsM(node);
        const dx = coords.x - target.x;
        const dy = coords.y - target.y;
        const dz = coords.z - target.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < bestDistM) {
          bestDistM = d;
          bestNode = node;
        }
      }
    }
  };

  scan(searchSystems);
  // If preferred system gave nothing with exact coords, broaden to all systems
  if (!bestNode) {
    scan(SYSTEMS);
  }

  const matchedNode = bestNode as MapNode | null;
  return {
    x: coords.x,
    y: coords.y,
    z: coords.z,
    system: matchedNode?.system || options?.preferredSystem,
    nearestBodyId: matchedNode?.id,
    nearestBodyName: matchedNode?.name,
    distanceFromBodyKm: Number.isFinite(bestDistM) ? Math.round(bestDistM / 1000) : undefined,
    raw: options?.raw,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Parses raw `/showlocation` text and resolves it to a `ShowLocationCoord`.
 */
export function parseAndResolveShowLocation(
  raw: string,
  preferredSystem?: SystemName
): ShowLocationCoord | null {
  const coords = parseShowLocationText(raw);
  if (!coords) return null;
  return resolveShowLocation(coords, { preferredSystem, raw: raw.trim() });
}
