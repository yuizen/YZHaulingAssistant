import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  SystemName,
  HaulingContract,
  MapNode,
  ShipPreset,
  RouteOptimizationMode,
  ShowLocationCoord,
  CalibratedLegRecord,
  TelemetryQuantumTravel,
} from '../types';
import { STARMAP_SYSTEMS } from '../data/starmapData';
import { getCargoElevatorType, getCargoElevatorLabel, getCargoElevatorTooltip, findLocationEntry } from '../data/commoditiesData';
import { getDistanceGmFromCoordToNode, getDistanceGmBetweenNodes } from '../utils/showLocationParser';
import { makeLegCacheKey } from '../utils/telemetryMapper';
import {
  SHIPS_PRESETS,
  getShipBays,
  getShipHaulingCapacity,
  getShipVaultCapacity,
  getShipManualOnlyCapacity,
} from '../data/shipsData';
import {
  SCU_SIZES,
  calculateContainerBreakdown,
  getContainerCountsFromBoxes,
  getContainerSizeCounts,
  mergeContainerSizeCounts,
  getSortedSizeCountEntries,
  autoDistributeCratesToBays,
  getShipMaxCountForSize,
  getContractDeliverySummary,
  getPayloadRemainingCargoCrates,
} from '../utils/cargoMath';
import { RouteMissionTimer, getStoredNavTimerElapsedSec, resetStoredNavTimer } from './RouteMissionTimer';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  X,
  Navigation,
  Compass,
  CheckCircle2,
  MapPin,
  Check,
  Sparkles,
  Layers,
  Box,
  AlertTriangle,
  ExternalLink,
  Rocket,
  Search,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface NavMapProps {
  contracts: HaulingContract[];
  onRemoveFromTruck: (contractId: string) => void;
  truckCount: number;
  currentShipLocation?: string | null;
  onOpenSelectLocation?: () => void;
  onSelectLocation?: (locationName: string) => void;
  onToggleLocationStop?: (contractId: string, stopId: string) => void;
  onToggleLocationByName?: (locationName: string, type: 'pickup' | 'destination', desiredCompleted?: boolean) => void;
  onPartialDeliverLocation?: (locationName: string) => void;
  onFinalizeCompletedRoute?: (contractIds: string[], durationSec?: number) => void;
  selectedShip?: ShipPreset;
  selectedShipId?: string;
  onSelectShipId?: (id: string) => void;
  routeOptMode?: RouteOptimizationMode;
  onChangeRouteOptMode?: (mode: RouteOptimizationMode) => void;
  showLocationCoord?: ShowLocationCoord | null;
  calibratedLegs?: Record<string, CalibratedLegRecord>;
  liveQuantumTravel?: TelemetryQuantumTravel | null;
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
  deliveredScu?: number;
  readyToDeliverScu?: number;
  toCollectScu?: number;
  hasMultiPickupSingleDelivery?: boolean;
  completed: boolean;
  nodeMatch?: MapNode;
  distFromPrevGm: number;
  isNextTarget: boolean;
  combinedCount?: number;
  containerCounts?: Record<number, number>;
  subStops?: {
    contractId: string;
    contractName: string;
    stopId?: string;
    scu: number;
    commodity: string;
    completed: boolean;
    deliveredScu?: number;
    collectedScu?: number;
    toCollectScu?: number;
    readyToDeliverScu?: number;
    deliveryState?: 'none' | 'partial' | 'full';
    hasMultiplePickupsOneDelivery?: boolean;
    containerCounts?: Record<number, number>;
    deliveredSizeCounts?: Record<number, number>;
    pendingSizeCounts?: Record<number, number>;
  }[];
}

export const NavMap: React.FC<NavMapProps> = React.memo(({
  contracts,
  onRemoveFromTruck,
  truckCount,
  currentShipLocation = 'Starlight Service Station',
  onOpenSelectLocation,
  onSelectLocation,
  onToggleLocationStop,
  onToggleLocationByName,
  onPartialDeliverLocation,
  onFinalizeCompletedRoute,
  selectedShip,
  selectedShipId,
  onSelectShipId,
  routeOptMode = 'density',
  onChangeRouteOptMode,
  showLocationCoord,
  calibratedLegs,
  liveQuantumTravel,
}) => {
  const DEFAULT_PITCH = 0.52;
  const [selectedSystem, setSelectedSystem] = useState<SystemName>('Pyro');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [yaw, setYaw] = useState(0);
  const [pitch, setPitch] = useState(DEFAULT_PITCH);
  const [dragMode, setDragMode] = useState<'rotate' | 'pan'>('rotate');
  const [dragAction, setDragAction] = useState<'rotate' | 'pan'>('rotate');
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hoveredNode, setHoveredNode] = useState<MapNode | null>(null);
  const [selectedNode, setSelectedNode] = useState<MapNode | null>(null);

  const [crateScope, setCrateScope] = useState<'accepted' | 'ship'>('accepted');
  const [isShipPickerOpen, setIsShipPickerOpen] = useState(false);
  const [shipSearch, setShipSearch] = useState('');
  const [showGridFit, setShowGridFit] = useState(false);
  const [showStarmap, setShowStarmap] = useState(false);

  const [timerResetTrigger, setTimerResetTrigger] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isShipPickerOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-nav-ship-dropdown="true"]')) {
        setIsShipPickerOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isShipPickerOpen]);

  const currentSystemData = STARMAP_SYSTEMS[selectedSystem];

  // Memoized per-system node resolver (O(1) cached hits)
  const findNodeForLocation = useCallback((locName: string, systemData = currentSystemData): MapNode => {
    if (!locName) return systemData.nodes[0];
    const lower = locName.toLowerCase().trim();

    // Tier 1a: Exact match on primary node name or id
    const exactPrimary = systemData.nodes.find(
      (n) => n.name.toLowerCase() === lower || n.id.toLowerCase() === lower
    );
    if (exactPrimary) return exactPrimary;

    // Tier 1b: Exact match on subStation name or id
    const exactSub = systemData.nodes.find(
      (n) => n.subStations?.some((s) => s.name.toLowerCase() === lower || s.id.toLowerCase() === lower)
    );
    if (exactSub) return exactSub;

    // Tier 1c: Primary node full name contained in input (longest name first)
    const primaryContained = [...systemData.nodes]
      .sort((a, b) => b.name.length - a.name.length)
      .find((n) => lower.includes(n.name.toLowerCase()));
    if (primaryContained) return primaryContained;

    // Tier 1d: Explicit Lagrange station codes and shorthand aliases
    const stantonLagrangeMatch = lower.match(/\b(hur|cru|arc|mic)[-\s]?l([1-5])\b/);
    if (stantonLagrangeMatch) {
      const targetId = `${stantonLagrangeMatch[1]}_l${stantonLagrangeMatch[2]}`;
      const lgNode = systemData.nodes.find((n) => n.id === targetId);
      if (lgNode) return lgNode;
    }

    const pyroLagrangeAliases: Array<[RegExp, string]> = [
      [/\b(checkmate|pyr2[-\s]?l4|pyro\s+(?:ii|2)[-\s]?l4)\b/, 'checkmate'],
      [/\b(starlight|pyr3[-\s]?l1|pyro\s+(?:iii|3)[-\s]?l1)\b/, 'starlight_bloom'],
      [/\b(patch\s+city|patch|pyr3[-\s]?l3|pyro\s+(?:iii|3)[-\s]?l3)\b/, 'patch_city'],
      [/\b(gaslight|pyr5[-\s]?l2|pyro\s+(?:v|5)[-\s]?l2)\b/, 'gaslight'],
      [/\b(rod's|rods\s+fuel|rods|pyr5[-\s]?l4|pyro\s+(?:v|5)[-\s]?l4)\b/, 'rods_v'],
      [/\b(rat's\s+nest|rats\s+nest|pyr5[-\s]?l5|pyro\s+(?:v|5)[-\s]?l5)\b/, 'rats_nest_v'],
      [/\b(endgame|pyr6[-\s]?l3|pyro\s+(?:vi|6)[-\s]?l3)\b/, 'endgame'],
      [/\b(dudley\s*(?:&|and)\s*daughters|pyr6[-\s]?l4|pyro\s+(?:vi|6)[-\s]?l4)\b/, 'dudley_daughters'],
      [/\b(megumi|pyr6[-\s]?l5|pyro\s+(?:vi|6)[-\s]?l5)\b/, 'megumi'],
    ];
    for (const [pattern, targetId] of pyroLagrangeAliases) {
      if (pattern.test(lower)) {
        const lgNode = systemData.nodes.find((n) => n.id === targetId);
        if (lgNode) return lgNode;
      }
    }

    // Tier 2a: Direct substring match in subStations (checked before reverse primary match
    // so e.g. "Dudley Outpost" resolves to Terminus instead of "Dudley & Daughters")
    const directSub = systemData.nodes.find(
      (n) => n.subStations?.some((s) => lower.includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(lower))
    );
    if (directSub) return directSub;

    // Tier 2b: Reverse substring match in primary nodes (for partial names like "Monox", "Bloom", "Terminus")
    const reversePrimary = systemData.nodes.find((n) => n.name.toLowerCase().includes(lower));
    if (reversePrimary) return reversePrimary;

    // Tier 3: O(1) cross-reference via indexed location database
    const known = findLocationEntry(locName);
    if (known && known.planet) {
      const planetLower = known.planet.toLowerCase();
      const planetNode = systemData.nodes.find(
        (n) => n.name.toLowerCase().includes(planetLower) || planetLower.includes(n.name.toLowerCase())
      );
      if (planetNode) return planetNode;
    }

    // Tier 4: Keyword planetary/moon heuristics for Stanton, Pyro, and Nyx
    // (Lagrange stations are resolved above and never collapse onto parent planets.)
    // Stanton
    if (lower.includes('hurston') || lower.includes('everus') || lower.includes('lorville') || lower.includes('hdms')) {
      const hNode = systemData.nodes.find((n) => n.id === 'hurston');
      if (hNode) return hNode;
    }
    if (lower.includes('crusader') || lower.includes('seraphim') || lower.includes('orison') || lower.includes('grim hex') || lower.includes('brio') || lower.includes('daymar') || lower.includes('cellin') || lower.includes('yela')) {
      const cNode = systemData.nodes.find((n) => n.id === 'crusader');
      if (cNode) return cNode;
    }
    if (lower.includes('arccorp') || lower.includes('baijini') || lower.includes('area18') || lower.includes('wala') || lower.includes('lyria')) {
      const aNode = systemData.nodes.find((n) => n.id === 'arccorp');
      if (aNode) return aNode;
    }
    if (lower.includes('microtech') || lower.includes('tressler') || lower.includes('new babbage') || lower.includes('rayari') || lower.includes('calliope') || lower.includes('clio') || lower.includes('euterpe')) {
      const mNode = systemData.nodes.find((n) => n.id === 'microtech');
      if (mNode) return mNode;
    }

    // Pyro
    if (lower.includes('terminus') || lower.includes('ruin')) {
      const termNode = systemData.nodes.find((n) => n.id === 'terminus' || n.name.toLowerCase().includes('terminus'));
      if (termNode) return termNode;
    }
    if (lower.includes('bloom') || lower.includes('orbituary')) {
      const bloomNode = systemData.nodes.find((n) => n.id === 'bloom' || n.name.toLowerCase().includes('bloom'));
      if (bloomNode) return bloomNode;
    }
    if (lower.includes('monox')) {
      const monoxNode = systemData.nodes.find((n) => n.id === 'monox' || n.name.toLowerCase().includes('monox'));
      if (monoxNode) return monoxNode;
    }
    if (lower.includes('pyro v') || lower.includes('ignis') || lower.includes('vatra') || lower.includes('adir') || lower.includes('fairo') || lower.includes('fuego') || lower.includes('vuur')) {
      const pyroVNode = systemData.nodes.find((n) => n.id === 'pyro_v' || n.name.toLowerCase().includes('pyro v'));
      if (pyroVNode) return pyroVNode;
    }
    if (lower.includes('pyro iv')) {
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

  // Filter active accepted contracts vs. active ship-plotted contracts
  const acceptedContracts = useMemo(
    () => contracts.filter((c) => c.status !== 'completed'),
    [contracts]
  );

  const truckContracts = useMemo(
    () => acceptedContracts.filter((c) => c.inTruck),
    [acceptedContracts]
  );

  // Resolve full fleet (presets + custom ships) and active vessel for sc-cargo.space grid fit validation
  const fleet = useMemo<ShipPreset[]>(() => {
    try {
      const saved = localStorage.getItem('yx_custom_ships_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return [...SHIPS_PRESETS, ...parsed];
        }
      }
    } catch {
      // Fall back to preset fleet
    }
    return SHIPS_PRESETS;
  }, [selectedShipId]);

  const activeShip = useMemo<ShipPreset>(() => {
    if (selectedShip) return selectedShip;
    if (selectedShipId) {
      const found = fleet.find((s) => s.id === selectedShipId);
      if (found) return found;
    }
    return fleet.find((s) => s.id === 'ironclad') || fleet[0];
  }, [selectedShip, selectedShipId, fleet]);

  const filteredFleet = useMemo(() => {
    const q = shipSearch.trim().toLowerCase();
    if (!q) return fleet;
    return fleet.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.manufacturer.toLowerCase().includes(q) ||
        s.cargoSCU.toString().includes(q) ||
        (s.isConcept && 'concept'.includes(q))
    );
  }, [fleet, shipSearch]);

  // Evaluate total SCU crate counts across TO BE COLLECTED vs ON SHIP + sc-cargo.space 3D grid fit
  const cargoFitTelemetry = useMemo(() => {
    const shipBays = getShipBays(activeShip);
    const haulableSCU = getShipHaulingCapacity(activeShip, false);
    const vaultSCU = getShipVaultCapacity(activeShip);
    const manualOnlySCU = getShipManualOnlyCapacity(activeShip);

    const shipMaxSizeCounts: Record<number, number> = {};
    for (const size of SCU_SIZES) {
      shipMaxSizeCounts[size] = getShipMaxCountForSize(shipBays, size, false);
    }

    let totalToCollectSCU = 0;
    let totalOnShipSCU = 0;

    for (const c of acceptedContracts) {
      c.payloads.forEach((_, pIdx) => {
        const res = getPayloadRemainingCargoCrates(c, pIdx, 32);
        totalToCollectSCU += res.toCollectSCU;
      });
    }

    for (const c of truckContracts) {
      c.payloads.forEach((_, pIdx) => {
        const res = getPayloadRemainingCargoCrates(c, pIdx, 32);
        totalOnShipSCU += res.inHoldSCU;
      });
    }

    const scopedContracts = crateScope === 'accepted' ? acceptedContracts : truckContracts;
    const rawCrates: { id: string; size: number; contractName: string }[] = [];
    const crateBreakdown: Record<number, number> = {
      32: 0,
      24: 0,
      16: 0,
      8: 0,
      4: 0,
      2: 0,
      1: 0,
    };
    let totalScopedSCU = 0;
    let totalDeliveredSCU = 0;
    let activeContractCount = 0;

    for (const c of scopedContracts) {
      let contractHasScopedCrates = false;
      c.payloads.forEach((_, pIdx) => {
        const remaining = getPayloadRemainingCargoCrates(c, pIdx, 32);
        totalDeliveredSCU += remaining.deliveredSCU;

        const matchingCrates = remaining.crates.filter((crate) =>
          crateScope === 'ship' ? crate.collected : !crate.collected
        );

        if (matchingCrates.length > 0) {
          contractHasScopedCrates = true;
        }

        matchingCrates.forEach((crate) => {
          totalScopedSCU += crate.size;
          crateBreakdown[crate.size] = (crateBreakdown[crate.size] || 0) + 1;
          rawCrates.push({
            id: `${c.id}::${crate.id}`,
            size: crate.size,
            contractName: c.name,
          });
        });
      });

      if (contractHasScopedCrates) {
        activeContractCount += 1;
      }
    }

    const { unassigned, unassignedReasons } = autoDistributeCratesToBays(
      shipBays,
      rawCrates,
      {},
      { allowSecureVault: false }
    );

    const offGridBySize: Record<number, { count: number; scu: number; reasons: string[] }> = {};
    let totalOffGridSCU = 0;

    for (const crate of unassigned) {
      totalOffGridSCU += crate.size;
      if (!offGridBySize[crate.size]) {
        offGridBySize[crate.size] = { count: 0, scu: 0, reasons: [] };
      }
      offGridBySize[crate.size].count += 1;
      offGridBySize[crate.size].scu += crate.size;
      const reason = unassignedReasons[crate.id];
      if (reason && !offGridBySize[crate.size].reasons.includes(reason)) {
        offGridBySize[crate.size].reasons.push(reason);
      }
    }

    const offGridEntries = SCU_SIZES.filter((size) => (offGridBySize[size]?.count || 0) > 0).map(
      (size) => ({
        size,
        count: offGridBySize[size].count,
        scu: offGridBySize[size].scu,
        reasons: offGridBySize[size].reasons,
      })
    );

    return {
      scopedContractCount: activeContractCount,
      totalToCollectSCU,
      totalOnShipSCU,
      totalScopedSCU,
      totalDeliveredSCU,
      totalCratesCount: rawCrates.length,
      haulableSCU,
      vaultSCU,
      manualOnlySCU,
      shipMaxSizeCounts,
      crateBreakdown,
      unassignedCount: unassigned.length,
      totalOffGridSCU,
      offGridBySize,
      offGridEntries,
      hasFitWarning: unassigned.length > 0 || totalScopedSCU > haulableSCU,
    };
  }, [crateScope, acceptedContracts, truckContracts, activeShip]);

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
        c.payloads.some((p) => {
          const combined = (p.origin + (p.destination || '')).toLowerCase();
          return (
            combined.includes('ruin') ||
            combined.includes('starlight') ||
            combined.includes('gaslight') ||
            combined.includes('orbituary') ||
            combined.includes('endgame') ||
            combined.includes('patch') ||
            combined.includes('checkmate') ||
            combined.includes('megumi') ||
            combined.includes('dudley & daughters') ||
            combined.includes("rat's nest") ||
            combined.includes("rod's")
          );
        })
    );
    if (hasPyro) {
      setSelectedSystem('Pyro');
    }
  }, [currentShipLocation, truckContracts]);

  // Center coordinates
  const centerX = 360;
  const centerY = 270;

  // Helper to compute exact 3D Euclidean GM distance (preferring calibrated QT legs when available)
  const getGmDistance = useCallback(
    (n1?: MapNode, n2?: MapNode, loc1Name?: string, loc2Name?: string): number => {
      if (!n1 || !n2) return 0;
      if (loc1Name && loc2Name && calibratedLegs) {
        const hit = calibratedLegs[makeLegCacheKey(loc1Name, loc2Name)];
        if (hit && hit.distanceGm > 0) return hit.distanceGm;
      }
      return getDistanceGmBetweenNodes(n1, n2);
    },
    [calibratedLegs]
  );

  // Identify Player's Current Location Node
  const shipNode = useMemo(() => {
    return findNodeForLocation(currentShipLocation || '');
  }, [currentShipLocation, findNodeForLocation]);

  // Use exact /showlocation (x, y, z) for the very first leg when it belongs to the active system
  const getStartDistanceGm = useCallback(
    (targetNode: MapNode, targetLocName: string): number => {
      if (showLocationCoord && (!showLocationCoord.system || showLocationCoord.system === selectedSystem)) {
        return getDistanceGmFromCoordToNode(showLocationCoord, targetNode);
      }
      return getGmDistance(shipNode, targetNode, currentShipLocation || undefined, targetLocName);
    },
    [showLocationCoord, selectedSystem, shipNode, currentShipLocation, getGmDistance]
  );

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
      containerCounts: Record<number, number>;
      deliveredScu: number;
      collectedScu: number;
      toCollectScu: number;
      readyToDeliverScu: number;
      deliveryState: 'none' | 'partial' | 'full';
      hasMultiplePickupsOneDelivery: boolean;
      deliveredSizeCounts: Record<number, number>;
      pendingSizeCounts: Record<number, number>;
    }

    const rawPickups: RawStop[] = [];
    const rawDestinations: RawStop[] = [];

    for (const c of truckContracts) {
      const boxLimit = c.maxBox || 32;
      const singlePayload = c.payloads.length === 1;
      const contractSummary = getContractDeliverySummary(c);

      for (const p of c.payloads) {
        const payloadPickups = p.pickups || [];
        const payloadCollectedSCU =
          payloadPickups.length > 0
            ? payloadPickups.filter((pk) => pk.completed).reduce((s, pk) => s + pk.scu, 0)
            : c.containers.filter((b) => b.collected).reduce((s, b) => s + b.size, 0);
        const payloadTotalPickupSCU =
          payloadPickups.length > 0
            ? payloadPickups.reduce((s, pk) => s + pk.scu, 0)
            : p.qtySCU;
        const payloadToCollectSCU = Math.max(0, payloadTotalPickupSCU - payloadCollectedSCU);
        const payloadAlreadyDelivered = (p.destinations || []).reduce(
          (s, d) => s + (d.completed ? d.scu : Math.min(d.scu, d.deliveredScu || 0)),
          0
        );
        const payloadInHoldSCU = Math.max(0, payloadCollectedSCU - payloadAlreadyDelivered);
        const payloadMultiPickupOneDest =
          contractSummary.hasMultiplePickupsOneDelivery ||
          (payloadPickups.length > 1 && (p.destinations ? p.destinations.length === 1 : Boolean(p.destination)));

        if (p.pickups && p.pickups.length > 0) {
          for (const pick of p.pickups) {
            const match = findNodeForLocation(pick.location);
            const useContractBoxes = singlePayload && p.pickups.length === 1 ? c.containers : undefined;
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
              containerCounts: getContainerSizeCounts(pick.scu, boxLimit, useContractBoxes),
              deliveredScu: 0,
              collectedScu: pick.completed ? pick.scu : 0,
              toCollectScu: pick.completed ? 0 : pick.scu,
              readyToDeliverScu: 0,
              deliveryState: 'none',
              hasMultiplePickupsOneDelivery: payloadMultiPickupOneDest,
              deliveredSizeCounts: {},
              pendingSizeCounts: {},
            });
          }
        } else if (p.origin) {
          const match = findNodeForLocation(p.origin);
          const legacyCollected = c.containers.some((box) => box.collected);
          rawPickups.push({
            type: 'load',
            location: p.origin,
            commodity: p.commodity,
            contractName: c.name,
            contractId: c.id,
            scu: p.qtySCU,
            completed: legacyCollected,
            nodeMatch: match,
            containerCounts: getContainerSizeCounts(p.qtySCU, boxLimit, singlePayload ? c.containers : undefined),
            deliveredScu: 0,
            collectedScu: legacyCollected ? p.qtySCU : 0,
            toCollectScu: legacyCollected ? 0 : p.qtySCU,
            readyToDeliverScu: 0,
            deliveryState: 'none',
            hasMultiplePickupsOneDelivery: payloadMultiPickupOneDest,
            deliveredSizeCounts: {},
            pendingSizeCounts: {},
          });
        }

        if (p.destinations && p.destinations.length > 0) {
          for (const dest of p.destinations) {
            const match = findNodeForLocation(dest.location);
            const useContractBoxes = singlePayload && p.destinations.length === 1 ? c.containers : undefined;
            const destDelivered = dest.completed ? dest.scu : Math.min(dest.scu, dest.deliveredScu || 0);
            const destRemaining = Math.max(0, dest.scu - destDelivered);
            const destReady = dest.completed ? 0 : Math.min(destRemaining, payloadInHoldSCU);
            const destState: 'none' | 'partial' | 'full' =
              dest.completed || destDelivered >= dest.scu ? 'full' : destDelivered > 0 ? 'partial' : 'none';
            const destDeliveredCounts =
              destDelivered > 0
                ? getContainerSizeCounts(
                    destDelivered,
                    boxLimit,
                    destState === 'full' ? useContractBoxes : undefined
                  )
                : {};
            const destPendingCounts =
              destRemaining > 0
                ? getContainerSizeCounts(
                    destRemaining,
                    boxLimit,
                    destDelivered === 0 ? useContractBoxes : undefined
                  )
                : {};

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
              containerCounts: getContainerSizeCounts(dest.scu, boxLimit, useContractBoxes),
              deliveredScu: destDelivered,
              collectedScu: payloadCollectedSCU,
              toCollectScu: payloadToCollectSCU,
              readyToDeliverScu: destReady,
              deliveryState: destState,
              hasMultiplePickupsOneDelivery: payloadMultiPickupOneDest,
              deliveredSizeCounts: destDeliveredCounts,
              pendingSizeCounts: destPendingCounts,
            });
          }
        } else if (p.destination) {
          const match = findNodeForLocation(p.destination);
          const isCompletedLegacy = c.status === 'completed';
          const destDelivered = isCompletedLegacy ? p.qtySCU : 0;
          const destRemaining = Math.max(0, p.qtySCU - destDelivered);
          const destReady = isCompletedLegacy ? 0 : Math.min(destRemaining, payloadCollectedSCU);
          const destState: 'none' | 'partial' | 'full' = isCompletedLegacy ? 'full' : 'none';
          const legacyBoxes = singlePayload ? c.containers : undefined;

          rawDestinations.push({
            type: 'unload',
            location: p.destination,
            commodity: p.commodity,
            contractName: c.name,
            contractId: c.id,
            scu: p.qtySCU,
            completed: isCompletedLegacy,
            nodeMatch: match,
            containerCounts: getContainerSizeCounts(p.qtySCU, boxLimit, legacyBoxes),
            deliveredScu: destDelivered,
            collectedScu: payloadCollectedSCU,
            toCollectScu: payloadToCollectSCU,
            readyToDeliverScu: destReady,
            deliveryState: destState,
            hasMultiplePickupsOneDelivery: payloadMultiPickupOneDest,
            deliveredSizeCounts: destDelivered > 0 ? getContainerSizeCounts(destDelivered, boxLimit, legacyBoxes) : {},
            pendingSizeCounts: destRemaining > 0 ? getContainerSizeCounts(destRemaining, boxLimit, legacyBoxes) : {},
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
      deliveredScu: number;
      readyToDeliverScu: number;
      toCollectScu: number;
      hasMultiPickupSingleDelivery: boolean;
      completed: boolean;
      nodeMatch: MapNode;
      combinedCount: number;
      containerCounts: Record<number, number>;
      subStops: {
        contractId: string;
        contractName: string;
        stopId?: string;
        scu: number;
        commodity: string;
        completed: boolean;
        deliveredScu: number;
        collectedScu: number;
        toCollectScu: number;
        readyToDeliverScu: number;
        deliveryState: 'none' | 'partial' | 'full';
        hasMultiplePickupsOneDelivery: boolean;
        containerCounts: Record<number, number>;
        deliveredSizeCounts: Record<number, number>;
        pendingSizeCounts: Record<number, number>;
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
        const totalDeliveredSCU = group.reduce((sum, item) => sum + item.deliveredScu, 0);
        const totalReadyToDeliverSCU = group.reduce((sum, item) => sum + item.readyToDeliverScu, 0);
        const totalToCollectSCU = group.reduce((sum, item) => sum + item.toCollectScu, 0);
        const hasMultiPickup = group.some((item) => item.hasMultiplePickupsOneDelivery);
        const allCompleted = group.every((item) => item.completed);
        const commodities = Array.from(new Set(group.map((item) => item.commodity)));
        const commodityLabel = commodities.length === 1 ? commodities[0] : commodities.join(', ');
        const contractNames = Array.from(new Set(group.map((item) => item.contractName)));
        const contractNameLabel =
          contractNames.length === 1
            ? contractNames[0]
            : `${contractNames.length} Contracts (${contractNames.join(' + ')})`;
        const mergedCounts = mergeContainerSizeCounts(group.map((item) => item.containerCounts));

        return {
          type: first.type,
          location: first.location,
          commodity: commodityLabel,
          contractName: contractNameLabel,
          contractId: first.contractId,
          stopId: group.length === 1 ? first.stopId : undefined,
          scu: totalSCU,
          deliveredScu: totalDeliveredSCU,
          readyToDeliverScu: totalReadyToDeliverSCU,
          toCollectScu: totalToCollectSCU,
          hasMultiPickupSingleDelivery: hasMultiPickup,
          completed: allCompleted,
          nodeMatch: first.nodeMatch,
          combinedCount: group.length,
          containerCounts: mergedCounts,
          subStops: group.map((s) => ({
            contractId: s.contractId,
            contractName: s.contractName,
            stopId: s.stopId,
            scu: s.scu,
            commodity: s.commodity,
            completed: s.completed,
            deliveredScu: s.deliveredScu,
            collectedScu: s.collectedScu,
            toCollectScu: s.toCollectScu,
            readyToDeliverScu: s.readyToDeliverScu,
            deliveryState: s.deliveryState,
            hasMultiplePickupsOneDelivery: s.hasMultiplePickupsOneDelivery,
            containerCounts: s.containerCounts,
            deliveredSizeCounts: s.deliveredSizeCounts,
            pendingSizeCounts: s.pendingSizeCounts,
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

    // Helper: Nearest-Neighbor chain with optional exact /showlocation origin + 2-opt refinement
    const orderByShortestDistance = (
      stops: CombinedStop[],
      startNode?: MapNode,
      startLocName?: string,
      useShowLocOrigin = false
    ): CombinedStop[] => {
      if (stops.length <= 1) return [...stops];
      const remaining = [...stops];
      const ordered: CombinedStop[] = [];
      let curNode = startNode;
      let curLocName = startLocName;
      let isFirstStep = true;

      while (remaining.length > 0) {
        let bestIdx = 0;
        let minDist = Infinity;
        for (let i = 0; i < remaining.length; i++) {
          const dist =
            isFirstStep && useShowLocOrigin
              ? getStartDistanceGm(remaining[i].nodeMatch, remaining[i].location)
              : getGmDistance(curNode, remaining[i].nodeMatch, curLocName, remaining[i].location);
          if (dist < minDist) {
            minDist = dist;
            bestIdx = i;
          }
        }
        const [nextStop] = remaining.splice(bestIdx, 1);
        ordered.push(nextStop);
        curNode = nextStop.nodeMatch;
        curLocName = nextStop.location;
        isFirstStep = false;
      }

      // Light 2-opt pass to uncross zig-zags for chains up to 16 stops
      if (ordered.length >= 3 && ordered.length <= 16) {
        const legDist = (aNode: MapNode | undefined, aName: string | undefined, b: CombinedStop, first: boolean) =>
          first && useShowLocOrigin
            ? getStartDistanceGm(b.nodeMatch, b.location)
            : getGmDistance(aNode, b.nodeMatch, aName, b.location);
        const pathCost = (arr: CombinedStop[]) => {
          let sum = 0;
          for (let i = 0; i < arr.length; i++) {
            sum += legDist(
              i === 0 ? startNode : arr[i - 1].nodeMatch,
              i === 0 ? startLocName : arr[i - 1].location,
              arr[i],
              i === 0
            );
          }
          return sum;
        };
        let improved = true;
        let bestCost = pathCost(ordered);
        let guard = 0;
        while (improved && guard < 12) {
          improved = false;
          guard++;
          for (let i = 0; i < ordered.length - 1; i++) {
            for (let j = i + 1; j < ordered.length; j++) {
              const candidate = [
                ...ordered.slice(0, i),
                ...ordered.slice(i, j + 1).reverse(),
                ...ordered.slice(j + 1),
              ];
              const cost = pathCost(candidate);
              if (cost + 0.05 < bestCost) {
                ordered.splice(0, ordered.length, ...candidate);
                bestCost = cost;
                improved = true;
              }
            }
          }
        }
      }

      return ordered;
    };

    const sequenceStopsByMode = (
      stops: CombinedStop[],
      startNode?: MapNode,
      startLocName?: string,
      useShowLocOrigin = false
    ): CombinedStop[] => {
      if (stops.length <= 1) return [...stops];

      if (routeOptMode === 'shortest') {
        return orderByShortestDistance(stops, startNode, startLocName, useShowLocOrigin);
      }

      if (routeOptMode === 'internal_first') {
        const internalStops = stops.filter((s) => getCargoElevatorType(s.location) !== 'external');
        const externalStops = stops.filter((s) => getCargoElevatorType(s.location) === 'external');
        const orderedInternal = orderByShortestDistance(
          internalStops,
          startNode,
          startLocName,
          useShowLocOrigin
        );
        const lastInternal = orderedInternal[orderedInternal.length - 1];
        const orderedExternal = orderByShortestDistance(
          externalStops,
          lastInternal ? lastInternal.nodeMatch : startNode,
          lastInternal ? lastInternal.location : startLocName,
          orderedInternal.length === 0 && useShowLocOrigin
        );
        return [...orderedInternal, ...orderedExternal];
      }

      // Default: Density-First (highest combinedCount first, nearest Gm within each tier)
      let currentLoc = startNode;
      let currentName = startLocName;
      let isFirstStep = true;
      const remaining = [...stops];
      const result: CombinedStop[] = [];
      const uniqueCounts = Array.from(new Set(remaining.map((s) => s.combinedCount))).sort(
        (a, b) => b - a
      );

      for (const count of uniqueCounts) {
        const tier = remaining.filter((s) => s.combinedCount === count);
        while (tier.length > 0) {
          let bestIdx = 0;
          let minDist = Infinity;
          for (let i = 0; i < tier.length; i++) {
            const dist =
              isFirstStep && useShowLocOrigin
                ? getStartDistanceGm(tier[i].nodeMatch, tier[i].location)
                : getGmDistance(currentLoc, tier[i].nodeMatch, currentName, tier[i].location);
            if (dist < minDist) {
              minDist = dist;
              bestIdx = i;
            }
          }
          const [nextStop] = tier.splice(bestIdx, 1);
          result.push(nextStop);
          currentLoc = nextStop.nodeMatch;
          currentName = nextStop.location;
          isFirstStep = false;
        }
      }

      return result;
    };

    // 1. Sequence all pickups using selected mode starting from departure base / /showlocation
    const orderedPickups = sequenceStopsByMode(
      systemPickups,
      shipNode,
      currentShipLocation || undefined,
      true
    );

    // 2. Sequence all destinations using selected mode starting from final pickup
    const lastPickup = orderedPickups.length > 0 ? orderedPickups[orderedPickups.length - 1] : undefined;
    const orderedDestinations =
      systemDestinations.length === 1
        ? systemDestinations
        : sequenceStopsByMode(
            systemDestinations,
            lastPickup ? lastPickup.nodeMatch : shipNode,
            lastPickup ? lastPickup.location : currentShipLocation || undefined,
            orderedPickups.length === 0
          );

    // Combined route: all pickups first, followed by deliveries
    const orderedStops: CombinedStop[] = [...orderedPickups, ...orderedDestinations];

    // Find first uncompleted stop as "next target"
    const nextTargetIdx = orderedStops.findIndex((s) => !s.completed);

    let totalGm = 0;
    const finalWaypoints: OptimizedWaypoint[] = orderedStops.map((stop, idx) => {
      const prevStop = idx === 0 ? undefined : orderedStops[idx - 1];
      const legDist =
        idx === 0
          ? getStartDistanceGm(stop.nodeMatch, stop.location)
          : getGmDistance(prevStop?.nodeMatch, stop.nodeMatch, prevStop?.location, stop.location);
      totalGm += legDist;

      return {
        ...stop,
        orderIndex: idx + 1,
        distFromPrevGm: legDist,
        isNextTarget: idx === nextTargetIdx,
        combinedCount: stop.combinedCount,
        containerCounts: stop.containerCounts,
        subStops: stop.subStops,
      };
    });

    const targetWp = nextTargetIdx !== -1 ? finalWaypoints[nextTargetIdx] : null;

    return {
      optimizedWaypoints: finalWaypoints,
      totalRouteGm: Math.round(totalGm * 10) / 10,
      nextTargetWaypoint: targetWp,
    };
  }, [truckContracts, currentSystemData, shipNode, currentShipLocation, routeOptMode, getGmDistance, getStartDistanceGm]);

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

  // Lightweight 3D orbital plane projection (Z-axis yaw + X-axis pitch + subtle perspective)
  const projectOrbital = useCallback(
    (worldX: number, worldY: number, worldZ: number = 0) => {
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);

      const rx = worldX * cosY - worldY * sinY;
      const ry = worldX * sinY + worldY * cosY;

      const screenY = ry * cosP - worldZ * sinP;
      const depth = ry * sinP + worldZ * cosP;

      const cameraDist = 980;
      const pScale = pitch > 0.01 ? cameraDist / Math.max(320, cameraDist - depth * 0.55) : 1;

      return {
        x: centerX + rx * pScale,
        y: centerY + screenY * pScale,
        depth,
        scale: pScale,
      };
    },
    [yaw, pitch]
  );

  // Mouse 3D rotate & pan handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, [data-map-inspector="true"]')) {
      return;
    }
    const shouldPan = e.button === 2 || e.button === 1 || e.shiftKey || dragMode === 'pan';
    setDragAction(shouldPan ? 'pan' : 'rotate');
    setIsDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    setDragStart({ x: e.clientX, y: e.clientY });

    if (dragAction === 'pan') {
      setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
    } else {
      setYaw((prev) => prev - dx * 0.008);
      setPitch((prev) => Math.min(1.18, Math.max(0, prev - dy * 0.006)));
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleNativeWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      const inspector = target?.closest('[data-map-inspector="true"]') as HTMLElement | null;
      if (inspector && inspector.scrollHeight > inspector.clientHeight) {
        const atTop = inspector.scrollTop <= 0 && e.deltaY < 0;
        const atBottom =
          inspector.scrollTop + inspector.clientHeight >= inspector.scrollHeight - 1 && e.deltaY > 0;
        if (!atTop && !atBottom) {
          return;
        }
        e.preventDefault();
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom((prev) => Math.min(Math.max(0.4, prev + delta), 2.5));
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleNativeWheel);
  }, [showStarmap]);

  const handleDoubleClick = () => {
    setZoom((prev) => (prev < 1.6 ? prev + 0.4 : 1));
  };

  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setYaw(0);
    setPitch(DEFAULT_PITCH);
  };

  return (
    <div className="h-full flex flex-col space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-scifi text-2xl font-bold tracking-wider text-slate-100 uppercase">
            NAV MAP &amp; ROUTE
          </h1>
          <p className="text-xs tracking-wide text-slate-400 font-mono mt-0.5">
            {routeOptMode === 'shortest'
              ? 'Shortest Quantum jump distance between stops'
              : routeOptMode === 'internal_first'
              ? 'Indoor hangar elevators first, outdoor pads last'
              : 'Multi-contract pickup hubs grouped first to save trips'}
            {liveQuantumTravel?.state === 'TRAVELING' && liveQuantumTravel.destinationName && (
              <span className="ml-2 text-amber-300 font-bold">
                · QT → {liveQuantumTravel.destinationName}
                {liveQuantumTravel.remainingDistanceM
                  ? ` (${(liveQuantumTravel.remainingDistanceM / 1e9).toFixed(1)} GM)`
                  : ''}
                {liveQuantumTravel.etaSeconds
                  ? ` · ${Math.round(liveQuantumTravel.etaSeconds)}s`
                  : ''}
              </span>
            )}
          </p>
        </div>

        {/* Route mode selector & single Start Location button */}
        <div className="flex flex-wrap items-center gap-2">
          {onChangeRouteOptMode && (
            <div className="flex items-center p-0.5 rounded-xl bg-[#191f26] border border-[#2c3540] font-mono text-[10px]">
              {(
                [
                  {
                    id: 'density',
                    label: 'Grouped Hubs',
                    title: 'Visit stations with multiple contract pickups first',
                  },
                  {
                    id: 'shortest',
                    label: 'Shortest',
                    title: 'Minimize total Quantum travel distance (Gm)',
                  },
                  {
                    id: 'internal_first',
                    label: 'Indoor → Outdoor',
                    title: 'Handle internal hangar elevators before external loading pads',
                  },
                ] as Array<{ id: RouteOptimizationMode; label: string; title: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  title={m.title}
                  onClick={() => onChangeRouteOptMode(m.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                    routeOptMode === m.id
                      ? 'bg-teal-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenSelectLocation}
            title="Set your current station or paste /showlocation coordinates"
            className="px-3.5 py-1.5 rounded-xl bg-[#212831] hover:bg-[#2c3540] border border-teal-500/40 hover:border-teal-400 text-teal-300 text-xs font-mono font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm"
          >
            <Navigation className="w-3.5 h-3.5 text-teal-400" />
            <span>
              Start:{' '}
              <strong className="text-white underline">
                {currentShipLocation || 'Set Location'}
              </strong>
              {showLocationCoord ? ' · 3D' : ''}
            </span>
          </button>
        </div>
      </div>

      {/* 2. Collapsible SCU Crate Breakdown & Grid-Fit Telemetry */}
      <div className="w-full bg-[#191f26] border border-[#2c3540] rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xl">
        <div
          className={`flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
            showGridFit ? 'pb-3 border-b border-[#2c3540]' : ''
          }`}
        >
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setShowGridFit((prev) => !prev)}
              aria-expanded={showGridFit}
              className="text-left flex items-center gap-2 cursor-pointer group"
            >
              {showGridFit ? (
                <ChevronUp className="w-4 h-4 text-teal-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-teal-400 shrink-0" />
              )}
              <div className="text-xs font-mono font-bold text-teal-400 uppercase tracking-wider flex items-center gap-2 flex-wrap group-hover:text-teal-300">
                <Layers className="w-4 h-4 text-teal-400 shrink-0" />
                <span>Crate Breakdown &amp; Grid Fit</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-300 border border-teal-500/30 tabular-nums">
                  {cargoFitTelemetry.totalCratesCount} crates · {cargoFitTelemetry.totalScopedSCU} SCU
                </span>
                {cargoFitTelemetry.hasFitWarning ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/50 normal-case">
                    Over grid limit
                  </span>
                ) : (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950/60 text-emerald-300 border border-emerald-700/40 normal-case">
                    Fit OK
                  </span>
                )}
              </div>
            </button>
            <div className="pl-6 text-[11px] font-mono text-slate-400 flex items-center gap-1.5 flex-wrap">
              <span>
                {crateScope === 'accepted'
                  ? `Pending pickup (${cargoFitTelemetry.scopedContractCount} contract${cargoFitTelemetry.scopedContractCount === 1 ? '' : 's'})`
                  : `Loaded in hold (${cargoFitTelemetry.scopedContractCount} contract${cargoFitTelemetry.scopedContractCount === 1 ? '' : 's'})`}{' '}
                for <strong className="text-slate-200">{activeShip.name}</strong>
                {activeShip.isConcept && (
                  <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 ml-1">
                    CONCEPT
                  </span>
                )}{' '}
                ({cargoFitTelemetry.haulableSCU} SCU standard grid
                {cargoFitTelemetry.manualOnlySCU > 0 ? ` · ${cargoFitTelemetry.manualOnlySCU} Manual-only` : ''}
                {cargoFitTelemetry.vaultSCU > 0 ? ` · ${cargoFitTelemetry.vaultSCU} Secure Vault excluded` : ''}) ·
              </span>
              <a
                href="https://sc-cargo.space/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-teal-300 hover:text-teal-200 underline inline-flex items-center gap-1 font-bold"
              >
                <span>sc-cargo.space</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Active Ship Selector + Contract Scope Switcher */}
          <div className="flex items-center gap-2 flex-wrap">
            {onSelectShipId && (
              <div className="relative" data-nav-ship-dropdown="true">
                <button
                  type="button"
                  onClick={() => setIsShipPickerOpen((v) => !v)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#151a20] hover:bg-[#191f26] border border-[#2c3540] hover:border-teal-400 text-xs font-mono text-slate-200 flex items-center gap-2 cursor-pointer transition-colors"
                  title="Change active ship to check sc-cargo.space cargo grid limits"
                >
                  <Rocket className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                  <span className="font-bold text-white truncate max-w-[170px]">{activeShip.name}</span>
                  {activeShip.isConcept && (
                    <span className="text-[9px] font-bold uppercase tracking-wider px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
                      CONCEPT
                    </span>
                  )}
                  <span className="text-teal-300 font-bold text-[11px]">
                    ({cargoFitTelemetry.haulableSCU} SCU)
                  </span>
                </button>

                {isShipPickerOpen && (
                  <div className="absolute right-0 top-full mt-1 w-72 max-h-64 overflow-y-auto bg-[#151a20] border border-teal-500/40 rounded-xl shadow-2xl z-50 divide-y divide-[#212831]">
                    <div className="p-2 sticky top-0 bg-[#151a20] border-b border-[#212831] z-10">
                      <div className="relative">
                        <input
                          type="text"
                          autoFocus
                          value={shipSearch}
                          onChange={(e) => setShipSearch(e.target.value)}
                          placeholder="Switch ship (Ironclad, C2, Raft)..."
                          className="w-full bg-[#191f26] border border-[#2c3540] focus:border-teal-400 rounded-lg pl-7 pr-2.5 py-1 text-xs text-white font-mono focus:outline-none"
                        />
                        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-1.5 pointer-events-none" />
                      </div>
                    </div>
                    <div className="divide-y divide-[#212831]">
                      {filteredFleet.map((ship) => {
                        const sHaul = getShipHaulingCapacity(ship, false);
                        return (
                          <button
                            key={ship.id}
                            type="button"
                            onClick={() => {
                              onSelectShipId(ship.id);
                              setIsShipPickerOpen(false);
                              setShipSearch('');
                            }}
                            className={`w-full text-left px-3 py-2 text-xs font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              ship.id === activeShip.id
                                ? 'bg-teal-500/20 text-teal-300 font-bold'
                                : 'text-slate-200 hover:bg-[#212831]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="truncate font-bold text-white">{ship.name}</span>
                              {ship.isConcept && (
                                <span className="text-[9px] font-bold uppercase tracking-wider px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
                                  CONCEPT
                                </span>
                              )}
                            </div>
                            <span className="text-teal-400 font-bold shrink-0 text-[11px]">{sHaul} SCU</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="bg-[#151a20] p-1 rounded-lg border border-[#2c3540] flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCrateScope('accepted')}
                className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold transition-all cursor-pointer ${
                  crateScope === 'accepted'
                    ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                TO BE COLLECTED ({cargoFitTelemetry.totalToCollectSCU} SCU)
              </button>
              <button
                type="button"
                onClick={() => setCrateScope('ship')}
                className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold transition-all cursor-pointer ${
                  crateScope === 'ship'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                ON SHIP ({cargoFitTelemetry.totalOnShipSCU} SCU)
              </button>
            </div>
          </div>
        </div>

        {/* 7-Tile Crate Breakdown Grid (rendered only when expanded) */}
        {showGridFit && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {SCU_SIZES.map((boxSize) => {
            const count = cargoFitTelemetry.crateBreakdown[boxSize] || 0;
            const totalVol = count * boxSize;
            const maxOnShip = cargoFitTelemetry.shipMaxSizeCounts[boxSize] || 0;
            const offGridCount = cargoFitTelemetry.offGridBySize[boxSize]?.count || 0;
            const overGridLimit = count > maxOnShip || offGridCount > 0;

            return (
              <div
                key={boxSize}
                className={`rounded-lg p-2.5 border font-mono transition-all text-center ${
                  overGridLimit
                    ? 'bg-red-950/40 border-red-500/60 text-red-200'
                    : count > 0
                    ? 'bg-[#191f26] border-teal-500/40 text-teal-200'
                    : maxOnShip === 0
                    ? 'bg-[#151a20] border-[#212831] text-slate-600 opacity-55'
                    : 'bg-[#151a20] border-[#212831] text-slate-500 opacity-75'
                }`}
              >
                <div className="text-[10px] uppercase font-bold tracking-wider">
                  {boxSize} SCU CRATE
                </div>
                <div className="text-xl font-bold font-mono text-white tabular-nums my-0.5">
                  ×{count}
                </div>
                <div
                  className={`text-[10px] ${
                    overGridLimit ? 'text-red-300 font-bold' : 'text-teal-400/80'
                  }`}
                >
                  {totalVol} SCU · Max {maxOnShip}
                </div>
                {offGridCount > 0 && (
                  <div className="mt-1 text-[10px] font-bold text-red-300 bg-red-500/20 border border-red-500/40 rounded px-1.5 py-0.5 tabular-nums">
                    {offGridCount} off-grid
                  </div>
                )}
              </div>
            );
          })}
        </div>
        )}

        {/* Off-Grid Warning Banner per sc-cargo.space grid geometry */}
        {cargoFitTelemetry.hasFitWarning && (
          <div className="p-3.5 rounded-xl bg-red-950/35 border border-red-500/50 space-y-2.5 text-xs font-mono">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start sm:items-center gap-2 text-red-300 font-bold">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  GRID FIT WARNING · NOT ALL CRATE SIZES FIT {activeShip.name.toUpperCase()}&apos;S CARGO GRID (SOURCE:{' '}
                  <a
                    href="https://sc-cargo.space/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-white"
                  >
                    sc-cargo.space
                  </a>
                  )
                </span>
              </div>

              {cargoFitTelemetry.unassignedCount > 0 && (
                <span className="px-2.5 py-0.5 rounded bg-red-500/20 border border-red-500/50 text-red-200 font-bold text-[11px] tabular-nums self-start sm:self-auto shrink-0">
                  {cargoFitTelemetry.unassignedCount} CRATE
                  {cargoFitTelemetry.unassignedCount === 1 ? '' : 'S'} ({cargoFitTelemetry.totalOffGridSCU} SCU) OFF-GRID
                </span>
              )}
            </div>

            {cargoFitTelemetry.offGridEntries.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-[11px] text-red-200/90">
                  Containers going off-grid after 3D grid packing ({activeShip.gridConfig}):
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {cargoFitTelemetry.offGridEntries.map(({ size, count, scu, reasons }) => (
                    <div
                      key={size}
                      title={reasons.join(' | ')}
                      className="px-2.5 py-1 rounded-lg bg-[#2a1a16] border border-red-500/50 text-red-200 flex items-center gap-2 text-[11px] tabular-nums"
                    >
                      <span className="font-black text-red-300">
                        {count} pcs × {size} SCU
                      </span>
                      <span className="text-red-400/90">({scu} SCU off-grid)</span>
                      {reasons[0] && (
                        <span className="text-[10px] text-amber-300/90 border-l border-red-500/30 pl-2">
                          {reasons[0]}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-amber-300">
                Total volume ({cargoFitTelemetry.totalScopedSCU} SCU) exceeds {activeShip.name} haulable limit ({cargoFitTelemetry.haulableSCU} SCU) by{' '}
                <strong>{cargoFitTelemetry.totalScopedSCU - cargoFitTelemetry.haulableSCU} SCU</strong>.
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Expansive Relocated Waypoint Manifest & Route Dispatch Deck (Full Width Below Starmap) */}
      <div className="w-full bg-[#191f26] border border-[#2c3540] rounded-2xl p-5 space-y-4 shadow-xl">
        {/* Manifest Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#2c3540]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-500/10 border border-teal-500/30 text-teal-400">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-scifi text-base font-bold tracking-wider text-white uppercase">
                  ROUTE WAYPOINTS · {selectedSystem.toUpperCase()}
                </h3>
                <span className="text-[11px] font-mono text-teal-300 bg-teal-500/15 px-2.5 py-0.5 rounded-full border border-teal-500/40 font-bold">
                  {optimizedWaypoints.length} STOPS
                </span>
                {isAllRouteCompleted ? (
                  <span className="text-[11px] font-mono text-emerald-300 bg-emerald-500/20 px-2.5 py-0.5 rounded-full border border-emerald-500/50 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    ALL DELIVERED (100%)
                  </span>
                ) : (
                  <span className="text-[11px] font-mono text-amber-300 bg-amber-500/15 px-2.5 py-0.5 rounded-full border border-amber-500/40 font-bold">
                    {optimizedWaypoints.filter((w) => w.completed).length} / {optimizedWaypoints.length} DONE
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                {(['Stanton', 'Pyro', 'Nyx'] as SystemName[]).map((sys) => {
                  const isActive = selectedSystem === sys;
                  return (
                    <button
                      key={sys}
                      type="button"
                      onClick={() => setSelectedSystem(sys)}
                      className={`px-2.5 py-0.5 rounded-md font-mono text-[10px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-teal-500/20 text-teal-300 border-teal-500/50'
                          : 'bg-[#151a20] text-slate-400 hover:text-white border-[#2c3540]'
                      }`}
                    >
                      {sys}
                    </button>
                  );
                })}
                <span className="text-[11px] font-mono text-slate-400 ml-1">
                  {nextTargetWaypoint
                    ? `Next: ${nextTargetWaypoint.location}`
                    : 'Check off each stop as you deliver cargo'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="p-2 px-3 rounded-xl bg-[#191f26] border border-[#2c3540] flex items-center gap-2 text-xs font-mono">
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

            <div className="p-2 px-3.5 rounded-xl bg-[#191f26] border border-amber-500/30 text-amber-300 font-mono text-xs font-bold">
              Total Route: {totalRouteGm} GM
            </div>
          </div>
        </div>

        {/* All Route Legs Completed Celebration & Finalizer Card */}
        {isAllRouteCompleted && (
          <div className="p-4 sm:p-5 rounded-2xl bg-[#15251f] border border-[#3ba878]/45 flex flex-col md:flex-row md:items-center justify-between gap-4 animate-fadeIn">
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
              className="px-6 py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-mono text-xs font-black tracking-wider uppercase transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>CONTRACT COMPLETE · CLEAR SHIP</span>
            </button>
          </div>
        )}

        {/* Empty state or Responsive 4-column / 3-column / 2-column grid of spacious waypoint cards */}
        {optimizedWaypoints.length === 0 ? (
          <div className="p-10 text-center text-xs font-mono text-slate-500 space-y-2 bg-[#191f26] rounded-xl border border-[#212831]">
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
                      ? 'bg-[#191f26] border-teal-400/80 ring-1 ring-teal-400/50'
                      : isDone
                      ? 'bg-[#191f26] border-[#2c3540] opacity-75'
                      : 'bg-[#191f26] border-[#2c3540] hover:border-slate-500/60'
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
                              ? 'bg-teal-400 text-[#12161b] font-black'
                              : 'bg-[#212831] text-slate-300 border border-slate-700'
                          }`}
                        >
                          {isDone ? '✓' : wp.orderIndex}
                        </span>

                        <div className="min-w-0">
                          <h4 className="font-bold text-white text-sm tracking-wide break-words">
                            {wp.location}
                          </h4>
                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            {(() => {
                              const wpElType = getCargoElevatorType(wp.location);
                              return (
                                <span
                                  title={getCargoElevatorTooltip(wpElType)}
                                  className={`text-[9px] px-2 py-0.5 rounded font-mono font-bold uppercase tracking-wider whitespace-nowrap ${
                                    wpElType === 'external'
                                      ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60'
                                      : 'bg-amber-950/80 text-amber-300 border border-amber-800/60'
                                  }`}
                                >
                                  {getCargoElevatorLabel(wpElType, 'compact')}
                                </span>
                              );
                            })()}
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
                    <div className="p-2.5 rounded-lg bg-[#151a20] border border-[#212831] flex items-center justify-between text-xs">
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

                    {/* Station Container Size Breakdown (Aggregated Across All Contracts Here) */}
                    {(() => {
                      const sizeEntries = getSortedSizeCountEntries(wp.containerCounts || {});
                      if (sizeEntries.length === 0) return null;
                      return (
                        <div className="p-2.5 rounded-lg bg-[#151a20] border border-[#2c3540] space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                            <span className="flex items-center gap-1">
                              <Box className="w-3 h-3 text-teal-400" />
                              <span>Station Containers ({isLoad ? 'Load' : 'Unload'})</span>
                            </span>
                            <span className="text-slate-500">
                              {sizeEntries.reduce((sum, e) => sum + e.count, 0)} pcs total
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {sizeEntries.map(({ size, count }) => (
                              <span
                                key={size}
                                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded tabular-nums border ${
                                  isLoad
                                    ? 'bg-teal-950/70 text-teal-200 border-teal-600/40'
                                    : 'bg-purple-950/70 text-purple-200 border-purple-600/40'
                                }`}
                              >
                                {count} pcs size {size} SCU
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Partial Delivery Header Summary Bar (when multi-pickup delivery has partial progress) */}
                    {!isLoad && (wp.deliveredScu || 0) > 0 && !isDone && (
                      <div className="px-2.5 py-1.5 rounded-lg bg-amber-950/35 border border-amber-500/40 flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span className="text-amber-300 font-bold uppercase tracking-wider">
                          Partial Delivery: {wp.deliveredScu}/{wp.scu} SCU
                        </span>
                        {(wp.toCollectScu || 0) > 0 && (
                          <span className="text-amber-200/90 font-semibold">
                            {wp.toCollectScu} SCU to collect
                          </span>
                        )}
                      </div>
                    )}

                    {/* Merged Manifest (when multiple contracts share location or multi-pickup delivery tracking is active) */}
                    {wp.subStops && (wp.subStops.length > 1 || (!isLoad && wp.hasMultiPickupSingleDelivery)) && (
                      <div className="pt-2 pb-1 border-t border-[#2c3540]/60 space-y-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold flex items-center justify-between">
                          <span>
                            {wp.subStops.length > 1
                              ? `Merged Manifest (${wp.subStops.length} Contracts):`
                              : 'Delivery Manifest (Multi-Pickup):'}
                          </span>
                          <span className="text-teal-400 font-bold">
                            {!isLoad && (wp.deliveredScu || 0) > 0
                              ? `${wp.deliveredScu}/${wp.scu} SCU Delivered`
                              : `${wp.scu} Total SCU`}
                          </span>
                        </div>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                          {wp.subStops.map((sub, i) => {
                            const subSizes = getSortedSizeCountEntries(sub.containerCounts || {});
                            const subDelivered = sub.deliveredScu || 0;
                            const subPending = Math.max(0, sub.scu - subDelivered);
                            const subToCollect = sub.toCollectScu || 0;
                            const subReady = sub.readyToDeliverScu || 0;
                            const subState = sub.deliveryState || (sub.completed ? 'full' : subDelivered > 0 ? 'partial' : 'none');
                            const subDeliveredSizes = getSortedSizeCountEntries(sub.deliveredSizeCounts || {});
                            const subPendingSizes = getSortedSizeCountEntries(sub.pendingSizeCounts || {});

                            return (
                              <div
                                key={i}
                                className={`text-[11px] font-mono px-2.5 py-2 rounded border space-y-1.5 ${
                                  subState === 'full'
                                    ? 'bg-emerald-950/20 border-emerald-700/50 text-slate-200'
                                    : subState === 'partial'
                                    ? 'bg-amber-950/20 border-amber-600/50 text-slate-200'
                                    : 'bg-[#151a20] border-[#212831] text-slate-300'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate max-w-[170px] text-slate-200 font-medium">
                                    {sub.contractName}
                                  </span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {!isLoad && subState === 'full' && (
                                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-600/50 font-bold uppercase tracking-wider">
                                        Fully Delivered
                                      </span>
                                    )}
                                    {!isLoad && subState === 'partial' && (
                                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-600/50 font-bold uppercase tracking-wider">
                                        Partially Delivered
                                      </span>
                                    )}
                                    <span className="text-teal-300 font-bold">
                                      {sub.scu} SCU {sub.completed ? '✓' : ''}
                                    </span>
                                  </div>
                                </div>

                                {!isLoad && (subState !== 'none' || sub.hasMultiplePickupsOneDelivery) && (
                                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                                    <span className={subState === 'full' ? 'text-emerald-300 font-semibold' : subState === 'partial' ? 'text-amber-300 font-semibold' : 'text-slate-400'}>
                                      Delivered: {subDelivered}/{sub.scu} SCU
                                    </span>
                                    {subToCollect > 0 ? (
                                      <span className="text-amber-300/90 font-semibold">
                                        {subToCollect} SCU needed to collect
                                      </span>
                                    ) : subPending > 0 && subReady > 0 ? (
                                      <span className="text-teal-300 font-semibold">
                                        {subReady} SCU in hold ready
                                      </span>
                                    ) : subState === 'full' ? (
                                      <span className="text-emerald-400 font-semibold">All SCU collected</span>
                                    ) : null}
                                  </div>
                                )}

                                {subState === 'partial' ? (
                                  <div className="space-y-1 pt-0.5">
                                    {subDeliveredSizes.length > 0 && (
                                      <div className="flex items-center gap-1 flex-wrap">
                                        <span className="text-[9px] uppercase text-emerald-400 font-bold">Delivered:</span>
                                        {subDeliveredSizes.map(({ size, count }) => (
                                          <span
                                            key={`del-${size}`}
                                            className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-950/60 text-emerald-200 border border-emerald-700/50 tabular-nums"
                                          >
                                            {count} pcs × {size} SCU
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                    {subPendingSizes.length > 0 && (
                                      <div className="flex items-center gap-1 flex-wrap">
                                        <span className="text-[9px] uppercase text-amber-400 font-bold">Pending ({subPending} SCU):</span>
                                        {subPendingSizes.map(({ size, count }) => (
                                          <span
                                            key={`pen-${size}`}
                                            className="text-[9px] px-1.5 py-0.2 rounded bg-amber-950/60 text-amber-200 border border-amber-700/50 tabular-nums"
                                          >
                                            {count} pcs × {size} SCU
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  subSizes.length > 0 && (
                                    <div className="flex items-center gap-1 flex-wrap">
                                      {subSizes.map(({ size, count }) => (
                                        <span
                                          key={size}
                                          className="text-[9px] px-1.5 py-0.2 rounded bg-[#191f26] text-slate-300 border border-[#2c3540] tabular-nums"
                                        >
                                          {count} pcs × {size} SCU
                                        </span>
                                      ))}
                                    </div>
                                  )
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Card Action Footer */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#2c3540] mt-auto flex-wrap">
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
                    ) : !isLoad && (wp.deliveredScu || 0) > 0 ? (
                      <span className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                        PARTIALLY DELIVERED
                      </span>
                    ) : (
                      <span className="text-[10px] uppercase tracking-wider text-slate-500">
                        UPCOMING LEG
                      </span>
                    )}

                    <div className="flex items-center gap-2 flex-wrap ml-auto">
                      {!isLoad && !isDone && wp.hasMultiPickupSingleDelivery && onPartialDeliverLocation && (
                        <button
                          type="button"
                          disabled={(wp.readyToDeliverScu || 0) <= 0}
                          onClick={() => onPartialDeliverLocation(wp.location)}
                          title={
                            (wp.readyToDeliverScu || 0) > 0
                              ? `Deliver ${wp.readyToDeliverScu} SCU currently collected in hold`
                              : 'Mark at least one pickup location as collected first'
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold font-mono transition-all ${
                            (wp.readyToDeliverScu || 0) > 0
                              ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/60 hover:border-amber-400 cursor-pointer'
                              : 'bg-[#191f26] text-slate-500 border border-[#2c3540] cursor-not-allowed opacity-60'
                          }`}
                        >
                          {(wp.readyToDeliverScu || 0) > 0
                            ? `Partial Deliver (${wp.readyToDeliverScu} SCU)`
                            : 'Partial Deliver'}
                        </button>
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
                            ? 'bg-[#212831] hover:bg-[#2c3540] text-slate-300 hover:text-white border border-slate-700'
                            : 'bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border border-teal-500/50 hover:border-teal-400'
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
                </div>
              );
            })}
          </div>
        )}

        {/* Active Ship Contracts Manifest Drawer */}
        {truckContracts.length > 0 && (
          <div className="pt-3 border-t border-[#2c3540] space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span className="font-bold text-slate-300">Active Ship Contracts Manifest ({truckContracts.length})</span>
              <span className="text-amber-400 font-bold">Route Length: {totalRouteGm} GM</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {truckContracts.map((c) => {
                const cTotalSCU = c.payloads.reduce((sum, p) => sum + p.qtySCU, 0);
                const cCounts = getSortedSizeCountEntries(
                  c.containers && c.containers.length > 0
                    ? getContainerCountsFromBoxes(c.containers)
                    : getContainerSizeCounts(cTotalSCU, c.maxBox || 32)
                );
                return (
                  <div
                    key={c.id}
                    className="p-2.5 rounded-xl bg-[#191f26] border border-[#212831] flex items-center justify-between gap-2 text-xs font-mono"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-white font-bold truncate">{c.name}</div>
                      <div className="text-[10px] text-teal-400">
                        {cTotalSCU} SCU · {c.payout.toLocaleString()} aUEC
                      </div>
                      {cCounts.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap">
                          {cCounts.map(({ size, count }) => (
                            <span
                              key={size}
                              className="text-[9px] px-1.5 py-0.2 rounded bg-[#191f26] text-teal-200 border border-[#2c3540] tabular-nums"
                            >
                              {count} pcs × {size} SCU
                            </span>
                          ))}
                        </div>
                      )}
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
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 3. Collapsible Interactive 3D Starmap (moved below waypoints & hidden by default) */}
      <div className="w-full bg-[#191f26] border border-[#2c3540] rounded-2xl overflow-hidden shadow-xl">
        <button
          type="button"
          onClick={() => setShowStarmap((prev) => !prev)}
          aria-expanded={showStarmap}
          className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left font-mono hover:bg-[#191f26] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <Compass className="w-4 h-4 text-teal-400 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-teal-400">
              Interactive 3D Starmap
            </span>
            <span className="text-[11px] text-slate-400">
              {selectedSystem} · {totalRouteGm} GM · {optimizedWaypoints.length} stop{optimizedWaypoints.length === 1 ? '' : 's'}
            </span>
          </div>
          <span className="text-[11px] font-bold text-teal-300 flex items-center gap-1 shrink-0">
            <span>{showStarmap ? 'Hide Map' : 'Show Map'}</span>
            {showStarmap ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

      {showStarmap && (
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onDoubleClick={handleDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
        className="w-full h-[540px] lg:h-[620px] 2xl:h-[720px] bg-[#191f26] border border-[#2c3540] rounded-2xl relative overflow-hidden overscroll-contain select-none cursor-grab active:cursor-grabbing flex flex-col shadow-[0_8px_30px_rgba(0,0,0,0.5)]"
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
                      ? 'bg-[#d98a2b] text-[#12161b]'
                      : 'bg-[#191f26]/90 border border-[#2c3540] text-slate-300 hover:text-white hover:bg-[#212831]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isActive ? 'bg-[#12161b]' : 'bg-slate-500'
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
                  className="px-4 py-2 rounded-xl bg-[#3ba878] hover:bg-[#47b584] text-[#12161b] font-mono text-xs font-black tracking-wider uppercase transition-colors flex items-center gap-2 cursor-pointer border border-[#3ba878]/60 pointer-events-auto"
                >
                  <CheckCircle2 className="w-4 h-4 stroke-[3]" />
                  <span>CONTRACT COMPLETE · CLEAR SHIP & MAP</span>
                </button>
              ) : (
                <div className="pointer-events-none">
                  <span className="text-[10px] uppercase font-mono tracking-widest text-slate-400 block mb-0.5">
                    OPTIMIZED ROUTE · {selectedSystem.toUpperCase()}
                  </span>
                  <div className="px-3.5 py-1 rounded-lg bg-[#212831]/90 border border-amber-500/40 text-amber-300 font-mono text-xs font-bold">
                    ≈ {totalRouteGm} GM {totalRouteGm > 0 ? `(${(totalRouteGm / 149.6).toFixed(2)} AU)` : ''} · {optimizedWaypoints.length} STOPS
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Interactive Celestial Body & Station Inspector */}
          {selectedNode && (
            <div
              data-map-inspector="true"
              className="absolute top-4 right-4 z-30 w-80 sm:w-96 max-h-[85%] overflow-y-auto overscroll-contain bg-[#191f26]/98 border border-[#3b4654] rounded-2xl p-4 shadow-2xl text-xs font-mono space-y-3 pointer-events-auto animate-fadeIn"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#2c3540]">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: selectedNode.color || '#d98a2b' }} />
                    <h4 className="font-scifi text-base font-bold text-white tracking-wide">{selectedNode.name}</h4>
                  </div>
                  <p className="text-[10px] text-slate-400 capitalize mt-0.5">{selectedNode.type} · {selectedNode.system} System</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNode(null)}
                  className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-[#212831] cursor-pointer"
                  title="Close Inspector"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quick orbital metrics */}
              <div className="grid grid-cols-2 gap-2 bg-[#151a20] p-2.5 rounded-xl border border-[#212831] text-[11px]">
                <div>
                  <span className="text-slate-500 block text-[9px] uppercase font-bold">Orbit Distance</span>
                  <span className="text-amber-300 font-bold">{selectedNode.realGm} GM {selectedNode.realAU ? `(${selectedNode.realAU} AU)` : ''}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[9px] uppercase font-bold">Jurisdiction</span>
                  <span className="text-teal-300 font-bold truncate block">{selectedNode.faction || selectedNode.security}</span>
                </div>
                {(selectedNode.type === 'gateway' || selectedNode.type === 'station' || selectedNode.cargoElevator) && (
                  <div className="col-span-2 pt-1.5 border-t border-[#212831] flex items-center justify-between gap-2">
                    <span className="text-slate-500 text-[9px] uppercase font-bold shrink-0">Cargo Capability</span>
                    {(() => {
                      const nodeElType = selectedNode.cargoElevator || getCargoElevatorType(selectedNode.name);
                      const isNodeExt = nodeElType === 'external';
                      return (
                        <span
                          title={getCargoElevatorTooltip(nodeElType)}
                          className={`text-[9px] font-bold px-2 py-0.5 rounded tracking-wide text-right ${
                            isNodeExt
                              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40'
                              : 'bg-amber-950/80 text-amber-300 border border-amber-500/40'
                          }`}
                        >
                          {getCargoElevatorLabel(nodeElType, 'full')}
                        </span>
                      );
                    })()}
                  </div>
                )}
              </div>

              {selectedNode.description && (
                <p className="text-[11px] text-slate-300 leading-relaxed bg-[#191f26] p-2.5 rounded-xl border border-[#2c3540]">
                  {selectedNode.description}
                </p>
              )}

              {/* Active Station / Node Cargo Crate Breakdown */}
              {(() => {
                const nodeWaypoints = optimizedWaypoints.filter((w) => w.nodeMatch?.id === selectedNode.id);
                if (nodeWaypoints.length === 0) return null;
                const nodeTotalSCU = nodeWaypoints.reduce((sum, w) => sum + w.scu, 0);
                const nodeMergedCounts = getSortedSizeCountEntries(
                  mergeContainerSizeCounts(nodeWaypoints.map((w) => w.containerCounts || {}))
                );
                return (
                  <div className="p-2.5 rounded-xl bg-[#191f26] border border-teal-500/40 space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-teal-300">
                      <span className="flex items-center gap-1.5">
                        <Box className="w-3.5 h-3.5 text-teal-400" />
                        <span>ACTIVE CARGO AT SECTOR ({nodeWaypoints.length} {nodeWaypoints.length === 1 ? 'STOP' : 'STOPS'})</span>
                      </span>
                      <span className="text-white">{nodeTotalSCU} SCU</span>
                    </div>
                    {nodeMergedCounts.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {nodeMergedCounts.map(({ size, count }) => (
                          <span
                            key={size}
                            className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-500/15 text-teal-200 border border-teal-500/40 tabular-nums"
                          >
                            {count} pcs size {size} SCU
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Sub-Stations & Surface Outposts List */}
              {selectedNode.subStations && selectedNode.subStations.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    <span>SURFACE & ORBITAL FACILITIES ({selectedNode.subStations.length})</span>
                  </div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {selectedNode.subStations.map((sub) => {
                      const subElType = sub.cargoElevator || getCargoElevatorType(sub.name);
                      const isElevatorExt = subElType === 'external';
                      const subWaypoints = optimizedWaypoints.filter(
                        (w) => w.location.trim().toLowerCase() === sub.name.trim().toLowerCase()
                      );
                      const subCrateCounts = subWaypoints.length > 0
                        ? getSortedSizeCountEntries(
                            mergeContainerSizeCounts(subWaypoints.map((w) => w.containerCounts || {}))
                          )
                        : [];
                      return (
                        <div key={sub.id} className="p-2.5 rounded-xl bg-[#191f26] border border-[#212831] space-y-1.5">
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="min-w-0">
                              <span className="font-bold text-slate-100 truncate block text-[12px]">{sub.name}</span>
                              <span className="text-[10px] text-slate-400 capitalize">{sub.type} · {sub.faction || 'Independent'}</span>
                            </div>
                            <span
                              title={getCargoElevatorTooltip(subElType)}
                              className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0 whitespace-nowrap ${
                                isElevatorExt
                                  ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 shadow-sm'
                                  : 'bg-amber-950/80 text-amber-300 border border-amber-500/40'
                              }`}
                            >
                              {getCargoElevatorLabel(subElType, 'compact')}
                            </span>
                          </div>
                          {subCrateCounts.length > 0 && (
                            <div className="flex items-center gap-1 flex-wrap pt-0.5">
                              {subCrateCounts.map(({ size, count }) => (
                                <span
                                  key={size}
                                  className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-teal-950/80 text-teal-300 border border-teal-700/50"
                                >
                                  {count} pcs × {size} SCU
                                </span>
                              ))}
                            </div>
                          )}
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
              {/* Background 3D holographic grid */}
              <g opacity="0.1">
                {Array.from({ length: 11 }).map((_, i) => {
                  const coord = (i - 5) * 90;
                  const hStart = projectOrbital(-450, coord, 0);
                  const hEnd = projectOrbital(450, coord, 0);
                  const vStart = projectOrbital(coord, -450, 0);
                  const vEnd = projectOrbital(coord, 450, 0);
                  return (
                    <React.Fragment key={`grid-${i}`}>
                      <line
                        x1={hStart.x}
                        y1={hStart.y}
                        x2={hEnd.x}
                        y2={hEnd.y}
                        stroke="#d98a2b"
                        strokeWidth="1"
                      />
                      <line
                        x1={vStart.x}
                        y1={vStart.y}
                        x2={vEnd.x}
                        y2={vEnd.y}
                        stroke="#d98a2b"
                        strokeWidth="1"
                      />
                    </React.Fragment>
                  );
                })}
              </g>

              {/* Orbit rings (3D projected ellipses; skip Lagrange stations to avoid clutter) */}
              {currentSystemData.nodes
                .filter((node) => !(node.type === 'station' && Boolean(node.parentPlanet)))
                .map((node) => {
                const segments = 48;
                const dParts: string[] = [];
                for (let s = 0; s < segments; s++) {
                  const theta = (s / segments) * Math.PI * 2;
                  const pt = projectOrbital(
                    node.orbitRadius * Math.cos(theta),
                    node.orbitRadius * Math.sin(theta),
                    0
                  );
                  dParts.push(`${s === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`);
                }
                dParts.push('Z');
                return (
                  <path
                    key={`orbit-${node.id}`}
                    d={dParts.join(' ')}
                    fill="none"
                    stroke="#2c3540"
                    strokeWidth="1"
                    strokeDasharray={node.type === 'gateway' ? '3 3' : 'none'}
                    opacity={node.type === 'gateway' ? 0.35 : 0.6}
                  />
                );
              })}

              {/* Central Star */}
              {(() => {
                const starPt = projectOrbital(0, 0, 0);
                return (
                  <>
                    <circle
                      cx={starPt.x}
                      cy={starPt.y}
                      r={26}
                      fill="url(#starGlow)"
                    />
                    <circle
                      cx={starPt.x}
                      cy={starPt.y}
                      r={12}
                      fill={currentSystemData.starColor}
                    />
                    <text
                      x={starPt.x}
                      y={starPt.y + 34}
                      textAnchor="middle"
                      className="font-scifi text-[10px] font-bold tracking-widest fill-slate-400 select-none uppercase"
                    >
                      {currentSystemData.name}
                    </text>
                  </>
                );
              })()}

              {/* Waypoint Trajectory Flight Paths */}
              {optimizedWaypoints.length > 0 && (() => {
                const pathNodes: { x: number; y: number; isCompleted: boolean; isNextTarget: boolean }[] = [];

                if (shipNode) {
                  const shipProj = projectOrbital(
                    shipNode.orbitRadius * Math.cos(shipNode.angle),
                    shipNode.orbitRadius * Math.sin(shipNode.angle),
                    0
                  );
                  pathNodes.push({
                    x: shipProj.x,
                    y: shipProj.y,
                    isCompleted: true,
                    isNextTarget: false,
                  });
                }

                for (const wp of optimizedWaypoints) {
                  if (wp.nodeMatch) {
                    const wpProj = projectOrbital(
                      wp.nodeMatch.orbitRadius * Math.cos(wp.nodeMatch.angle),
                      wp.nodeMatch.orbitRadius * Math.sin(wp.nodeMatch.angle),
                      0
                    );
                    pathNodes.push({
                      x: wpProj.x,
                      y: wpProj.y,
                      isCompleted: wp.completed,
                      isNextTarget: wp.isNextTarget,
                    });
                  }
                }

                return pathNodes.map((pt, i) => {
                  if (i === 0) return null;
                  const prev = pathNodes[i - 1];
                  const isSolid = pt.isCompleted;
                  const isNextLeg = pt.isNextTarget;

                  return (
                    <g key={`leg-${i}`}>
                      {isSolid && (
                        <line
                          x1={prev.x}
                          y1={prev.y}
                          x2={pt.x}
                          y2={pt.y}
                          stroke="#d98a2b"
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
                        stroke={isSolid ? '#d98a2b' : isNextLeg ? '#d98a2b' : '#c87b22'}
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
              {shipNode && (() => {
                const shipProj = projectOrbital(
                  shipNode.orbitRadius * Math.cos(shipNode.angle),
                  shipNode.orbitRadius * Math.sin(shipNode.angle),
                  0
                );
                return (
                  <g transform={`translate(${shipProj.x - 20}, ${shipProj.y - 20})`}>
                    <circle cx={20} cy={20} r={12} fill="none" stroke="#d98a2b" strokeWidth="1.5">
                      <animate attributeName="r" from="10" to="24" dur="2s" repeatCount="indefinite" />
                      <animate attributeName="opacity" from="0.6" to="0" dur="2s" repeatCount="indefinite" />
                    </circle>
                    <circle cx={20} cy={20} r={9} fill="#191f26" stroke="#d98a2b" strokeWidth="2" />
                    <polygon points="20,13 25,25 20,22 15,25" fill="#d98a2b" />
                    <text x={20} y={35} textAnchor="middle" className="text-[8px] font-mono font-bold fill-teal-300 select-none">
                      YOUR SHIP
                    </text>
                  </g>
                );
              })()}

              {/* Celestial Bodies & Stations (depth-sorted back to front in 3D space) */}
              {currentSystemData.nodes
                .map((node) => ({
                  node,
                  proj: projectOrbital(
                    node.orbitRadius * Math.cos(node.angle),
                    node.orbitRadius * Math.sin(node.angle),
                    0
                  ),
                }))
                .sort((a, b) => a.proj.depth - b.proj.depth)
                .map(({ node, proj }) => {
                  const posX = proj.x;
                  const posY = proj.y;
                  const nodeRadius = Math.max(3, node.size * proj.scale);
                  const wx = node.orbitRadius * Math.cos(node.angle);
                  const wy = node.orbitRadius * Math.sin(node.angle);

                  const nodeWaypoints = optimizedWaypoints.filter(
                    (w) => w.nodeMatch?.id === node.id
                  );
                  const activeStop = nodeWaypoints[0];
                  const hasNextTarget = nodeWaypoints.some((w) => w.isNextTarget);
                  const isAllCompleted = nodeWaypoints.length > 0 && nodeWaypoints.every((w) => w.completed);
                  const isGateway = node.type === 'gateway';
                  const isLagrange = node.type === 'station' && Boolean(node.parentPlanet);
                  const isFocused =
                    hoveredNode?.id === node.id ||
                    selectedNode?.id === node.id ||
                    Boolean(activeStop) ||
                    shipNode?.id === node.id ||
                    hasNextTarget;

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
                      {/* Radar Ping Ripple & Target Indicator strictly centered on target */}
                      {hasNextTarget && (
                        <g>
                          <circle
                            cx={posX}
                            cy={posY}
                            r={nodeRadius + 4}
                            fill="none"
                            stroke="#d98a2b"
                            strokeWidth="2"
                          >
                            <animate
                              attributeName="r"
                              from={nodeRadius + 4}
                              to={nodeRadius + 24}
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
                            r={nodeRadius + 4}
                            fill="none"
                            stroke="#d98a2b"
                            strokeWidth="1.5"
                          >
                            <animate
                              attributeName="r"
                              from={nodeRadius + 4}
                              to={nodeRadius + 24}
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
                          <circle
                            cx={posX}
                            cy={posY}
                            r={nodeRadius + 8}
                            fill="none"
                            stroke="#d98a2b"
                            strokeWidth="1.5"
                            strokeDasharray="3 3"
                            opacity="0.8"
                          />
                          <line x1={posX - nodeRadius - 14} y1={posY} x2={posX - nodeRadius - 5} y2={posY} stroke="#d98a2b" strokeWidth="2" />
                          <line x1={posX + nodeRadius + 5} y1={posY} x2={posX + nodeRadius + 14} y2={posY} stroke="#d98a2b" strokeWidth="2" />
                          <line x1={posX} y1={posY - nodeRadius - 14} x2={posX} y2={posY - nodeRadius - 5} stroke="#d98a2b" strokeWidth="2" />
                          <line x1={posX} y1={posY + nodeRadius + 5} x2={posX} y2={posY + nodeRadius + 14} stroke="#d98a2b" strokeWidth="2" />
                        </g>
                      )}

                      {/* Node celestial body */}
                      <circle
                        cx={posX}
                        cy={posY}
                        r={nodeRadius}
                        fill={node.color}
                        stroke={
                          hasNextTarget
                            ? '#d98a2b'
                            : activeStop
                            ? isAllCompleted
                              ? '#d98a2b'
                              : activeStop.type === 'load'
                              ? '#d98a2b'
                              : '#d98a2b'
                            : '#3b4654'
                        }
                        strokeWidth={hasNextTarget ? 3 : activeStop ? 2.5 : 1}
                        opacity={activeStop ? 1 : 0.9}
                        filter={hasNextTarget ? 'url(#glowTarget)' : undefined}
                      />

                      {/* Sub-station moons/satellites projected in 3D */}
                      {node.subStations?.slice(0, 4).map((sub, sidx) => {
                        const subAngle = node.angle + (sidx + 1) * 0.9;
                        const subProj = projectOrbital(
                          wx + 22 * Math.cos(subAngle),
                          wy + 22 * Math.sin(subAngle),
                          0
                        );
                        return (
                          <g key={sub.id}>
                            <circle
                              cx={subProj.x}
                              cy={subProj.y}
                              r={Math.max(2.2, 3 * subProj.scale)}
                              fill="#6c7885"
                              opacity="0.75"
                            />
                            <text
                              x={subProj.x + 5}
                              y={subProj.y + 3}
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
                        y={posY - nodeRadius - 6}
                        textAnchor="middle"
                        className={`font-mono select-none ${
                          isGateway
                            ? 'text-[10px] font-semibold fill-purple-300'
                            : hasNextTarget
                            ? 'text-[12px] font-bold fill-teal-200'
                            : isLagrange
                            ? isFocused
                              ? 'text-[10px] font-bold fill-slate-100'
                              : 'text-[8px] font-medium fill-slate-400'
                            : 'text-[11px] font-bold fill-slate-200'
                        }`}
                      >
                        {node.name}
                      </text>

                      {/* Active Waypoint Badge Number */}
                      {activeStop && (
                        <g transform={`translate(${posX}, ${posY + nodeRadius + 14})`}>
                          <circle
                            cx={0}
                            cy={0}
                            r={10}
                            fill={isAllCompleted ? '#1c2630' : hasNextTarget ? '#1c2630' : activeStop.type === 'load' ? '#1c2630' : '#2a2117'}
                            stroke={isAllCompleted ? '#d98a2b' : hasNextTarget ? '#d98a2b' : activeStop.type === 'load' ? '#d98a2b' : '#d98a2b'}
                            strokeWidth="2"
                          />
                          {isAllCompleted ? (
                            <path
                              d="M -3 0 L -1 3 L 4 -2"
                              fill="none"
                              stroke="#d98a2b"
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
                                fill="#1c2630"
                                stroke="#d98a2b"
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
                                fill="#1c2430"
                                stroke="#5b9bd5"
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
            <div className="flex items-center gap-1.5 pointer-events-auto bg-[#191f26]/90 border border-[#2c3540] rounded-xl px-2.5 py-1">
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
                title="Reset 3D Angle, Pan & Zoom"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <span className="w-px h-4 bg-[#2c3540] mx-0.5" />
              <button
                type="button"
                onClick={() => {
                  if (pitch > 0.05) {
                    setPitch(0);
                    setYaw(0);
                  } else {
                    setPitch(DEFAULT_PITCH);
                  }
                }}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                  pitch > 0.05
                    ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                    : 'text-slate-300 hover:text-white border border-transparent'
                }`}
                title="Toggle 3D Orbital Perspective vs Flat 2D Top-Down"
              >
                {pitch > 0.05 ? '3D' : '2D'}
              </button>
              <button
                type="button"
                onClick={() => setDragMode((m) => (m === 'rotate' ? 'pan' : 'rotate'))}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                  dragMode === 'rotate'
                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                }`}
                title="Switch Left-Drag between 3D Rotate and Pan (Right-drag always pans)"
              >
                {dragMode === 'rotate' ? 'ROTATE' : 'PAN'}
              </button>
            </div>

            <div className="hidden sm:block text-[11px] bg-[#191f26]/90 border border-[#2c3540] rounded-xl px-3 py-1">
              <span>
                {dragMode === 'rotate'
                  ? 'drag: 3D rotate · right-drag: pan · scroll: zoom · 2×click'
                  : 'drag: pan · Shift+drag: pan · scroll: zoom · 2×click'}
              </span>
            </div>

            {/* Legend */}
            <div className="flex items-center gap-3 bg-[#191f26]/90 border border-[#2c3540] rounded-xl px-3 py-1 text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#d98a2b]"></span>
                <span className="text-teal-300">Pickup / Done</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#d98a2b]"></span>
                <span className="text-purple-300">Delivery</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#e8b46d]"></span>
                <span className="text-amber-300">Next Stop</span>
              </div>
            </div>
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
});

NavMap.displayName = 'NavMap';
