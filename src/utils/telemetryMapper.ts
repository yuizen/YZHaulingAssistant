import {
  CalibratedLegRecord,
  HaulingTelemetrySnapshot,
  SystemName,
} from '../types';
import { findLocationEntry } from '../data/commoditiesData';
import { SHIPS_PRESETS } from '../data/shipsData';

export const CALIBRATED_LEGS_STORAGE_KEY = 'yx_calibrated_legs_v1';

const VALID_SYSTEMS: SystemName[] = ['Stanton', 'Pyro', 'Nyx'];
const VALID_QT_STATES = new Set([
  'UNSPECIFIED',
  'OFF',
  'IDLE',
  'ALIGNING',
  'TRAVELING',
  'COOLDOWN',
]);

/**
 * Safely validates and normalizes an incoming WebSocket JSON payload from the desktop bridge.
 */
export function parseTelemetrySnapshot(raw: string): HaulingTelemetrySnapshot | null {
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return null;
    if (obj.protocolVersion !== 1) return null;

    const snap: HaulingTelemetrySnapshot = {
      protocolVersion: 1,
      bridgeConnectedToGame: Boolean(obj.bridgeConnectedToGame),
    };

    if (obj.location && typeof obj.location === 'object') {
      snap.location = {
        system: typeof obj.location.system === 'string' ? obj.location.system : undefined,
        name: typeof obj.location.name === 'string' ? obj.location.name : undefined,
      };
    } else if (obj.location === null) {
      snap.location = null;
    }

    if (obj.ship && typeof obj.ship === 'object') {
      snap.ship = {
        name: typeof obj.ship.name === 'string' ? obj.ship.name : undefined,
        className: typeof obj.ship.className === 'string' ? obj.ship.className : undefined,
      };
    } else if (obj.ship === null) {
      snap.ship = null;
    }

    const rawUec = obj.uecBalance ?? obj.uec_balance;
    if (typeof rawUec === 'number' && Number.isFinite(rawUec)) {
      snap.uecBalance = rawUec;
    }

    const rawQt = obj.quantumTravel ?? obj.quantum_travel;
    if (rawQt && typeof rawQt === 'object') {
      const qtState = typeof rawQt.state === 'string'
        ? rawQt.state.toUpperCase().replace(/^QUANTUM_TRAVEL_STATE_/, '')
        : 'UNSPECIFIED';
      const rawDest = rawQt.destinationName ?? rawQt.destination_name ?? rawQt.destination?.display_name ?? rawQt.destination?.displayName;
      const rawDistM = rawQt.remainingDistanceM ?? rawQt.remaining_distance_m;
      const rawEta = rawQt.etaSeconds ?? rawQt.eta_seconds;
      snap.quantumTravel = {
        state: (VALID_QT_STATES.has(qtState) ? qtState : 'UNSPECIFIED') as NonNullable<
          HaulingTelemetrySnapshot['quantumTravel']
        >['state'],
        destinationName: typeof rawDest === 'string' ? rawDest : undefined,
        remainingDistanceM:
          typeof rawDistM === 'number' && Number.isFinite(rawDistM) ? rawDistM : undefined,
        etaSeconds:
          typeof rawEta === 'number' && Number.isFinite(rawEta) ? rawEta : undefined,
      };
    } else if (rawQt === null) {
      snap.quantumTravel = null;
    }

    const rawContract = obj.trackedContract ?? obj.tracked_contract;
    if (rawContract && typeof rawContract === 'object') {
      const details = rawContract.details && typeof rawContract.details === 'object' ? rawContract.details : null;
      const curObj =
        rawContract.currentObjective && typeof rawContract.currentObjective === 'object'
          ? rawContract.currentObjective
          : rawContract.current_objective && typeof rawContract.current_objective === 'object'
          ? rawContract.current_objective
          : null;
      const cId = rawContract.contractId ?? rawContract.contract_id ?? details?.contract_id ?? details?.contractId;
      const cTitle = rawContract.title ?? details?.title;
      const cGiver = rawContract.giverName ?? rawContract.giver_name ?? details?.giver_name ?? details?.giverName;
      const cObjText =
        rawContract.currentObjectiveText ??
        rawContract.current_objective_text ??
        curObj?.text ??
        curObj?.display_text;
      const cCompleted =
        rawContract.objectivesCompleted ??
        rawContract.objectives_completed ??
        details?.objectives_completed ??
        details?.objectivesCompleted;
      const cTotal =
        rawContract.objectivesTotal ??
        rawContract.objectives_total ??
        details?.objectives_total ??
        details?.objectivesTotal;
      const cEnds =
        rawContract.endsAtUnixMs ??
        rawContract.ends_at_unix_ms ??
        details?.ends_at_unix_ms ??
        details?.endsAtUnixMs;
      const cPayout =
        rawContract.payout ??
        rawContract.reward ??
        rawContract.rewardUec ??
        rawContract.reward_uec ??
        details?.payout ??
        details?.reward ??
        details?.reward_uec ??
        details?.rewardUec;
      const cRev = rawContract.revision ?? 0;

      snap.trackedContract = {
        revision: typeof cRev === 'number' && Number.isFinite(cRev) ? cRev : 0,
        contractId: typeof cId === 'string' && cId.trim() ? cId.trim() : undefined,
        title: typeof cTitle === 'string' && cTitle.trim() ? cTitle.trim() : undefined,
        giverName: typeof cGiver === 'string' && cGiver.trim() ? cGiver.trim() : undefined,
        currentObjectiveText: typeof cObjText === 'string' && cObjText.trim() ? cObjText.trim() : undefined,
        objectivesCompleted:
          typeof cCompleted === 'number' && Number.isFinite(cCompleted) ? cCompleted : undefined,
        objectivesTotal:
          typeof cTotal === 'number' && Number.isFinite(cTotal) ? cTotal : undefined,
        endsAtUnixMs:
          typeof cEnds === 'number' && Number.isFinite(cEnds) ? cEnds : null,
        payout:
          typeof cPayout === 'number' && Number.isFinite(cPayout) && cPayout > 0 ? cPayout : null,
      };
    } else if (rawContract === null) {
      snap.trackedContract = null;
    }

    const rawShowLoc = obj.showLocation ?? obj.show_location;
    if (
      rawShowLoc &&
      typeof rawShowLoc === 'object' &&
      typeof rawShowLoc.x === 'number' &&
      typeof rawShowLoc.y === 'number' &&
      typeof rawShowLoc.z === 'number' &&
      Number.isFinite(rawShowLoc.x) &&
      Number.isFinite(rawShowLoc.y) &&
      Number.isFinite(rawShowLoc.z)
    ) {
      snap.showLocation = {
        x: rawShowLoc.x,
        y: rawShowLoc.y,
        z: rawShowLoc.z,
        raw: typeof rawShowLoc.raw === 'string' ? rawShowLoc.raw : undefined,
      };
    }

    return snap;
  } catch {
    return null;
  }
}

/**
 * Maps raw telemetry system/location strings into canonical app `SystemName` & station name.
 */
export function mapTelemetryLocation(loc?: HaulingTelemetrySnapshot['location']): {
  system?: SystemName;
  name?: string;
} {
  if (!loc) return {};
  let system: SystemName | undefined;
  if (loc.system) {
    const lower = loc.system.toLowerCase();
    system = VALID_SYSTEMS.find((s) => lower.includes(s.toLowerCase()));
  }

  let name: string | undefined;
  if (loc.name && loc.name.trim()) {
    const rawName = loc.name.trim();
    const known = findLocationEntry(rawName);
    if (known) {
      name = known.name;
      if (!system && known.system) system = known.system;
    } else {
      name = rawName;
    }
  }

  return { system, name };
}

interface NormalizedShipEntry {
  id: string;
  norm: string;
}

let cachedShipIndex: {
  exactMap: Map<string, string>;
  sortedEntries: NormalizedShipEntry[];
} | null = null;

/** Call whenever custom ships in localStorage are added, edited, or removed. */
export function invalidateTelemetryShipCache(): void {
  cachedShipIndex = null;
}

function getNormalizedShipIndex() {
  if (cachedShipIndex) return cachedShipIndex;

  let allShips = SHIPS_PRESETS;
  try {
    const saved = localStorage.getItem('yx_custom_ships_v1');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) allShips = [...SHIPS_PRESETS, ...parsed];
    }
  } catch {
    // ignore malformed custom ship storage
  }

  const exactMap = new Map<string, string>();
  const sortedEntries: NormalizedShipEntry[] = [];
  for (const s of allShips) {
    const norm = s.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!exactMap.has(norm)) exactMap.set(norm, s.id);
    if (norm.length >= 3) sortedEntries.push({ id: s.id, norm });
  }
  sortedEntries.sort((a, b) => b.norm.length - a.norm.length);

  cachedShipIndex = { exactMap, sortedEntries };
  return cachedShipIndex;
}

/**
 * Matches a Star Citizen vehicle display name or internal class_name to a preset/custom ship ID.
 */
export function mapTelemetryShipId(ship?: HaulingTelemetrySnapshot['ship']): string | undefined {
  if (!ship) return undefined;
  const candidates = [ship.name, ship.className]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());

  if (candidates.length === 0) return undefined;

  const { exactMap, sortedEntries } = getNormalizedShipIndex();

  for (const cand of candidates) {
    const exactId = exactMap.get(cand);
    if (exactId) return exactId;
  }

  // Fuzzy token containment (longest ship name first to avoid matching "C2" over "C2 Hercules")
  for (const cand of candidates) {
    for (const entry of sortedEntries) {
      if (cand.includes(entry.norm) || entry.norm.includes(cand)) {
        return entry.id;
      }
    }
  }

  return undefined;
}

/**
 * Extracts `current / total` SCU progress from a HUD objective line such as
 * `"Deliver Carbon to Ruin Station above Pyro VI: 230/460 SCU"`.
 */
export function parseObjectiveScuProgress(
  text?: string
): { current: number; total: number } | null {
  if (!text) return null;
  const m = text.match(/\b(\d+)\s*\/\s*(\d+)\s*SCU\b/i);
  if (!m) return null;
  const current = parseInt(m[1], 10);
  const total = parseInt(m[2], 10);
  if (!Number.isFinite(current) || !Number.isFinite(total) || total <= 0) return null;
  return { current, total };
}

export function normalizeLegEndpointKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function makeLegCacheKey(fromName: string, toName: string): string {
  const a = normalizeLegEndpointKey(fromName);
  const b = normalizeLegEndpointKey(toName);
  return a <= b ? `${a}::${b}` : `${b}::${a}`;
}

export function loadCalibratedLegs(): Record<string, CalibratedLegRecord> {
  try {
    const raw = localStorage.getItem(CALIBRATED_LEGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCalibratedLeg(
  existing: Record<string, CalibratedLegRecord>,
  fromName: string,
  toName: string,
  distanceGm: number
): Record<string, CalibratedLegRecord> {
  if (!fromName || !toName || !Number.isFinite(distanceGm) || distanceGm <= 0.1 || distanceGm > 500) {
    return existing;
  }
  const key = makeLegCacheKey(fromName, toName);
  const prev = existing[key];
  const samples = prev ? prev.samples + 1 : 1;
  // Running average weighted slightly toward recent observation
  const roundedGm = prev
    ? Math.round((((prev.distanceGm * Math.min(prev.samples, 4)) + distanceGm) / (Math.min(prev.samples, 4) + 1)) * 10) / 10
    : Math.round(distanceGm * 10) / 10;

  const next: Record<string, CalibratedLegRecord> = {
    ...existing,
    [key]: {
      fromKey: normalizeLegEndpointKey(fromName),
      toKey: normalizeLegEndpointKey(toName),
      distanceGm: roundedGm,
      samples,
      updatedAt: new Date().toISOString(),
    },
  };
  try {
    localStorage.setItem(CALIBRATED_LEGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}
