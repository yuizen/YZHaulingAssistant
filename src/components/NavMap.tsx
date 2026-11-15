import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { SystemName, HaulingContract, MapNode } from '../types';
import { STARMAP_SYSTEMS } from '../data/starmapData';
import { getCargoElevatorType, findLocationEntry } from '../data/commoditiesData';
import { RouteMissionTimer, getStoredNavTimerElapsedSec, resetStoredNavTimer } from './RouteMissionTimer';
import { ZoomIn, ZoomOut, RotateCcw, X, Navigation, Compass, CheckCircle2, MapPin, Check, Sparkles, Layers } from 'lucide-react';

interface NavMapProps {
  contracts: HaulingContract[];
  onRemoveFromTruck: (contractId: string) => void;
  truckCount: number;
  currentShipLocation?: string | null;
  onOpenSelectLocation?: () => void;
  onSelectLocation?: (locationName: string) => void;
  onToggleLocationStop?: (contractId: string, stopId: string) => void;
  onToggleLocationByName?: (locationName: string, type: 'pickup' | 'destination', desiredCompleted?: boolean) => void;
  onFinalizeCompletedRoute?: (contractIds: string[], durationSec?: number) => void;
}

export interface OptimizedWaypoint {
  orderIndex: number;
  type: 'load' | 'unload';
  location: string;
  commodity: string;
  contractName: string;
  contractId: string;
  stopId?: string;
  scu: number;
  completed: boolean;
  nodeMatch?: MapNode;
  distFromPrevGm: number;
  isNextTarget: boolean;
  combinedCount?: number;
  subStops?: {
    contractId: string;
    contractName: string;
    stopId?: string;
    scu: number;
    commodity: string;
    completed: boolean;
  }[];
}

export const NavMap: React.FC<NavMapProps> = ({
  contracts,
  onRemoveFromTruck,
  truckCount,
  currentShipLocation = 'Starlight Service Station',
  onOpenSelectLocation,
  onSelectLocation,
  onToggleLocationStop,
  onToggleLocationByName,
  onFinalizeCompletedRoute,
}) => {
  const [selectedSystem, setSelectedSystem] = useState<SystemName>('Pyro');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hoveredNode, setHoveredNode] = useState<MapNode | null>(null);
  const [selectedNode, setSelectedNode] = useState<MapNode | null>(null);

  const [timerResetTrigger, setTimerResetTrigger] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);

  const currentSystemData = STARMAP_SYSTEMS[selectedSystem];

  // Memoized per-system node resolver (O(1) cached hits)
  const findNodeForLocation = useCallback((locName: string, systemData = currentSystemData): MapNode => {
    if (!locName) return systemData.nodes[0];
    const lower = locName.toLowerCase().trim();

    // Tier 1: Direct match in primary nodes
    const directPrimary = systemData.nodes.find(
      (n) => lower.includes(n.name.toLowerCase()) || n.name.toLowerCase().includes(lower)
    );
    if (directPrimary) return directPrimary;

    // Tier 2: Direct match in subStations
    const directSub = systemData.nodes.find(
      (n) => n.subStations?.some((s) => lower.includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(lower))
    );
    if (directSub) return directSub;

    // Tier 3: O(1) cross-reference via indexed location database
    const known = findLocationEntry(locName);
    if (known && known.planet) {
      const planetLower = known.planet.toLowerCase();
      const planetNode = systemData.nodes.find(
        (n) => n.name.toLowerCase().includes(planetLower) || planetLower.includes(n.name.toLowerCase())
      );
      if (planetNode) return planetNode;
    }

    // Tier 4: Keyword orbital heuristics for Stanton, Pyro, and Nyx
    // Stanton
    if (lower.includes('hurston') || lower.includes('everus') || lower.includes('lorville') || lower.includes('hdms') || lower.includes('hur-l')) {
      const hNode = systemData.nodes.find((n) => n.id === 'hurston');
      if (hNode) return hNode;
    }
    if (lower.includes('crusader') || lower.includes('seraphim') || lower.includes('orison') || lower.includes('grim hex') || lower.includes('brio') || lower.includes('cru-l') || lower.includes('daymar') || lower.includes('cellin') || lower.includes('yela')) {
      const cNode = systemData.nodes.find((n) => n.id === 'crusader');
      if (cNode) return cNode;
    }
    if (lower.includes('arccorp') || lower.includes('baijini') || lower.includes('area18') || lower.includes('wala') || lower.includes('lyria') || lower.includes('arc-l')) {
      const aNode = systemData.nodes.find((n) => n.id === 'arccorp');
      if (aNode) return aNode;
    }
    if (lower.includes('microtech') || lower.includes('tressler') || lower.includes('new babbage') || lower.includes('rayari') || lower.includes('calliope') || lower.includes('clio') || lower.includes('euterpe') || lower.includes('mic-l')) {
      const mNode = systemData.nodes.find((n) => n.id === 'microtech');
      if (mNode) return mNode;
    }

    // Pyro
    if (lower.includes('terminus') || lower.includes('endgame') || lower.includes('ruin') || lower.includes('dudley') || lower.includes('megumi') || lower.includes('rat')) {
      const termNode = systemData.nodes.find((n) => n.id === 'terminus' || n.name.toLowerCase().includes('terminus'));
      if (termNode) return termNode;
    }
    if (lower.includes('bloom') || lower.includes('checkmate') || lower.includes('patch') || lower.includes('starlight')) {
      const bloomNode = systemData.nodes.find((n) => n.id === 'bloom' || n.name.toLowerCase().includes('bloom'));
      if (bloomNode) return bloomNode;
    }
    if (lower.includes('monox')) {
      const monoxNode = systemData.nodes.find((n) => n.id === 'monox' || n.name.toLowerCase().includes('monox'));
      if (monoxNode) return monoxNode;
    }
    if (lower.includes('gaslight') || lower.includes('pyro v') || lower.includes('ignis') || lower.includes('vatra') || lower.includes('adir') || lower.includes('fairo') || lower.includes('fuego') || lower.includes('vuur')) {
      const pyroVNode = systemData.nodes.find((n) => n.id === 'pyro_v' || n.name.toLowerCase().includes('pyro v'));
      if (pyroVNode) return pyroVNode;
    }
    if (lower.includes('orbituary') || lower.includes('pyro iv')) {
      const pyro4Node = systemData.nodes.find((n) => n.id === 'pyro_iv' || n.name.toLowerCase().includes('pyro iv'));
      if (pyro4Node) return pyro4Node;
    }

    // Nyx
    if (lower.includes('delamar') || lower.includes('levski')) {
      const delamarNode = systemData.nodes.find((n) => n.id === 'delamar');
      if (delamarNode) return delamarNode;
    }
    if (lower.includes('nyx i') || lower.includes('minerals extraction')) {
      const nyx1Node = systemData.nodes.find((n) => n.id === 'nyx_i');
      if (nyx1Node) return nyx1Node;
    }
    if (lower.includes('nyx ii') || lower.includes('acidic')) {
      const nyx2Node = systemData.nodes.find((n) => n.id === 'nyx_ii');
      if (nyx2Node) return nyx2Node;
    }
    if (lower.includes('nyx iii') || lower.includes('deep core')) {
      const nyx3Node = systemData.nodes.find((n) => n.id === 'nyx_iii');
      if (nyx3Node) return nyx3Node;
    }

    // Tier 5: Zero-drop fallback to primary system node
    return systemData.nodes[0];
  }, [currentSystemData]);

  // Filter active truck contracts
  const truckContracts = useMemo(
    () => contracts.filter((c) => c.inTruck && c.status !== 'completed'),
    [contracts]
  );

  // Auto-switch system based on currentShipLocation or truck contracts
  useEffect(() => {
    if (currentShipLocation) {
      const loc = findLocationEntry(currentShipLocation);
      if (loc && loc.system) {
        setSelectedSystem(loc.system);
        return;
      }
    }

    const hasPyro = truckContracts.some(
      (c) =>
        c.system === 'Pyro' ||
        c.payloads.some((p) =>
          (p.origin + (p.destination || '')).toLowerCase().includes('ruin') ||
          (p.origin + (p.destination || '')).toLowerCase().includes('starlight') ||
          (p.origin + (p.destination || '')).toLowerCase().includes('gaslight') ||
          (p.origin + (p.destination || '')).toLowerCase().includes('orbituary') ||
          (p.origin + (p.destination || '')).toLowerCase().includes('endgame') ||
          (p.origin + (p.destination || '')).toLowerCase().includes('patch')
        )
    );
    if (hasPyro) {
      setSelectedSystem('Pyro');
    }
  }, [currentShipLocation, truckContracts]);

  // Center coordinates
  const centerX = 360;
  const centerY = 270;

  // Helper to compute Euclidean distance in map coordinates between two nodes
  const getNodeMapDistance = (n1?: MapNode, n2?: MapNode): number => {
    if (!n1 || !n2) return 9999;
    if (n1.id === n2.id) return 0;
    const x1 = centerX + n1.orbitRadius * Math.cos(n1.angle);
    const y1 = centerY + n1.orbitRadius * Math.sin(n1.angle);
    const x2 = centerX + n2.orbitRadius * Math.cos(n2.angle);
    const y2 = centerY + n2.orbitRadius * Math.sin(n2.angle);
    return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
  };

  // Helper to compute real VerseGuide GM distance
  const getGmDistance = (n1?: MapNode, n2?: MapNode): number => {
    if (!n1 || !n2) return 0;
    if (n1.id === n2.id) return 0.2;
    const r1 = n1.realGm;
    const r2 = n2.realGm;
    const deltaAngle = Math.abs(n2.angle - n1.angle);
    const dist = Math.sqrt(r1 * r1 + r2 * r2 - 2 * r1 * r2 * Math.cos(deltaAngle));
    return Math.round(dist * 10) / 10;
  };

  // Identify Player's Current Location Node
  const shipNode = useMemo(() => {
    return findNodeForLocation(currentShipLocation || '');
  }, [currentShipLocation, findNodeForLocation]);

  // Compute Density-First Multi-Stop Route Optimization
  // User Requirement:
  // "Optimize route by how many pickups or delivery in that location. Example: Endgame have 4 pickups and Patch City have 2 pickups then Endgame should be first and so on."
  const { optimizedWaypoints, totalRouteGm, nextTargetWaypoint } = useMemo(() => {
    // 1. Gather all raw stops from truck contracts in current system
    interface RawStop {
      type: 'load' | 'unload';
      location: string;
      commodity: string;
      contractName: string;
      contractId: string;
      stopId?: string;
      scu: number;
      completed: boolean;
      nodeMatch: MapNode;
    }

    const rawPickups: RawStop[] = [];
    const rawDestinations: RawStop[] = [];

    for (const c of truckContracts) {
      for (const p of c.payloads) {
        if (p.pickups && p.pickups.length > 0) {
          for (const pick of p.pickups) {
            const match = findNodeForLocation(pick.location);
            rawPickups.push({
              type: 'load',
              location: pick.location,
              commodity: pick.commodity || p.commodity,
              contractName: c.name,
              contractId: c.id,
              stopId: pick.id,
              scu: pick.scu,
              completed: pick.completed,
              nodeMatch: match,
            });
          }
        } else if (p.origin) {
          const match = findNodeForLocation(p.origin);
          rawPickups.push({
            type: 'load',
            location: p.origin,
            commodity: p.commodity,
            contractName: c.name,
            contractId: c.id,
            scu: p.qtySCU,
            completed: c.containers.some((box) => box.collected),
            nodeMatch: match,
          });
        }

        if (p.destinations && p.destinations.length > 0) {
          for (const dest of p.destinations) {
            const match = findNodeForLocation(dest.location);
            rawDestinations.push({
              type: 'unload',
              location: dest.location,
              commodity: dest.commodity || p.commodity,
              contractName: c.name,
              contractId: c.id,
              stopId: dest.id,
              scu: dest.scu,
              completed: dest.completed,
              nodeMatch: match,
            });
          }
        } else if (p.destination) {
          const match = findNodeForLocation(p.destination);
          rawDestinations.push({
            type: 'unload',
            location: p.destination,
            commodity: p.commodity,
            contractName: c.name,
            contractId: c.id,
            scu: p.qtySCU,
            completed: c.status === 'completed',
            nodeMatch: match,
          });
        }
      }
    }

    interface CombinedStop {
      type: 'load' | 'unload';
      location: string;
      commodity: string;
      contractName: string;
      contractId: string;
      stopId?: string;
      scu: number;
      completed: boolean;
      nodeMatch: MapNode;
      combinedCount: number;
      subStops: {
        contractId: string;
        contractName: string;
        stopId?: string;
        scu: number;
        commodity: string;
        completed: boolean;
      }[];
    }

    // Combine multiple stops with the same location and same type (pickup or delivery)
    const combineStopsByLocation = (stops: RawStop[]): CombinedStop[] => {
      const groups: Record<string, RawStop[]> = {};
      for (const s of stops) {
        const key = s.location.trim().toLowerCase();
        if (!groups[key]) {
          groups[key] = [];
        }
        groups[key].push(s);
      }

      return Object.values(groups).map((group) => {
        const first = group[0];
        const totalSCU = group.reduce((sum, item) => sum + item.scu, 0);
        const allCompleted = group.every((item) => item.completed);
        const commodities = Array.from(new Set(group.map((item) => item.commodity)));
        const commodityLabel = commodities.length === 1 ? commodities[0] : commodities.join(', ');
        const contractNames = Array.from(new Set(group.map((item) => item.contractName)));
        const contractNameLabel =
          contractNames.length === 1
            ? contractNames[0]
            : `${contractNames.length} Contracts (${contractNames.join(' + ')})`;

        return {
          type: first.type,
          location: first.location,
          commodity: commodityLabel,
          contractName: contractNameLabel,
          contractId: first.contractId,
          stopId: group.length === 1 ? first.stopId : undefined,
          scu: totalSCU,
          completed: allCompleted,
          nodeMatch: first.nodeMatch,
          combinedCount: group.length,
          subStops: group.map((s) => ({
            contractId: s.contractId,
            contractName: s.contractName,
            stopId: s.stopId,
            scu: s.scu,
            commodity: s.commodity,
            completed: s.completed,
          })),
        };
      });
    };

    // Combine stops sharing the same location - guaranteed zero drop since nodeMatch is always defined
    const systemPickups = combineStopsByLocation(rawPickups);
    const systemDestinations = combineStopsByLocation(rawDestinations);

    if (systemPickups.length === 0 && systemDestinations.length === 0) {
      return { optimizedWaypoints: [], totalRouteGm: 0, nextTargetWaypoint: null };
    }

    // Density-First Multi-Contract Dispatch Algorithm:
    // Sorts stops by combinedCount DESCENDING (highest density hubs first: e.g. 4 pickups at Endgame before 2 at Patch City)
    // Within the same density tier, sorts via Nearest-Neighbor Quantum Travel distance to preserve flight efficiency.
    const sequenceStopsByDensityAndDistance = (
      stops: CombinedStop[],
      startNode?: MapNode
    ): CombinedStop[] => {
      let currentLoc = startNode;
      const remaining = [...stops];
      const result: CombinedStop[] = [];

      // Extract unique combinedCount tiers descending (e.g. [4, 2, 1])
      const uniqueCounts = Array.from(new Set(remaining.map((s) => s.combinedCount))).sort(
        (a, b) => b - a
      );

      for (const count of uniqueCounts) {
        // Collect all stops belonging to this density tier
        const tier = remaining.filter((s) => s.combinedCount === count);
        while (tier.length > 0) {
          let bestIdx = 0;
          let minDist = 999999;
          for (let i = 0; i < tier.length; i++) {
            const dist = getNodeMapDistance(currentLoc, tier[i].nodeMatch);
            if (dist < minDist) {
              minDist = dist;
              bestIdx = i;
            }
          }
          const [nextStop] = tier.splice(bestIdx, 1);
          result.push(nextStop);
          currentLoc = nextStop.nodeMatch;
        }
      }

      return result;
    };

    // 1. Sequence all pickups by density descending, starting from departure base
    const orderedPickups = sequenceStopsByDensityAndDistance(systemPickups, shipNode);

    // 2. Sequence all destinations by density descending, starting from the final pickup location
    const lastPickupNode = orderedPickups.length > 0 ? orderedPickups[orderedPickups.length - 1].nodeMatch : shipNode;
    const orderedDestinations =
      systemDestinations.length === 1
        ? systemDestinations
        : sequenceStopsByDensityAndDistance(systemDestinations, lastPickupNode);

    // Combined route: all pickups first, followed by deliveries
    const orderedStops: CombinedStop[] = [...orderedPickups, ...orderedDestinations];

    // Find first uncompleted stop as "next target"
    const nextTargetIdx = orderedStops.findIndex((s) => !s.completed);

    let totalGm = 0;
    const finalWaypoints: OptimizedWaypoint[] = orderedStops.map((stop, idx) => {
      const prevNode = idx === 0 ? shipNode : orderedStops[idx - 1].nodeMatch;
      const legDist = getGmDistance(prevNode, stop.nodeMatch);
      totalGm += legDist;

      return {
        ...stop,
        orderIndex: idx + 1,
        distFromPrevGm: legDist,
        isNextTarget: idx === nextTargetIdx,
        combinedCount: stop.combinedCount,
        subStops: stop.subStops,
      };
    });

    const targetWp = nextTargetIdx !== -1 ? finalWaypoints[nextTargetIdx] : null;

    return {
      optimizedWaypoints: finalWaypoints,
      totalRouteGm: Math.round(totalGm * 10) / 10,
      nextTargetWaypoint: targetWp,
    };
  }, [truckContracts, currentSystemData, shipNode]);

  const hasAnyCompleted = optimizedWaypoints.length > 0 && optimizedWaypoints.some((wp) => wp.completed);
  const isAllRouteCompleted = optimizedWaypoints.length > 0 && optimizedWaypoints.every((wp) => wp.completed);
  const completedWaypointsCount = useMemo(
    () => optimizedWaypoints.filter((w) => w.completed).length,
    [optimizedWaypoints]
  );

  // Finalize completed mission: marks contracts complete, records elapsed duration, removes from ship & map, and resets timer
  const handleFinalizeMission = () => {
    const contractIdsToFinalize = truckContracts.map((c) => c.id);
    const elapsedSec = getStoredNavTimerElapsedSec();
    if (onFinalizeCompletedRoute) {
      onFinalizeCompletedRoute(contractIdsToFinalize, elapsedSec);
    } else {
      contractIdsToFinalize.forEach((id) => onRemoveFromTruck(id));
    }
    resetStoredNavTimer();
    setTimerResetTrigger((n) => n + 1);
  };

  // Mouse pan handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setZoom((prev) => Math.min(Math.max(0.4, prev + delta), 2.5));
  };

  const handleDoubleClick = () => {
    setZoom((prev) => (prev < 1.6 ? prev + 0.4 : 1));
  };

  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div className="h-full flex flex-col space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-scifi text-2xl font-bold tracking-wider text-slate-100 uppercase flex items-center gap-2">
            <span>NAV MAP & ROUTE OPTIMIZER</span>
            <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/40 font-normal">
              NEAREST NEIGHBOR TSP
            </span>
          </h1>
          <p className="text-xs tracking-widest text-slate-400 font-mono mt-0.5">
            STAR CITIZEN · REAL ORBITAL RADII & QUANTUM TRAVEL TELEMETRY
          </p>
        </div>

        {/* Current Location button & status */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSelectLocation}
            className="px-3.5 py-1.5 rounded-xl bg-[#111e33] hover:bg-[#182b4a] border border-teal-500/40 hover:border-teal-400 text-teal-300 text-xs font-mono font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm"
          >
            <Navigation className="w-3.5 h-3.5 text-teal-400" />
            <span>Ship Location: <strong className="text-white underline">{currentShipLocation || 'Set Location'}</strong></span>
          </button>

          <button
            type="button"
            onClick={onOpenSelectLocation}
            className="px-3 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/50 text-purple-200 text-xs font-mono font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-purple-400" />
            <span>Re-Optimize</span>
          </button>
        </div>
      </div>

      {/* 1. Full-Width Interactive Starmap Viewport */}
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        className="w-full h-[540px] lg:h-[620px] 2xl:h-[720px] bg-[#080e1b] border border-[#1b2b45] rounded-2xl relative overflow-hidden select-none cursor-grab active:cursor-grabbing flex flex-col shadow-[0_8px_30px_rgba(0,0,0,0.5)]"
      >
          {/* Top Left System Selector Tabs */}
          <div className="absolute top-4 left-4 z-20 flex flex-col gap-1.5">
            {(['Stanton', 'Pyro', 'Nyx'] as SystemName[]).map((sys) => {
              const isActive = selectedSystem === sys;
              return (
                <button
                  key={sys}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedSystem(sys);
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-mono font-bold tracking-wider flex items-center gap-2 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#38d9b9] text-[#05171a] shadow-[0_0_12px_rgba(56,217,185,0.4)]'
                      : 'bg-[#0e1728]/90 border border-[#1d2d48] text-slate-300 hover:text-white hover:bg-[#14233c]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isActive ? 'bg-[#05171a]' : 'bg-slate-500'
                    }`}
                  />
                  <span>{sys.toUpperCase()}</span>
                </button>
              );
            })}
          </div>

          {/* Central distance badge or Completed Route Finalizer */}
          {optimizedWaypoints.length > 0 && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 text-center flex flex-col items-center gap-1.5">
              {isAllRouteCompleted ? (
                <button
                  type="button"
                  onClick={handleFinalizeMission}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-mono text-xs font-black tracking-wider uppercase transition-all shadow-[0_0_20px_rgba(52,211,153,0.6)] flex items-center gap-2 cursor-pointer border border-emerald-300 pointer-events-auto animate-pulse"
                >
                  <CheckCircle2 className="w-4 h-4 stroke-[3]" />
                  <span>CONTRACT COMPLETE · CLEAR SHIP & MAP</span>
                </button>
              ) : (
                <div className="pointer-events-none">
                  <span className="text-[10px] uppercase font-mono tracking-widest text-slate-400 block mb-0.5">
                    OPTIMIZED ROUTE · {selectedSystem.toUpperCase()}
                  </span>
                  <div className="px-3.5 py-1 rounded-lg bg-[#111c2e]/90 border border-amber-500/40 text-amber-300 font-mono text-xs font-bold shadow-[0_0_12px_rgba(245,158,11,0.2)]">
                    ≈ {totalRouteGm} GM {totalRouteGm > 0 ? `(${(totalRouteGm / 149.6).toFixed(2)} AU)` : ''} · {optimizedWaypoints.length} STOPS
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Interactive Celestial Body & Station Inspector */}
          {selectedNode && (
            <div
              className="absolute top-4 right-4 z-30 w-80 sm:w-96 max-h-[85%] overflow-y-auto bg-[#0a1222]/95 backdrop-blur-md border border-[#203656] rounded-2xl p-4 shadow-2xl text-xs font-mono space-y-3 pointer-events-auto animate-fadeIn"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#182942]">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: selectedNode.color || '#38d9b9' }} />
                    <h4 className="font-scifi text-base font-bold text-white tracking-wide">{selectedNode.name}</h4>
                  </div>
                  <p className="text-[10px] text-slate-400 capitalize mt-0.5">{selectedNode.type} · {selectedNode.system} System</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNode(null)}
                  className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-[#14233c] cursor-pointer"
                  title="Close Inspector"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quick orbital metrics */}
              <div className="grid grid-cols-2 gap-2 bg-[#060c18] p-2.5 rounded-xl border border-[#142236] text-[11px]">
                <div>
                  <span className="text-slate-500 block text-[9px] uppercase font-bold">Orbit Distance</span>
                  <span className="text-amber-300 font-bold">{selectedNode.realGm} GM {selectedNode.realAU ? `(${selectedNode.realAU} AU)` : ''}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[9px] uppercase font-bold">Jurisdiction</span>
                  <span className="text-teal-300 font-bold truncate block">{selectedNode.faction || selectedNode.security}</span>
                </div>
              </div>

              {selectedNode.description && (
                <p className="text-[11px] text-slate-300 leading-relaxed bg-[#0c1626] p-2.5 rounded-xl border border-[#182a44]">
                  {selectedNode.description}
                </p>
              )}

              {/* Sub-Stations & Surface Outposts List */}
              {selectedNode.subStations && selectedNode.subStations.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    <span>SURFACE & ORBITAL FACILITIES ({selectedNode.subStations.length})</span>
                  </div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {selectedNode.subStations.map((sub) => {
                      const isElevatorExt = (sub.cargoElevator || getCargoElevatorType(sub.name)) === 'external';
                      return (
                        <div key={sub.id} className="p-2.5 rounded-xl bg-[#080f1e] border border-[#17263d] space-y-1.5">
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="min-w-0">
                              <span className="font-bold text-slate-100 truncate block text-[12px]">{sub.name}</span>
                              <span className="text-[10px] text-slate-400 capitalize">{sub.type} · {sub.faction || 'Independent'}</span>
                            </div>
                            <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0 ${
                              isElevatorExt
                                ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 shadow-sm'
                                : 'bg-amber-950/80 text-amber-300 border border-amber-500/40'
                            }`}>
                              {isElevatorExt ? 'EXT ELEVATOR' : 'HANGAR ONLY'}
                            </span>
                          </div>
                          {sub.description && (
                            <p className="text-[10px] text-slate-400 line-clamp-2 leading-relaxed">
                              {sub.description}
                            </p>
                          )}
                          {onSelectLocation && (
                            <div className="pt-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() => onSelectLocation(sub.name)}
                                className="text-[10px] text-teal-300 hover:text-white underline cursor-pointer font-bold"
                              >
                                Set As Ship Location
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SVG Map Canvas */}
          <svg
            className="w-full h-full"
            viewBox="0 0 720 540"
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              {/* Radial gradient for central star */}
              <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
                <stop offset="30%" stopColor={currentSystemData.starColor} stopOpacity="0.9" />
                <stop offset="70%" stopColor={currentSystemData.starColor} stopOpacity="0.3" />
                <stop offset="100%" stopColor={currentSystemData.starColor} stopOpacity="0" />
              </radialGradient>

              {/* Animated flight path marching-ants style */}
              <style>{`
                @keyframes marchingAnts {
                  from {
                    stroke-dashoffset: 24;
                  }
                  to {
                    stroke-dashoffset: 0;
                  }
                }
                .marching-ants-active {
                  stroke-dasharray: 6 6;
                  animation: marchingAnts 1.2s linear infinite;
                }
                .marching-ants-pending {
                  stroke-dasharray: 5 5;
                  animation: marchingAnts 2s linear infinite;
                }
              `}</style>
            </defs>

            {/* Transform Group for Pan & Zoom */}
            <g
              transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}
              style={{ transformOrigin: '360px 270px' }}
            >
              {/* Background fine grid */}
              <g opacity="0.08">
                {Array.from({ length: 15 }).map((_, i) => (
                  <line
                    key={`h-${i}`}
                    x1="-500"
                    y1={i * 80 - 300}
                    x2="1300"
                    y2={i * 80 - 300}
                    stroke="#38d9b9"
                    strokeWidth="1"
                  />
                ))}
                {Array.from({ length: 20 }).map((_, i) => (
                  <line
                    key={`v-${i}`}
                    x1={i * 80 - 300}
                    y1="-500"
                    x2={i * 80 - 300}
                    y2="1100"
                    stroke="#38d9b9"
                    strokeWidth="1"
                  />
                ))}
              </g>

              {/* Orbit rings */}
              {currentSystemData.nodes.map((node) => (
                <circle
                  key={`orbit-${node.id}`}
                  cx={centerX}
                  cy={centerY}
                  r={node.orbitRadius}
                  fill="none"
                  stroke="#1c2c44"
                  strokeWidth="1"
                  strokeDasharray={node.type === 'gateway' ? '3 3' : 'none'}
                  opacity={node.type === 'gateway' ? 0.35 : 0.6}
                />
              ))}

              {/* Central Star */}
              <circle
                cx={centerX}
                cy={centerY}
                r={26}
                fill="url(#starGlow)"
              />
              <circle
                cx={centerX}
                cy={centerY}
                r={12}
                fill={currentSystemData.starColor}
              />
              <text
                x={centerX}
                y={centerY + 34}
                textAnchor="middle"
                className="font-scifi text-[10px] font-bold tracking-widest fill-slate-400 select-none uppercase"
              >
                {currentSystemData.name}
              </text>

              {/* Waypoint Trajectory Flight Paths */}
              {/* User requested:
                  - Solid line for completed legs
                  - Dotted line for upcoming legs
                  - Glow/indicator on the next location */}
              {optimizedWaypoints.length > 0 && (() => {
                // Prepend player's ship node as origin if known
                const pathNodes: { x: number; y: number; isCompleted: boolean; isNextTarget: boolean }[] = [];

                if (shipNode) {
                  pathNodes.push({
                    x: centerX + shipNode.orbitRadius * Math.cos(shipNode.angle),
                    y: centerY + shipNode.orbitRadius * Math.sin(shipNode.angle),
                    isCompleted: true,
                    isNextTarget: false,
                  });
                }

                for (const wp of optimizedWaypoints) {
                  if (wp.nodeMatch) {
                    pathNodes.push({
                      x: centerX + wp.nodeMatch.orbitRadius * Math.cos(wp.nodeMatch.angle),
                      y: centerY + wp.nodeMatch.orbitRadius * Math.sin(wp.nodeMatch.angle),
                      isCompleted: wp.completed,
                      isNextTarget: wp.isNextTarget,
                    });
                  }
                }

                // Render segment by segment
                return pathNodes.map((pt, i) => {
                  if (i === 0) return null;
                  const prev = pathNodes[i - 1];

                  // If this destination point is completed: SOLID glowing line
                  const isSolid = pt.isCompleted;
                  const isNextLeg = pt.isNextTarget;

                  return (
                    <g key={`leg-${i}`}>
                      {/* Lightweight glow underlay if completed (no expensive SVG blur filter) */}
                      {isSolid && (
                        <line
                          x1={prev.x}
                          y1={prev.y}
                          x2={pt.x}
                          y2={pt.y}
                          stroke="#38d9b9"
                          strokeWidth="6"
                          strokeLinecap="round"
                          opacity="0.18"
                        />
                      )}
                      <line
                        x1={prev.x}
                        y1={prev.y}
                        x2={pt.x}
                        y2={pt.y}
                        stroke={isSolid ? '#38d9b9' : isNextLeg ? '#f59e0b' : '#a855f7'}
                        strokeWidth={isSolid ? 2.5 : isNextLeg ? 2.5 : 1.5}
                        strokeDasharray={isSolid ? undefined : isNextLeg ? '6 6' : '5 5'}
                        className={isSolid ? undefined : isNextLeg ? 'marching-ants-active' : 'marching-ants-pending'}
                        opacity={isSolid ? 1 : isNextLeg ? 0.95 : 0.6}
                      />
                    </g>
                  );
                });
              })()}

              {/* Player Ship Current Position Marker */}
              {shipNode && (
                <g transform={`translate(${centerX + shipNode.orbitRadius * Math.cos(shipNode.angle) - 20}, ${centerY + shipNode.orbitRadius * Math.sin(shipNode.angle) - 20})`}>
                  {/* Stationary centered pulse */}
                  <circle cx={20} cy={20} r={12} fill="none" stroke="#38d9b9" strokeWidth="1.5">
                    <animate attributeName="r" from="10" to="24" dur="2s" repeatCount="indefinite" />
                    <animate attributeName="opacity" from="0.6" to="0" dur="2s" repeatCount="indefinite" />
                  </circle>
                  <circle cx={20} cy={20} r={9} fill="#0b1726" stroke="#38d9b9" strokeWidth="2" />
                  <polygon points="20,13 25,25 20,22 15,25" fill="#38d9b9" />
                  <text x={20} y={35} textAnchor="middle" className="text-[8px] font-mono font-bold fill-teal-300 select-none">
                    YOUR SHIP
                  </text>
                </g>
              )}

              {/* Celestial Bodies & Stations */}
              {currentSystemData.nodes.map((node) => {
                const posX = centerX + node.orbitRadius * Math.cos(node.angle);
                const posY = centerY + node.orbitRadius * Math.sin(node.angle);

                // Check if this node has active waypoint(s)
                const nodeWaypoints = optimizedWaypoints.filter(
                  (w) => w.nodeMatch?.id === node.id
                );
                const activeStop = nodeWaypoints[0];
                const hasNextTarget = nodeWaypoints.some((w) => w.isNextTarget);
                const isAllCompleted = nodeWaypoints.length > 0 && nodeWaypoints.every((w) => w.completed);
                const isGateway = node.type === 'gateway';

                return (
                  <g
                    key={node.id}
                    className="cursor-pointer transition-transform duration-200"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedNode(node);
                    }}
                    onMouseEnter={() => setHoveredNode(node)}
                    onMouseLeave={() => setHoveredNode(null)}
                  >
                    {/* User requested: Radar Ping Ripple & Target Indicator strictly centered on target */}
                    {hasNextTarget && (
                      <g>
                        {/* Concentric stationary ripples */}
                        <circle
                          cx={posX}
                          cy={posY}
                          r={node.size + 4}
                          fill="none"
                          stroke="#38d9b9"
                          strokeWidth="2"
                        >
                          <animate
                            attributeName="r"
                            from={node.size + 4}
                            to={node.size + 24}
                            dur="1.8s"
                            repeatCount="indefinite"
                          />
                          <animate
                            attributeName="opacity"
                            from="0.85"
                            to="0"
                            dur="1.8s"
                            repeatCount="indefinite"
                          />
                        </circle>
                        <circle
                          cx={posX}
                          cy={posY}
                          r={node.size + 4}
                          fill="none"
                          stroke="#38d9b9"
                          strokeWidth="1.5"
                        >
                          <animate
                            attributeName="r"
                            from={node.size + 4}
                            to={node.size + 24}
                            begin="0.9s"
                            dur="1.8s"
                            repeatCount="indefinite"
                          />
                          <animate
                            attributeName="opacity"
                            from="0.85"
                            to="0"
                            begin="0.9s"
                            dur="1.8s"
                            repeatCount="indefinite"
                          />
                        </circle>
                        {/* Static dashed inner ring */}
                        <circle
                          cx={posX}
                          cy={posY}
                          r={node.size + 8}
                          fill="none"
                          stroke="#38d9b9"
                          strokeWidth="1.5"
                          strokeDasharray="3 3"
                          opacity="0.8"
                        />
                        {/* Target reticle ticks */}
                        <line x1={posX - node.size - 14} y1={posY} x2={posX - node.size - 5} y2={posY} stroke="#38d9b9" strokeWidth="2" />
                        <line x1={posX + node.size + 5} y1={posY} x2={posX + node.size + 14} y2={posY} stroke="#38d9b9" strokeWidth="2" />
                        <line x1={posX} y1={posY - node.size - 14} x2={posX} y2={posY - node.size - 5} stroke="#38d9b9" strokeWidth="2" />
                        <line x1={posX} y1={posY + node.size + 5} x2={posX} y2={posY + node.size + 14} stroke="#38d9b9" strokeWidth="2" />
                      </g>
                    )}

                    {/* Node celestial body */}
                    <circle
                      cx={posX}
                      cy={posY}
                      r={node.size}
                      fill={node.color}
                      stroke={
                        hasNextTarget
                          ? '#38d9b9'
                          : activeStop
                          ? isAllCompleted
                            ? '#38d9b9'
                            : activeStop.type === 'load'
                            ? '#38d9b9'
                            : '#c084fc'
                          : '#253b5c'
                      }
                      strokeWidth={hasNextTarget ? 3 : activeStop ? 2.5 : 1}
                      opacity={activeStop ? 1 : 0.9}
                      filter={hasNextTarget ? 'url(#glowTarget)' : undefined}
                    />

                    {/* Sub-station moons/satellites */}
                    {node.subStations?.slice(0, 4).map((sub, sidx) => {
                      const subAngle = node.angle + (sidx + 1) * 0.9;
                      const subX = posX + 22 * Math.cos(subAngle);
                      const subY = posY + 22 * Math.sin(subAngle);
                      return (
                        <g key={sub.id}>
                          <circle
                            cx={subX}
                            cy={subY}
                            r={3}
                            fill="#64748b"
                            opacity="0.75"
                          />
                          <text
                            x={subX + 5}
                            y={subY + 3}
                            className="text-[8px] font-mono fill-slate-400 select-none"
                          >
                            {sub.name}
                          </text>
                        </g>
                      );
                    })}

                    {/* Main Node Label */}
                    <text
                      x={posX}
                      y={posY - node.size - 6}
                      textAnchor="middle"
                      className={`font-mono select-none ${
                        isGateway
                          ? 'text-[10px] font-semibold fill-purple-300'
                          : hasNextTarget
                          ? 'text-[12px] font-bold fill-teal-200'
                          : 'text-[11px] font-bold fill-slate-200'
                      }`}
                    >
                      {node.name}
                    </text>

                    {/* Active Waypoint Badge Number */}
                    {activeStop && (
                      <g transform={`translate(${posX}, ${posY + node.size + 14})`}>
                        <circle
                          cx={0}
                          cy={0}
                          r={10}
                          fill={isAllCompleted ? '#092a2a' : hasNextTarget ? '#0a3536' : activeStop.type === 'load' ? '#0f2c31' : '#271938'}
                          stroke={isAllCompleted ? '#38d9b9' : hasNextTarget ? '#38d9b9' : activeStop.type === 'load' ? '#38d9b9' : '#c084fc'}
                          strokeWidth="2"
                        />
                        {isAllCompleted ? (
                          <path
                            d="M -3 0 L -1 3 L 4 -2"
                            fill="none"
                            stroke="#38d9b9"
                            strokeWidth="2"
                          />
                        ) : (
                          <text
                            x={0}
                            y={3.5}
                            textAnchor="middle"
                            className="text-[10px] font-mono font-bold fill-white select-none"
                          >
                            {activeStop.orderIndex}
                          </text>
                        )}

                        {/* NEXT TARGET Text Badge */}
                        {hasNextTarget && (
                          <g transform="translate(0, 16)">
                            <rect
                              x={-35}
                              y={-7}
                              width={70}
                              height={14}
                              rx={4}
                              fill="#0b2226"
                              stroke="#38d9b9"
                              strokeWidth={1}
                            />
                            <text
                              x={0}
                              y={3}
                              textAnchor="middle"
                              className="text-[8px] font-mono font-bold fill-teal-300 select-none"
                            >
                              NEXT TARGET
                            </text>
                          </g>
                        )}

                        {/* Combined Waypoint Badge on SVG */}
                        {activeStop.combinedCount && activeStop.combinedCount > 1 && (
                          <g transform={`translate(0, ${hasNextTarget ? 32 : 16})`}>
                            <rect
                              x={-42}
                              y={-7}
                              width={84}
                              height={14}
                              rx={4}
                              fill="#1e1b4b"
                              stroke="#818cf8"
                              strokeWidth={1}
                            />
                            <text
                              x={0}
                              y={3}
                              textAnchor="middle"
                              className="text-[8px] font-mono font-bold fill-indigo-200 select-none"
                            >
                              {activeStop.combinedCount}× COMBINED
                            </text>
                          </g>
                        )}
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Canvas Controls bottom bar */}
          <div className="absolute bottom-4 left-4 right-4 z-20 flex items-center justify-between text-xs font-mono text-slate-400 pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto bg-[#0a1222]/90 border border-[#1e2e48] rounded-xl px-2.5 py-1">
              <button
                onClick={() => setZoom((z) => Math.max(0.4, z - 0.2))}
                className="p-1 hover:text-white cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                onClick={() => setZoom((z) => Math.min(2.5, z + 0.2))}
                className="p-1 hover:text-white cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                onClick={handleReset}
                className="p-1 hover:text-white cursor-pointer"
                title="Reset View"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            <div className="hidden sm:block text-[11px] bg-[#0a1222]/90 border border-[#1e2e48] rounded-xl px-3 py-1">
              <span>drag: rotate scroll · zoom 2×click · reset</span>
            </div>

            {/* Legend */}
            <div className="flex items-center gap-3 bg-[#0a1222]/90 border border-[#1e2e48] rounded-xl px-3 py-1 text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#38d9b9]"></span>
                <span className="text-teal-300">load / completed</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#c084fc]"></span>
                <span className="text-purple-300">unload</span>
              </div>
            </div>
          </div>
        </div>

      {/* 2. Expansive Relocated Waypoint Manifest & Route Dispatch Deck (Full Width Below Starmap) */}
      <div className="w-full bg-[#080e1b] border border-[#1b2b45] rounded-2xl p-5 space-y-4 shadow-xl">
        {/* Manifest Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#182740]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-500/10 border border-teal-500/30 text-teal-400">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-scifi text-base font-bold tracking-wider text-white uppercase">
                  OPTIMIZED ROUTE MANIFEST · {selectedSystem.toUpperCase()}
                </h3>
                <span className="text-[11px] font-mono text-teal-300 bg-teal-500/15 px-2.5 py-0.5 rounded-full border border-teal-500/40 font-bold">
                  {optimizedWaypoints.length} WAYPOINTS
                </span>
                {isAllRouteCompleted ? (
                  <span className="text-[11px] font-mono text-emerald-300 bg-emerald-500/20 px-2.5 py-0.5 rounded-full border border-emerald-500/50 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    ALL LEGS DELIVERED (100%)
                  </span>
                ) : (
                  <span className="text-[11px] font-mono text-amber-300 bg-amber-500/15 px-2.5 py-0.5 rounded-full border border-amber-500/40 font-bold">
                    {optimizedWaypoints.filter((w) => w.completed).length} / {optimizedWaypoints.length} COMPLETED
                  </span>
                )}
              </div>
              <p className="text-xs font-mono text-slate-400 mt-0.5">
                Density-First Quantum Dispatch: High-volume multi-contract pickup hubs prioritized first to optimize cargo hold utilization.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="p-2 px-3 rounded-xl bg-[#0d1728] border border-[#1d3150] flex items-center gap-2 text-xs font-mono">
              <Navigation className="w-4 h-4 text-teal-400 shrink-0" />
              <span className="text-slate-500 text-[10px] uppercase font-bold">Base:</span>
              <span className="text-white font-bold">{currentShipLocation || 'Set Location'}</span>
              <button
                type="button"
                onClick={onOpenSelectLocation}
                className="text-[11px] text-teal-300 hover:text-white underline cursor-pointer ml-1"
              >
                Change
              </button>
            </div>

            <div className="p-2 px-3.5 rounded-xl bg-[#0d1728] border border-amber-500/30 text-amber-300 font-mono text-xs font-bold">
              Total Route: {totalRouteGm} GM
            </div>
          </div>
        </div>

        {/* All Route Legs Completed Celebration & Finalizer Card */}
        {isAllRouteCompleted && (
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-950/90 via-[#0a1b24] to-teal-950/90 border border-emerald-500/50 shadow-[0_0_30px_rgba(16,185,129,0.25)] flex flex-col md:flex-row md:items-center justify-between gap-4 animate-fadeIn">
            <div className="flex items-center gap-3.5">
              <div className="p-3 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shrink-0">
                <CheckCircle2 className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-scifi text-base font-bold text-white tracking-wide">
                    ALL LEGS DELIVERED · CONTRACT READY TO COMPLETE
                  </h4>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-300 font-bold border border-emerald-500/50">
                    100% COMPLETED
                  </span>
                </div>
                <p className="text-xs font-mono text-emerald-200/80 mt-1 leading-relaxed">
                  All pickup and delivery locations are fulfilled! Click below to complete your contract, archive to history, and unload your ship so it doesn&apos;t populate when you add your next haul.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleFinalizeMission}
              className="px-6 py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-mono text-xs font-black tracking-wider uppercase transition-all shadow-[0_0_20px_rgba(52,211,153,0.5)] flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>CONTRACT COMPLETE · CLEAR SHIP</span>
            </button>
          </div>
        )}

        {/* Empty state or Responsive 4-column / 3-column / 2-column grid of spacious waypoint cards */}
        {optimizedWaypoints.length === 0 ? (
          <div className="p-10 text-center text-xs font-mono text-slate-500 space-y-2 bg-[#091120] rounded-xl border border-[#142338]">
            <Compass className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-slate-400 font-bold">No active hauling contracts assigned to ship in {selectedSystem}.</p>
            <p className="text-[11px] text-slate-500">
              Go to Hauling or Truck View and click &quot;+ ADD TO SHIP&quot; to populate your Quantum flight route.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
            {optimizedWaypoints.map((wp) => {
              const isLoad = wp.type === 'load';
              const isDone = wp.completed;
              const isNext = wp.isNextTarget;
              const isCombined = Boolean(wp.combinedCount && wp.combinedCount > 1);

              return (
                <div
                  key={`${wp.orderIndex}-${wp.location}`}
                  className={`p-4 rounded-xl border text-xs font-mono transition-all flex flex-col justify-between space-y-3 ${
                    isNext
                      ? 'bg-[#0b1c25] border-teal-400/80 shadow-[0_0_20px_rgba(56,217,185,0.2)] ring-1 ring-teal-400/50'
                      : isDone
                      ? 'bg-[#09111c] border-[#162740] opacity-75'
                      : 'bg-[#0a1424] border-[#1d2f4a] hover:border-slate-500/60'
                  }`}
                >
                  {/* Card Header */}
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                            isDone
                              ? 'bg-teal-500/20 text-teal-300 border border-teal-500/50'
                              : isNext
                              ? 'bg-teal-400 text-[#05171a] font-black shadow-[0_0_10px_rgba(56,217,185,0.6)]'
                              : 'bg-[#15233a] text-slate-300 border border-slate-700'
                          }`}
                        >
                          {isDone ? '✓' : wp.orderIndex}
                        </span>

                        <div className="min-w-0">
                          <h4 className="font-bold text-white text-sm tracking-wide break-words">
                            {wp.location}
                          </h4>
                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            <span
                              className={`text-[9px] px-2 py-0.5 rounded font-mono font-bold uppercase tracking-wider ${
                                getCargoElevatorType(wp.location) === 'external'
                                  ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60'
                                  : 'bg-amber-950/80 text-amber-300 border border-amber-800/60'
                              }`}
                            >
                              {getCargoElevatorType(wp.location) === 'external' ? 'EXT ELEVATOR' : 'HANGAR ONLY'}
                            </span>
                            {isCombined && (
                              <span className="text-[9px] px-2 py-0.5 rounded font-mono font-bold bg-indigo-950/90 text-indigo-300 border border-indigo-700/80 flex items-center gap-1">
                                <Layers className="w-3 h-3 text-indigo-400" />
                                <span>{wp.combinedCount}× COMBINED {isLoad ? 'PICKUP' : 'DELIVERY'}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Leg Distance */}
                      <div className="text-right shrink-0">
                        <span className="text-amber-400 font-bold text-xs bg-amber-500/10 px-2 py-1 rounded border border-amber-500/20">
                          {wp.distFromPrevGm > 0 ? `+${wp.distFromPrevGm} GM` : '0 GM'}
                        </span>
                      </div>
                    </div>

                    {/* Cargo Summary Line */}
                    <div className="p-2.5 rounded-lg bg-[#060b13] border border-[#16253c] flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-black uppercase tracking-wider text-[11px] px-2 py-0.5 rounded ${
                            isLoad
                              ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                              : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                          }`}
                        >
                          {isLoad ? 'COLLECT' : 'DELIVER'}
                        </span>
                        <span className="text-slate-200 font-semibold">{wp.commodity}</span>
                      </div>
                      <span className="font-bold text-teal-300">{wp.scu} SCU</span>
                    </div>

                    {/* Merged Manifest (when multiple contracts share location) */}
                    {wp.subStops && wp.subStops.length > 1 && (
                      <div className="pt-2 pb-1 border-t border-[#16273f]/60 space-y-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold flex items-center justify-between">
                          <span>Merged Manifest ({wp.subStops.length} Contracts):</span>
                          <span className="text-teal-400 font-bold">{wp.scu} Total SCU</span>
                        </div>
                        <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
                          {wp.subStops.map((sub, i) => (
                            <div
                              key={i}
                              className="flex items-center justify-between text-[11px] font-mono text-slate-300 bg-[#070e1a] px-2.5 py-1 rounded border border-[#15253e]"
                            >
                              <span className="truncate max-w-[200px] text-slate-300 font-medium">
                                {sub.contractName}
                              </span>
                              <span className="text-teal-300 font-bold ml-2 shrink-0">
                                {sub.scu} SCU {sub.completed ? '✓' : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Card Action Footer */}
                  <div className="flex items-center justify-between pt-2 border-t border-[#182a44] mt-auto">
                    {isNext ? (
                      <span className="text-[10px] uppercase tracking-wider font-bold text-teal-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-teal-400 animate-spin" />
                        <span>NEXT TARGET</span>
                      </span>
                    ) : isDone ? (
                      <span className="text-[10px] uppercase tracking-wider text-teal-400 font-bold flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5" />
                        <span>COMPLETED</span>
                      </span>
                    ) : (
                      <span className="text-[10px] uppercase tracking-wider text-slate-500">
                        UPCOMING LEG
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (isCombined && onToggleLocationByName) {
                          onToggleLocationByName(wp.location, isLoad ? 'pickup' : 'destination', !isDone);
                        } else if (wp.stopId && onToggleLocationStop) {
                          onToggleLocationStop(wp.contractId, wp.stopId);
                        } else if (onToggleLocationByName) {
                          onToggleLocationByName(wp.location, isLoad ? 'pickup' : 'destination', !isDone);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono transition-all cursor-pointer shadow-sm ${
                        isDone
                          ? 'bg-[#142338] hover:bg-[#1c304d] text-slate-300 hover:text-white border border-slate-700'
                          : 'bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border border-teal-500/50 hover:border-teal-400 shadow-[0_0_12px_rgba(56,217,185,0.2)]'
                      }`}
                    >
                      {isDone
                        ? isCombined
                          ? 'Mark Pending (Undo)'
                          : 'Mark Pending'
                        : isCombined
                        ? isLoad
                          ? `Collect All (${wp.combinedCount})`
                          : `Deliver All (${wp.combinedCount})`
                        : isLoad
                        ? 'Mark Collected'
                        : 'Mark Delivered'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Active Ship Contracts Manifest Drawer */}
        {truckContracts.length > 0 && (
          <div className="pt-3 border-t border-[#182740] space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span className="font-bold text-slate-300">Active Ship Contracts Manifest ({truckContracts.length})</span>
              <span className="text-amber-400 font-bold">Route Length: {totalRouteGm} GM</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {truckContracts.map((c) => (
                <div
                  key={c.id}
                  className="p-2.5 rounded-xl bg-[#091120] border border-[#16253c] flex items-center justify-between text-xs font-mono"
                >
                  <div className="min-w-0">
                    <div className="text-white font-bold truncate">{c.name}</div>
                    <div className="text-[10px] text-teal-400 mt-0.5">
                      {c.payloads[0]?.qtySCU} SCU · {c.payout.toLocaleString()} aUEC
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveFromTruck(c.id)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 cursor-pointer ml-2 shrink-0 transition-colors"
                    title="Remove from ship"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Isolated Route Mission Timer Bottom HUD (Prevents 1s Starmap Re-renders) */}
      <RouteMissionTimer
        hasAnyCompleted={hasAnyCompleted}
        isAllRouteCompleted={isAllRouteCompleted}
        completedWaypointsCount={completedWaypointsCount}
        totalWaypointsCount={optimizedWaypoints.length}
        totalRouteGm={totalRouteGm}
        resetTrigger={timerResetTrigger}
      />
    </div>
  );
};
