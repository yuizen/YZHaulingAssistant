import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { HaulingContract, ShipPreset, CargoBayDefinition } from '../types';
import { invalidateTelemetryShipCache } from '../utils/telemetryMapper';
import {
  SHIPS_PRESETS,
  getShipBays,
  getShipHaulingCapacity,
  getShipVaultCapacity,
  getShipManualOnlyCapacity,
} from '../data/shipsData';
import {
  formatAuec,
  calculateContainerBreakdown,
  autoDistributeCratesToBays,
  canPlaceCrateInBay,
  getBayMaxBoxFit,
  getBayMaxCountForSize,
  getShipMaxCountForSize,
  getPayloadRemainingCargoCrates,
} from '../utils/cargoMath';
import {
  Rocket,
  CheckCircle2,
  AlertTriangle,
  Plus,
  X,
  Box,
  Boxes,
  ArrowRight,
  Search,
  Layers,
  Shield,
  Lock,
  Unlock,
  RotateCcw,
  GripVertical,
  Trash2,
  ExternalLink,
  Ban,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface ShipViewProps {
  contracts: HaulingContract[];
  onRemoveFromShip: (contractId: string) => void;
  onGoToNavMap: () => void;
  selectedShipId?: string;
  onSelectShipId?: (id: string) => void;
}

const CUSTOM_SHIPS_KEY = 'yx_custom_ships_v1';
const CUSTOM_PLACEMENTS_KEY = 'yx_ship_crate_placements_v1';

// Standard Star Citizen SCU Box Dimensions and Footprints
// 1 SCU = 1.25m x 1.25m x 1.25m (1x1x1)
// 2 SCU = 2x1x1 | 4 SCU = 2x2x1 | 8 SCU = 2x2x2 | 16 SCU = 4x2x2 | 24 SCU = 6x2x2 | 32 SCU = 8x2x2
export interface CargoCrateItem {
  id: string;
  contractId: string;
  contractName: string;
  commodity: string;
  size: number;
  collected: boolean;
  origin: string;
  destination: string;
  bayId: string;
  bayName: string;
}

const getCommodityColor = (commodity: string) => {
  const norm = commodity.toLowerCase();
  if (norm.includes('waste') || norm.includes('scrap')) {
    return {
      bg: 'bg-amber-950/60',
      border: 'border-amber-600/70',
      text: 'text-amber-300',
      badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      accent: '#ad681a',
    };
  }
  if (norm.includes('beryl') || norm.includes('agricium') || norm.includes('quartz')) {
    return {
      bg: 'bg-emerald-950/60',
      border: 'border-emerald-500/70',
      text: 'text-emerald-300',
      badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      accent: '#3ba878',
    };
  }
  if (norm.includes('laranite') || norm.includes('titanium') || norm.includes('diamond')) {
    return {
      bg: 'bg-cyan-950/60',
      border: 'border-cyan-500/70',
      text: 'text-cyan-300',
      badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
      accent: '#5b9bd5',
    };
  }
  if (norm.includes('med') || norm.includes('pharma') || norm.includes('vaccine')) {
    return {
      bg: 'bg-rose-950/60',
      border: 'border-rose-500/70',
      text: 'text-rose-300',
      badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      accent: '#c95b5b',
    };
  }
  if (norm.includes('quant') || norm.includes('helium') || norm.includes('hydrogen')) {
    return {
      bg: 'bg-purple-950/60',
      border: 'border-purple-500/70',
      text: 'text-purple-300',
      badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
      accent: '#c87b22',
    };
  }
  return {
    bg: 'bg-teal-950/60',
    border: 'border-teal-500/70',
    text: 'text-teal-300',
    badge: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    accent: '#5b9bd5',
  };
};

export const ShipView: React.FC<ShipViewProps> = React.memo(({
  contracts,
  onRemoveFromShip,
  onGoToNavMap,
  selectedShipId: externalSelectedShipId,
  onSelectShipId: externalOnSelectShipId,
}) => {
  // Load preset ships + user custom ships
  const [fleet, setFleet] = useState<ShipPreset[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_SHIPS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return [...SHIPS_PRESETS, ...parsed];
        }
      }
    } catch (e) {
      console.warn('Failed to parse custom ships', e);
    }
    return SHIPS_PRESETS;
  });

  // Default to Drake Ironclad
  const [internalSelectedShipId, setInternalSelectedShipId] = useState<string>('ironclad');
  const selectedShipId = externalSelectedShipId || internalSelectedShipId;
  const setSelectedShipId = (id: string) => {
    setInternalSelectedShipId(id);
    externalOnSelectShipId?.(id);
  };
  const selectedShip =
    fleet.find((s) => s.id === selectedShipId) ||
    fleet.find((s) => s.id === 'ironclad') ||
    fleet[0];

  // Selected Active Bay for deep simulation view ('all' or bay.id)
  const [activeBayId, setActiveBayId] = useState<string>('all');

  // Simulation Filter: 'collected' (only loaded into hold) vs 'projected' (full ship manifest)
  const [simFilter, setSimFilter] = useState<'collected' | 'projected'>('collected');

  // Secure Vault Override (default FALSE: secure vaults excluded from hauling)
  const [unlockVaultOverride, setUnlockVaultOverride] = useState<boolean>(false);
  const [showCrateLimits, setShowCrateLimits] = useState<boolean>(false);

  // Persistent per-ship manual drag-and-drop crate placements: { [shipId]: { [crateId]: bayId | 'unassigned' } }
  const [customPlacementsByShip, setCustomPlacementsByShip] = useState<Record<string, Record<string, string>>>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_PLACEMENTS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {
      console.warn('Failed to load custom crate placements', e);
    }
    return {};
  });

  useEffect(() => {
    const persist = () => {
      try {
        localStorage.setItem(CUSTOM_PLACEMENTS_KEY, JSON.stringify(customPlacementsByShip));
      } catch (e) {
        console.warn('Failed to save custom crate placements', e);
      }
    };
    const timer = window.setTimeout(persist, 250);
    window.addEventListener('pagehide', persist);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', persist);
    };
  }, [customPlacementsByShip]);

  // Active Drag / Move State
  const [draggingCrateId, setDraggingCrateId] = useState<string | null>(null);
  const [dragOverBayId, setDragOverBayId] = useState<string | null>(null);
  const [dropErrorBanner, setDropErrorBanner] = useState<string | null>(null);

  // Hovered / Inspected / Tap-to-move Crate Telemetry HUD
  const [inspectedCrate, setInspectedCrate] = useState<CargoCrateItem | null>(null);

  // Ship Filter combobox state
  const [shipFilter, setShipFilter] = useState('');
  const [isShipDropdownOpen, setIsShipDropdownOpen] = useState(false);

  // Add Ship Modal state
  const [isAddShipModalOpen, setIsAddShipModalOpen] = useState(false);
  const [customShipName, setCustomShipName] = useState('');
  const [customManufacturer, setCustomManufacturer] = useState('');
  const [customSCU, setCustomSCU] = useState<number | ''>(120);
  const [customMaxBox, setCustomMaxBox] = useState<number>(32);
  const [customGridConfig, setCustomGridConfig] = useState('');

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-ship-dropdown="true"]') && !target.closest('[data-ship-trigger="true"]')) {
        setIsShipDropdownOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  // Auto-dismiss transient drop-rejection warning after 4 seconds
  useEffect(() => {
    if (!dropErrorBanner) return;
    const t = setTimeout(() => setDropErrorBanner(null), 4000);
    return () => clearTimeout(t);
  }, [dropErrorBanner]);

  const shipContracts = useMemo(
    () => contracts.filter((c) => c.inTruck && c.status !== 'completed'),
    [contracts]
  );

  const filteredFleet = useMemo(() => {
    const q = shipFilter.trim().toLowerCase();
    if (!q) return fleet;
    return fleet.filter(
      (ship) =>
        ship.name.toLowerCase().includes(q) ||
        ship.manufacturer.toLowerCase().includes(q) ||
        ship.cargoSCU.toString().includes(q) ||
        (ship.isConcept && 'concept'.includes(q))
    );
  }, [fleet, shipFilter]);

  const { totalShipSCU, scuCollected, scuPending, scuDelivered, totalPayout } = useMemo(() => {
    let remainingTotal = 0;
    let collected = 0;
    let pending = 0;
    let delivered = 0;
    let payout = 0;

    for (const c of shipContracts) {
      payout += c.payout;
      c.payloads.forEach((_, pIdx) => {
        const res = getPayloadRemainingCargoCrates(c, pIdx, selectedShip.maxContainerFit || 32);
        remainingTotal += res.remainingSCU;
        collected += res.inHoldSCU;
        pending += res.toCollectSCU;
        delivered += res.deliveredSCU;
      });
    }

    return {
      totalShipSCU: remainingTotal,
      scuCollected: collected,
      scuPending: pending,
      scuDelivered: delivered,
      totalPayout: payout,
    };
  }, [shipContracts, selectedShip.maxContainerFit]);

  // Authentic Cargo Grid Geometry & Vault Separation (sc-cargo.space verified)
  const shipBays: CargoBayDefinition[] = useMemo(() => getShipBays(selectedShip), [selectedShip]);
  const haulableSCU = useMemo(
    () => getShipHaulingCapacity(selectedShip, false),
    [selectedShip]
  );
  const vaultSCU = useMemo(() => getShipVaultCapacity(selectedShip), [selectedShip]);
  const manualOnlySCU = useMemo(() => getShipManualOnlyCapacity(selectedShip), [selectedShip]);
  const effectiveHaulCap = unlockVaultOverride ? haulableSCU + vaultSCU : haulableSCU;

  const isOverloaded = totalShipSCU > effectiveHaulCap;
  const capacityPercent = effectiveHaulCap > 0
    ? Math.min(100, Math.round((totalShipSCU / effectiveHaulCap) * 100))
    : 0;

  // Per-size ship-wide grid slot limits (e.g. Ironclad fits max 54 x 32-SCU even though total usable is 2,160 SCU)
  const shipMaxSizeCounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const size of [32, 24, 16, 8, 4, 2, 1]) {
      map[size] = getShipMaxCountForSize(shipBays, size, unlockVaultOverride);
    }
    return map;
  }, [shipBays, unlockVaultOverride]);

  const shipCustomPlacements = useMemo(
    () => customPlacementsByShip[selectedShip.id] || {},
    [customPlacementsByShip, selectedShip.id]
  );
  const hasCustomPlacements = Object.keys(shipCustomPlacements).length > 0;

  // Build deterministic crate list + distribute across valid 3D grids
  const { packedBays, unassignedCrates, unassignedReasons, allCratesList, crateBreakdown } = useMemo(() => {
    const rawCrates: CargoCrateItem[] = [];

    for (const c of shipContracts) {
      c.payloads.forEach((p, pIdx) => {
        const originStr = p.pickups?.map((x) => x.location).join(', ') || p.origin || 'Origin';
        const destStr = p.destinations?.map((x) => x.location).join(', ') || p.destination || 'Destination';
        const remaining = getPayloadRemainingCargoCrates(c, pIdx, selectedShip.maxContainerFit || 32);

        remaining.crates.forEach((crate) => {
          rawCrates.push({
            id: `${c.id}::${crate.id}`,
            contractId: c.id,
            contractName: c.name,
            commodity: p.commodity || 'General Cargo',
            size: crate.size,
            collected: crate.collected,
            origin: originStr,
            destination: destStr,
            bayId: '',
            bayName: '',
          });
        });
      });
    }

    const candidateCrates =
      simFilter === 'collected'
        ? rawCrates.filter((crate) => crate.collected)
        : rawCrates;

    const { packedBays: baysMap, unassigned, unassignedReasons: reasons } = autoDistributeCratesToBays(
      shipBays,
      candidateCrates,
      shipCustomPlacements,
      { allowSecureVault: unlockVaultOverride }
    );

    const breakdown: Record<number, number> = { 32: 0, 24: 0, 16: 0, 8: 0, 4: 0, 2: 0, 1: 0 };
    candidateCrates.forEach((c) => {
      breakdown[c.size] = (breakdown[c.size] || 0) + 1;
    });

    return {
      packedBays: baysMap,
      unassignedCrates: unassigned,
      unassignedReasons: reasons,
      allCratesList: candidateCrates,
      crateBreakdown: breakdown,
    };
  }, [shipContracts, selectedShip, shipBays, simFilter, shipCustomPlacements, unlockVaultOverride]);

  const activeDragCrate = useMemo(() => {
    if (!draggingCrateId) return null;
    return allCratesList.find((c) => c.id === draggingCrateId) || null;
  }, [draggingCrateId, allCratesList]);

  // Evaluate whether a crate can be moved into a specific target bay
  const checkDropAllowed = useCallback(
    (bay: CargoBayDefinition, crate: CargoCrateItem): { allowed: boolean; reason?: string } => {
      const existingCrates = (packedBays[bay.id] || []).filter((c) => c.id !== crate.id);
      const currentSizes = existingCrates.map((c) => c.size);
      return canPlaceCrateInBay(bay, currentSizes, crate.size, {
        allowSecureVault: unlockVaultOverride,
        allowManualOnly: true,
      });
    },
    [packedBays, unlockVaultOverride]
  );

  // Move crate manually (via drag-drop or click-to-move button)
  const handleMoveCrateToBay = useCallback(
    (crateId: string, targetBayId: string) => {
      const crate = allCratesList.find((c) => c.id === crateId);
      if (!crate) return;

      if (targetBayId === 'unassigned') {
        setCustomPlacementsByShip((prev) => ({
          ...prev,
          [selectedShip.id]: {
            ...(prev[selectedShip.id] || {}),
            [crateId]: 'unassigned',
          },
        }));
        setDropErrorBanner(null);
        return;
      }

      const targetBay = shipBays.find((b) => b.id === targetBayId);
      if (!targetBay) return;

      if (crate.bayId === targetBay.id) return;

      const validation = checkDropAllowed(targetBay, crate);
      if (!validation.allowed) {
        setDropErrorBanner(
          `Blocked ${crate.size} SCU crate → ${targetBay.name}: ${validation.reason || 'Does not fit on this grid'}`
        );
        return;
      }

      setCustomPlacementsByShip((prev) => ({
        ...prev,
        [selectedShip.id]: {
          ...(prev[selectedShip.id] || {}),
          [crateId]: targetBay.id,
        },
      }));
      setDropErrorBanner(null);
      if (inspectedCrate?.id === crateId) {
        setInspectedCrate({ ...crate, bayId: targetBay.id, bayName: targetBay.name });
      }
    },
    [allCratesList, selectedShip.id, shipBays, checkDropAllowed, inspectedCrate]
  );

  const handleResetPlacements = useCallback(() => {
    setCustomPlacementsByShip((prev) => {
      const next = { ...prev };
      delete next[selectedShip.id];
      return next;
    });
    setDropErrorBanner(null);
  }, [selectedShip.id]);

  const handleCreateCustomShip = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customShipName.trim() || !customSCU) return;

    const newShip: ShipPreset = {
      id: `custom-ship-${Date.now()}`,
      name: customShipName.trim(),
      manufacturer: customManufacturer.trim() || 'Custom Fleet',
      cargoSCU: Number(customSCU),
      maxContainerFit: Number(customMaxBox) || 32,
      gridConfig: customGridConfig.trim() || 'Customized Cargo Hold',
    };

    const updated = [...fleet, newShip];
    setFleet(updated);
    setSelectedShipId(newShip.id);

    try {
      const userCustomOnly = updated.filter(
        (s) => !SHIPS_PRESETS.some((orig) => orig.id === s.id)
      );
      localStorage.setItem(CUSTOM_SHIPS_KEY, JSON.stringify(userCustomOnly));
      invalidateTelemetryShipCache();
    } catch (err) {
      console.error(err);
    }

    setIsAddShipModalOpen(false);
    setCustomShipName('');
    setCustomManufacturer('');
    setCustomGridConfig('');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-scifi text-2xl font-bold tracking-wider text-slate-100 uppercase flex items-center gap-2.5">
            <Boxes className="w-6 h-6 text-teal-400" />
            <span>CARGO BAY GRID SIMULATOR</span>
          </h1>
          <p className="text-xs tracking-wider text-slate-400 font-mono mt-0.5">
            Pick your ship, check cargo fit, and drag crates between bays
          </p>
        </div>

        <button
          onClick={onGoToNavMap}
          className="px-3.5 py-1.5 rounded-xl bg-[#1c2630] hover:bg-[#1c2630] border border-teal-500/40 hover:border-teal-400 text-teal-300 font-mono text-xs font-bold transition-all cursor-pointer flex items-center gap-2 self-start sm:self-auto"
        >
          <span>PLOT ROUTE ON MAP</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Top 3 KPI Summary Strip (Capacity bar lives once inside the Ship card below) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-3.5 relative overflow-hidden">
          <div className="text-[10px] uppercase font-mono tracking-wider text-teal-400 font-bold flex items-center justify-between">
            <span>Loaded in Hold</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#d98a2b] tabular-nums mt-1">
            {scuCollected} <span className="text-xs font-normal text-teal-400/80">SCU</span>
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {allCratesList.length - unassignedCrates.length} crates fit on grid
            {unassignedCrates.length > 0 ? ` · ${unassignedCrates.length} don't fit` : ''}
          </div>
        </div>

        <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-3.5 relative overflow-hidden">
          <div className="text-[10px] uppercase font-mono tracking-wider text-amber-400 font-bold flex items-center justify-between">
            <span>Pending Pickup</span>
            <Box className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#d98a2b] tabular-nums mt-1">
            {scuPending} <span className="text-xs font-normal text-amber-400/80">SCU</span>
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {scuDelivered > 0 ? `${scuDelivered} SCU already delivered` : 'Waiting at pickup stations'}
          </div>
        </div>

        <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-3.5 relative overflow-hidden">
          <div className="text-[10px] uppercase font-mono tracking-wider text-slate-400">
            Manifest Payout
          </div>
          <div className="text-2xl font-bold font-mono text-[#d98a2b] tabular-nums mt-1">
            {formatAuec(totalPayout)} <span className="text-xs font-normal text-amber-400/80">aUEC</span>
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            Across {shipContracts.length} contract{shipContracts.length === 1 ? '' : 's'} on ship
          </div>
        </div>
      </div>

      {/* Ship Selector & Fleet Configuration */}
      <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-mono text-teal-400 uppercase tracking-wider">
                Active Vessel Fleet
              </label>
              <button
                type="button"
                onClick={() => setIsAddShipModalOpen(true)}
                className="text-[10px] font-mono text-teal-300 hover:text-white flex items-center gap-1 bg-[#212831] px-2 py-0.5 rounded border border-teal-500/30 transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Ship</span>
              </button>
            </div>

            <div className="relative" data-ship-dropdown="true">
              <div
                data-ship-trigger="true"
                onClick={() => setIsShipDropdownOpen(!isShipDropdownOpen)}
                className="w-full bg-[#151a20] border border-[#2c3540] hover:border-teal-400 rounded-lg px-3 py-2 text-sm text-white font-mono flex items-center justify-between cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="font-bold text-white truncate">{selectedShip.name}</span>
                  {selectedShip.isConcept && (
                    <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
                      CONCEPT
                    </span>
                  )}
                  <span className="text-teal-400 text-xs font-bold shrink-0">
                    ({haulableSCU} SCU)
                  </span>
                </div>
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-1" />
              </div>

              {isShipDropdownOpen && (
                <div
                  data-ship-dropdown="true"
                  className="absolute top-full left-0 right-0 mt-1 max-h-64 overflow-y-auto bg-[#151a20] border border-teal-500/40 rounded-xl shadow-2xl z-50 divide-y divide-[#212831]"
                >
                  <div className="p-2 sticky top-0 bg-[#151a20] border-b border-[#212831] z-10">
                    <div className="relative">
                      <input
                        type="text"
                        autoFocus
                        value={shipFilter}
                        onChange={(e) => setShipFilter(e.target.value)}
                        placeholder="Search ship (e.g. Ironclad, C2, Caterpillar)..."
                        className="w-full bg-[#191f26] border border-[#2c3540] focus:border-teal-400 rounded-lg pl-7 pr-3 py-1.5 text-xs text-white font-mono focus:outline-none"
                      />
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-2 pointer-events-none" />
                    </div>
                  </div>

                  <div className="divide-y divide-[#212831]">
                    {filteredFleet.map((ship) => {
                      const sHaul = getShipHaulingCapacity(ship, false);
                      const sVault = getShipVaultCapacity(ship);
                      return (
                        <button
                          key={ship.id}
                          type="button"
                          onClick={() => {
                            setSelectedShipId(ship.id);
                            setActiveBayId('all');
                            setIsShipDropdownOpen(false);
                            setShipFilter('');
                            setDropErrorBanner(null);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            ship.id === selectedShip.id
                              ? 'bg-teal-500/20 text-teal-300 font-bold'
                              : 'text-slate-200 hover:bg-[#212831] hover:text-teal-300'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-bold truncate text-white">{ship.name}</span>
                              {ship.isConcept && (
                                <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
                                  CONCEPT
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">{ship.manufacturer}</div>
                          </div>
                          <div className="text-right shrink-0 flex items-center gap-1.5">
                            <span className="text-teal-400 font-bold bg-teal-500/10 px-1.5 py-0.5 rounded border border-teal-500/30">
                              {sHaul} SCU
                            </span>
                            {sVault > 0 && (
                              <span
                                title="Secure Vault capacity (excluded from normal hauling by default)"
                                className="text-amber-300 text-[10px] bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/30"
                              >
                                +{sVault} vault
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
              Manufacturer &amp; Grid Specs
            </div>
            <div className="text-xs font-mono text-slate-200">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-teal-300 font-bold">{selectedShip.manufacturer}</span>
                {selectedShip.isConcept && (
                  <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    CONCEPT SHIP
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 truncate" title={selectedShip.gridConfig}>
                {selectedShip.gridConfig}
              </div>
            </div>
          </div>

          <div className="text-right flex items-center justify-end gap-3">
            <div>
              <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
                Max Container / 32-SCU Cap
              </div>
              <div className="text-base font-bold font-mono text-teal-300">
                {selectedShip.maxContainerFit} SCU Max
                {shipMaxSizeCounts[32] > 0 && (
                  <span className="text-xs text-slate-300 ml-1.5">
                    ({shipMaxSizeCounts[32]}× 32-SCU)
                  </span>
                )}
              </div>
            </div>
            <a
              href="https://sc-cargo.space/"
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-lg bg-[#151a20] border border-teal-500/30 text-teal-400 hover:text-white hover:border-teal-400 transition-colors"
              title="Reference sc-cargo.space 3D cargo grid specifications"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Capacity Bar & Vault Exclusion Notice */}
        <div className="space-y-1.5 pt-2 border-t border-[#2c3540]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-slate-300">
                Cargo Load: <strong className="text-white font-bold">{totalShipSCU}</strong> /{' '}
                {effectiveHaulCap} SCU
                <span className="text-slate-400 ml-2">
                  {effectiveHaulCap - totalShipSCU >= 0
                    ? `(${effectiveHaulCap - totalShipSCU} SCU free)`
                    : `(${Math.abs(effectiveHaulCap - totalShipSCU)} SCU over limit)`}
                </span>
                {(vaultSCU > 0 || manualOnlySCU > 0) && (
                  <span
                    className="text-[11px] text-amber-300/90 ml-2"
                    title="Excluded from default hauling capacity because these bays cannot be auto-loaded via freight elevator"
                  >
                    {manualOnlySCU > 0 ? `· ${manualOnlySCU} SCU Manual-only` : ''}
                    {vaultSCU > 0 ? ` · ${vaultSCU} SCU Secure Vault ${unlockVaultOverride ? '(unlocked)' : '(excluded)'}` : ''}
                  </span>
                )}
              </span>
            <span
              className={`font-bold ${
                isOverloaded
                  ? 'text-red-400'
                  : capacityPercent > 85
                  ? 'text-amber-400'
                  : 'text-teal-400'
              }`}
            >
              {capacityPercent}% capacity
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-[#151a20] border border-[#2c3540] overflow-hidden p-0.5">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isOverloaded ? 'bg-[#e06d32]' : 'bg-[#3ba878]'
              }`}
              style={{ width: `${capacityPercent}%` }}
            />
          </div>

          {isOverloaded && (
            <div className="flex items-center gap-1.5 text-xs text-red-400 font-mono pt-1">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Warning: Total cargo ({totalShipSCU} SCU) exceeds {selectedShip.name} haulable limit ({effectiveHaulCap} SCU)!
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Crate Decomposition & Grid Limits Bar (collapsed by default) */}
      <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-4 space-y-3">
        <div
          className={`flex flex-col md:flex-row md:items-center justify-between gap-3 ${
            showCrateLimits ? 'pb-3 border-b border-[#2c3540]' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => setShowCrateLimits((prev) => !prev)}
            aria-expanded={showCrateLimits}
            className="text-left flex items-center gap-2 cursor-pointer group"
          >
            {showCrateLimits ? (
              <ChevronUp className="w-4 h-4 text-teal-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-teal-400 shrink-0" />
            )}
            <div>
              <div className="text-xs font-mono font-bold text-teal-400 uppercase tracking-wider flex items-center gap-2 flex-wrap group-hover:text-teal-300">
                <Layers className="w-3.5 h-3.5 text-teal-400" />
                <span>Crate Breakdown &amp; Grid Limits</span>
                {unassignedCrates.length > 0 ? (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/50 normal-case">
                    {unassignedCrates.length} crate{unassignedCrates.length === 1 ? '' : 's'} off-grid
                  </span>
                ) : (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-700/40 normal-case">
                    {allCratesList.length} crate{allCratesList.length === 1 ? '' : 's'} fit
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                {showCrateLimits ? 'Hide per-size grid limits' : 'Show 32→1 SCU crate counts vs. ship grid max'}
              </div>
            </div>
          </button>

          {/* Controls: Secure Vault Lock Toggle + Sim Mode Switcher */}
          <div className="flex items-center gap-2.5 flex-wrap">
            {vaultSCU > 0 && (
              <button
                type="button"
                onClick={() => setUnlockVaultOverride((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
                  unlockVaultOverride
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : 'bg-[#151a20] text-slate-400 hover:text-amber-300 border-[#2c3540]'
                }`}
                title="Secure Vaults are excluded while hauling by default because they hold smaller manual crates. Toggle to allow stowing."
              >
                {unlockVaultOverride ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{unlockVaultOverride ? `Vault Unlocked (+${vaultSCU} SCU)` : `Secure Vault Excluded (${vaultSCU} SCU)`}</span>
              </button>
            )}

            <div className="bg-[#151a20] p-1 rounded-lg border border-[#2c3540] flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSimFilter('collected')}
                className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold transition-all cursor-pointer ${
                  simFilter === 'collected'
                    ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                In Hold ({scuCollected} SCU)
              </button>
              <button
                type="button"
                onClick={() => setSimFilter('projected')}
                className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold transition-all cursor-pointer ${
                  simFilter === 'projected'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Full Manifest ({totalShipSCU} SCU)
              </button>
            </div>
          </div>
        </div>

        {/* Crate Tiles: rendered only when expanded */}
        {showCrateLimits && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {[32, 24, 16, 8, 4, 2, 1].map((boxSize) => {
              const count = crateBreakdown[boxSize] || 0;
              const totalVol = count * boxSize;
              const maxOnShip = shipMaxSizeCounts[boxSize] || 0;
              const overGridLimit = count > maxOnShip;

              return (
                <div
                  key={boxSize}
                  className={`rounded-lg p-2 border font-mono transition-all text-center ${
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
                  <div className={`text-[10px] ${overGridLimit ? 'text-red-400 font-bold' : 'text-teal-400/80'}`}>
                    {totalVol} SCU · Max {maxOnShip}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Cargo Bay Simulation Canvas with Constraint-Validated Drag-and-Drop */}
      <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-5 space-y-4">
        {/* Bay Navigation Switcher Tabs + Reset Layout Button */}
        <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-[#2c3540]">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveBayId('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeBayId === 'all'
                  ? 'bg-teal-500/20 text-teal-300 border border-teal-500/50'
                  : 'bg-[#151a20] text-slate-400 hover:text-white border border-[#2c3540]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-teal-400" />
              <span>ALL DECKS OVERVIEW</span>
            </button>

            {shipBays.map((bay) => {
              const bayCrates = packedBays[bay.id] || [];
              const bayUsedSCU = bayCrates.reduce((s, c) => s + c.size, 0);
              const isSelected = activeBayId === bay.id;
              const isVaultLocked = bay.isSecureVault && !unlockVaultOverride;
              const isManualBay = Boolean(bay.isManualOnly);

              return (
                <button
                  key={bay.id}
                  type="button"
                  onClick={() => setActiveBayId(bay.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-teal-500/20 text-teal-300 border border-teal-500/50'
                      : isVaultLocked || isManualBay
                      ? 'bg-[#241c13] text-amber-400/85 border border-amber-600/35 hover:border-amber-500/60'
                      : 'bg-[#151a20] text-slate-400 hover:text-white border border-[#2c3540]'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: bay.color || '#d98a2b' }} />
                  <span>{bay.name}</span>
                  <span className="text-[10px] text-teal-400/80 ml-1">
                    ({bayUsedSCU}/{bay.capacitySCU})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-[11px] font-mono">
            {hasCustomPlacements && (
              <button
                type="button"
                onClick={handleResetPlacements}
                className="px-2.5 py-1 rounded-lg bg-[#191f26] hover:bg-[#212831] border border-teal-500/40 text-teal-300 hover:text-white flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Clear manual drag positions and auto-pack optimally"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Auto-Distribute Grids</span>
              </button>
            )}
            <span className="text-slate-400 hidden sm:flex items-center gap-1.5">
              <GripVertical className="w-3.5 h-3.5 text-teal-400" />
              <span>Drag crates between bays, or click to inspect/move</span>
            </span>
          </div>
        </div>

        {shipContracts.length === 0 && (
          <div className="p-6 text-center rounded-xl bg-[#151a20] border border-[#212831] font-mono text-xs space-y-1">
            <p className="text-slate-200 font-bold">No contracts loaded on this ship yet.</p>
            <p className="text-[11px] text-slate-400">
              Open the <strong className="text-teal-300">Hauling</strong> tab and click <strong className="text-teal-300">+ ADD TO SHIP</strong> on a contract to preview how its crates pack here.
            </p>
          </div>
        )}

        {/* Drop Rejection Feedback Toast */}
        {dropErrorBanner && (
          <div className="bg-red-950/70 border border-red-500/60 rounded-xl p-3 text-xs font-mono text-red-200 flex items-center justify-between gap-3 animate-fadeIn">
            <div className="flex items-center gap-2">
              <Ban className="w-4 h-4 text-red-400 shrink-0" />
              <span>{dropErrorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setDropErrorBanner(null)}
              className="text-red-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Unassigned / Overflow Staging Tray (Always rendered if crates don't fit on grid OR while dragging so user can unstage) */}
        {(unassignedCrates.length > 0 || activeDragCrate) && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverBayId('unassigned');
            }}
            onDragLeave={() => {
              if (dragOverBayId === 'unassigned') setDragOverBayId(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const cid = draggingCrateId || e.dataTransfer.getData('text/plain');
              setDragOverBayId(null);
              setDraggingCrateId(null);
              if (cid) handleMoveCrateToBay(cid, 'unassigned');
            }}
            className={`rounded-xl p-4 border-2 border-dashed transition-all space-y-2.5 ${
              dragOverBayId === 'unassigned'
                ? 'bg-amber-950/30 border-amber-400'
                : unassignedCrates.length > 0
                ? 'bg-red-950/20 border-red-500/50'
                : 'bg-[#151a20] border-[#2c3540]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className={`w-4 h-4 ${unassignedCrates.length > 0 ? 'text-red-400' : 'text-amber-400'}`} />
                <span className={unassignedCrates.length > 0 ? 'text-red-300' : 'text-amber-300'}>
                  OFF-GRID STAGING / DOES NOT FIT ({unassignedCrates.length} crates ·{' '}
                  {unassignedCrates.reduce((s, c) => s + c.size, 0)} SCU)
                </span>
              </div>
              <span className="text-[11px] text-slate-400">
                Drop any crate here to temporarily unstage, or drag overflow crates into a grid that fits
              </span>
            </div>

            {unassignedCrates.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {unassignedCrates.map((crate) => {
                  const colTheme = getCommodityColor(crate.commodity);
                  const reason = unassignedReasons[crate.id];
                  const isInspected = inspectedCrate?.id === crate.id;
                  return (
                    <div
                      key={crate.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggingCrateId(crate.id);
                        e.dataTransfer.setData('text/plain', crate.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingCrateId(null);
                        setDragOverBayId(null);
                      }}
                      onClick={() => setInspectedCrate(crate)}
                      title={reason}
                      className={`px-2.5 py-2 rounded-lg border font-mono cursor-grab active:cursor-grabbing flex flex-col gap-1 min-w-[120px] ${
                        isInspected
                          ? 'bg-red-950/70 border-white'
                          : 'bg-[#191f26] border-red-500/50 hover:border-red-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[10px] font-bold px-1.5 rounded ${colTheme.badge}`}>
                          {crate.size} SCU
                        </span>
                        <GripVertical className="w-3 h-3 text-slate-500" />
                      </div>
                      <div className={`text-[11px] font-bold truncate ${colTheme.text}`}>
                        {crate.commodity}
                      </div>
                      <div className="text-[9px] text-red-300/90 leading-tight max-w-[160px]">
                        {reason}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Inspected Crate Telemetry Floating Ribbon + Quick Move Target Picker */}
        {inspectedCrate && (
          <div className="bg-[#191f26] border border-teal-500/50 rounded-xl p-3 text-xs font-mono space-y-2.5 animate-fadeIn shadow-xl">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded bg-teal-500/10 border border-teal-500/40 text-teal-300 font-bold text-sm">
                  {inspectedCrate.size} SCU
                </div>
                <div>
                  <div className="font-bold text-white text-sm flex items-center gap-2">
                    <span>{inspectedCrate.commodity}</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30">
                      {inspectedCrate.bayId === 'unassigned' ? 'OFF-GRID' : 'MAG-LOCKED'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Contract: <span className="text-slate-200">{inspectedCrate.contractName}</span> · Deck:{' '}
                    <span className="text-teal-300">{inspectedCrate.bayName}</span>
                  </div>
                </div>
              </div>

              <div className="text-right text-[11px] text-slate-400 hidden sm:block">
                <div>
                  Route: <span className="text-teal-300">{inspectedCrate.origin}</span> →{' '}
                  <span className="text-purple-300">{inspectedCrate.destination}</span>
                </div>
                <div className="text-slate-500 text-[10px] mt-0.5">
                  Drag crate or pick target bay below to relocate
                </div>
              </div>

              <button
                onClick={() => setInspectedCrate(null)}
                className="text-slate-500 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Click-to-Move Bar for Touch/Precision Control */}
            <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-[#2c3540]">
              <span className="text-[10px] text-slate-500 uppercase mr-1">Move {inspectedCrate.size}-SCU to:</span>
              {shipBays.map((bay) => {
                const isCurrent = inspectedCrate.bayId === bay.id;
                const check = checkDropAllowed(bay, inspectedCrate);
                return (
                  <button
                    key={bay.id}
                    type="button"
                    disabled={isCurrent || !check.allowed}
                    onClick={() => handleMoveCrateToBay(inspectedCrate.id, bay.id)}
                    title={isCurrent ? 'Current bay' : check.allowed ? `Move to ${bay.name}` : check.reason}
                    className={`px-2 py-1 rounded text-[10px] font-bold border transition-all ${
                      isCurrent
                        ? 'bg-teal-500/25 text-teal-200 border-teal-400/60 cursor-default'
                        : check.allowed
                        ? 'bg-[#191f26] hover:bg-teal-500/20 text-slate-200 hover:text-teal-200 border-[#3b4654] hover:border-teal-400 cursor-pointer'
                        : 'bg-[#151a20] text-slate-600 border-[#212831] cursor-not-allowed line-through'
                    }`}
                  >
                    {bay.name}
                  </button>
                );
              })}
              {inspectedCrate.bayId !== 'unassigned' && (
                <button
                  type="button"
                  onClick={() => handleMoveCrateToBay(inspectedCrate.id, 'unassigned')}
                  className="px-2 py-1 rounded text-[10px] font-bold border bg-[#241c13] hover:bg-amber-950/60 text-amber-300 border-amber-600/40 cursor-pointer"
                >
                  Unstage Off-Grid
                </button>
              )}
            </div>
          </div>
        )}

        {/* Render Cargo Bays Blueprint Representation */}
        <div className={activeBayId === 'all' ? 'grid grid-cols-1 xl:grid-cols-2 gap-5 2xl:gap-6' : 'space-y-6'}>
          {shipBays
            .filter((bay) => activeBayId === 'all' || activeBayId === bay.id)
            .map((bay) => {
              const crates = packedBays[bay.id] || [];
              const bayUsedSCU = crates.reduce((s, c) => s + c.size, 0);
              const bayCapacity = bay.capacitySCU;
              const bayPct = bayCapacity > 0 ? Math.min(100, Math.round((bayUsedSCU / bayCapacity) * 100)) : 0;

              const bayMax32 = getBayMaxCountForSize(bay, 32);
              const bayUsed32 = crates.filter((c) => c.size === 32).length;
              const bayMaxSingleBox = getBayMaxBoxFit(bay);
              const isVaultLocked = bay.isSecureVault && !unlockVaultOverride;

              // Live drag validation feedback for this specific bay
              const dragCheck =
                activeDragCrate && activeDragCrate.bayId !== bay.id
                  ? checkDropAllowed(bay, activeDragCrate)
                  : null;
              const isDropHover = dragOverBayId === bay.id;

              return (
                <div
                  key={bay.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverBayId !== bay.id) setDragOverBayId(bay.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverBayId === bay.id) setDragOverBayId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const cid = draggingCrateId || e.dataTransfer.getData('text/plain');
                    setDragOverBayId(null);
                    setDraggingCrateId(null);
                    if (cid) handleMoveCrateToBay(cid, bay.id);
                  }}
                  className={`rounded-xl p-4 space-y-3 relative overflow-hidden border transition-all ${
                    dragCheck
                      ? dragCheck.allowed
                        ? isDropHover
                          ? 'bg-[#1c2630] border-emerald-400'
                          : 'bg-[#151a20] border-emerald-500/50'
                        : isDropHover
                        ? 'bg-red-950/30 border-red-500'
                        : 'bg-[#151a20] border-red-500/35 opacity-80'
                      : isVaultLocked
                      ? 'bg-[#1b1712] border-amber-600/40'
                      : 'bg-[#151a20] border-[#2c3540]'
                  }`}
                >
                  {/* Bay Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#212831]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: bay.color || '#d98a2b' }}
                      />
                      <h4 className="font-scifi text-sm font-bold text-white tracking-wider uppercase">
                        {bay.name}
                      </h4>
                      <span className="text-[10px] font-mono text-slate-400 px-1.5 py-0.5 bg-[#191f26] rounded border border-[#2c3540]">
                        {bay.rows}×{bay.cols}×{bay.height} SCU · Max {bayMaxSingleBox}-SCU
                      </span>
                      {bayMax32 > 0 && !bay.isSecureVault && !bay.isManualOnly && (
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                            bayUsed32 >= bayMax32
                              ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                              : 'bg-[#191f26] text-teal-300 border-teal-500/30'
                          }`}
                        >
                          32-SCU: {bayUsed32}/{bayMax32}
                        </span>
                      )}
                      {bay.isManualOnly && (
                        <span
                          title={bay.exclusionNote || 'Excluded from automatic hauling; drag crates here manually.'}
                          className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/45 flex items-center gap-1"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          <span>MANUAL ONLY · BUGGY GRID</span>
                        </span>
                      )}
                      {bay.isSecureVault && (
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                          {isVaultLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                          <span>{isVaultLocked ? 'SECURE VAULT · EXCLUDED' : 'SECURE VAULT · UNLOCKED'}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs font-mono">
                      <span className="text-slate-300">
                        <strong className="text-teal-300 font-bold">{bayUsedSCU}</strong> / {bayCapacity} SCU
                      </span>
                      <span className="text-[11px] font-bold text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded border border-teal-500/30">
                        {bayPct}% utilized
                      </span>
                    </div>
                  </div>

                  {/* Drag Target Validation Strip */}
                  {dragCheck && (
                    <div
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold flex items-center gap-2 ${
                        dragCheck.allowed
                          ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40'
                          : 'bg-red-950/60 text-red-300 border border-red-500/40'
                      }`}
                    >
                      {dragCheck.allowed ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>COMPATIBLE GRID · Drop {activeDragCrate?.size} SCU crate here</span>
                        </>
                      ) : (
                        <>
                          <Ban className="w-3.5 h-3.5 text-red-400 shrink-0" />
                          <span>CANNOT PLACE HERE · {dragCheck.reason}</span>
                        </>
                      )}
                    </div>
                  )}

                  {/* Visual Cargo Deck Grid */}
                  <div className="relative rounded-lg bg-[#151a20] border border-[#212831] p-3 overflow-x-auto min-h-[150px]">
                    <div className="absolute inset-0 bg-[radial-gradient(#182844_1px,transparent_1px)] [background-size:16px_16px] opacity-40 pointer-events-none" />

                    {crates.length === 0 ? (
                      <div className="py-10 text-center text-xs font-mono text-slate-500 space-y-1 relative z-10">
                        {isVaultLocked ? (
                          <>
                            <Shield className="w-7 h-7 text-amber-500/60 mx-auto mb-1 stroke-1.5" />
                            <p className="text-amber-300/90 font-bold">
                              SECURE VAULT · RESERVED OUTSIDE HAULING ({bay.capacitySCU} SCU)
                            </p>
                            <p className="text-[10px] text-slate-500">
                              Excluded from hauling capacity ({haulableSCU} SCU usable). Unlock above only if storing personal boxes (≤{bayMaxSingleBox} SCU).
                            </p>
                          </>
                        ) : bay.isManualOnly ? (
                          <>
                            <AlertTriangle className="w-7 h-7 text-amber-500/75 mx-auto mb-1 stroke-1.5" />
                            <p className="text-amber-300 font-bold">
                              MANUAL-ONLY GRID · EXCLUDED FROM AUTO-HAULING ({bay.capacitySCU} SCU)
                            </p>
                            <p className="text-[10px] text-slate-400 max-w-md mx-auto">
                              {bay.exclusionNote || 'Excluded due to in-game grid instability.'} Drag or click-to-move crates (≤{bayMaxSingleBox} SCU) here manually if needed.
                            </p>
                          </>
                        ) : (
                          <>
                            <Box className="w-8 h-8 text-slate-600 mx-auto mb-1 stroke-1" />
                            <p className="text-slate-400 font-bold">CARGO BAY CLEAR · NO CONTAINERS LOADED</p>
                            <p className="text-[10px] text-slate-600">
                              {simFilter === 'collected'
                                ? 'Collect cargo or drag crates into this bay'
                                : 'Drop compatible crates here or assign contracts to ship'}
                            </p>
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2.5 relative z-10">
                        {crates.map((crate) => {
                          const colTheme = getCommodityColor(crate.commodity);
                          const isInspected = inspectedCrate?.id === crate.id;
                          const isBeingDragged = draggingCrateId === crate.id;

                          const widthClass =
                            crate.size >= 32
                              ? 'w-36 min-h-[85px]'
                              : crate.size >= 16
                              ? 'w-28 min-h-[75px]'
                              : crate.size >= 8
                              ? 'w-20 min-h-[65px]'
                              : crate.size >= 4
                              ? 'w-16 min-h-[55px]'
                              : 'w-12 min-h-[48px]';

                          return (
                            <div
                              key={crate.id}
                              draggable
                              onDragStart={(e) => {
                                setDraggingCrateId(crate.id);
                                setInspectedCrate(crate);
                                e.dataTransfer.setData('text/plain', crate.id);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragEnd={() => {
                                setDraggingCrateId(null);
                                setDragOverBayId(null);
                              }}
                              onMouseEnter={() => {
                                if (!draggingCrateId) setInspectedCrate(crate);
                              }}
                              onClick={() => setInspectedCrate(crate)}
                              className={`${widthClass} ${colTheme.bg} border ${
                                isBeingDragged
                                  ? 'opacity-45 border-dashed border-white'
                                  : isInspected
                                  ? 'border-white scale-[1.02]'
                                  : colTheme.border
                              } rounded-lg p-2 flex flex-col justify-between transition-all cursor-grab active:cursor-grabbing relative group select-none`}
                            >
                              {/* Top Bar: Size & Drag Handle */}
                              <div className="flex items-center justify-between">
                                <span className={`text-[10px] font-mono font-bold px-1 rounded ${colTheme.badge}`}>
                                  {crate.size}
                                </span>
                                <GripVertical className="w-3 h-3 text-slate-500 group-hover:text-slate-200 transition-colors" />
                              </div>

                              {/* Center: Commodity Title */}
                              <div className="my-1">
                                <div className={`text-[11px] font-mono font-bold truncate ${colTheme.text}`}>
                                  {crate.commodity}
                                </div>
                                <div className="text-[9px] font-mono text-slate-400 truncate">
                                  {crate.contractName}
                                </div>
                              </div>

                              {/* Bottom: Deck Mag-lock Footer */}
                              <div className="text-[8px] font-mono uppercase tracking-wider text-slate-500 flex items-center justify-between pt-1 border-t border-white/10">
                                <span>{shipCustomPlacements[crate.id] ? 'MANUAL' : 'MAG-LOCK'}</span>
                                <span className="text-slate-400 font-bold">{crate.size} SCU</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Loaded Manifest Contracts */}
      <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-[#2c3540]">
          <div>
            <h3 className="font-scifi text-base font-bold text-white tracking-wider flex items-center gap-2">
              <Rocket className="w-4 h-4 text-teal-400" />
              <span>ASSIGNED MANIFEST CONTRACTS ({shipContracts.length})</span>
            </h3>
            <p className="text-xs font-mono text-slate-400 mt-0.5">
              Hauling contracts assigned to {selectedShip.name} hold
            </p>
          </div>
          <button
            onClick={onGoToNavMap}
            className="text-xs font-mono text-teal-400 hover:text-white transition-colors cursor-pointer"
          >
            Open Nav Map Route →
          </button>
        </div>

        {shipContracts.length === 0 ? (
          <div className="p-6 text-center text-xs font-mono text-slate-400 bg-[#151a20] rounded-xl border border-[#212831]">
            No contracts currently loaded on {selectedShip.name}. Go to the Hauling tab and click &quot;+ ADD TO SHIP&quot; on any contract to allocate cargo.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {shipContracts.map((c) => {
              const contractSCU = c.payloads.reduce((sum, p) => sum + p.qtySCU, 0);

              let cPickDone = 0;
              let cDestDone = 0;
              for (const p of c.payloads) {
                if (p.pickups && p.pickups.length > 0) {
                  for (const pick of p.pickups) {
                    if (pick.completed) cPickDone += pick.scu;
                  }
                } else {
                  cPickDone += c.containers.filter((b) => b.collected).reduce((s, b) => s + b.size, 0);
                }

                if (p.destinations && p.destinations.length > 0) {
                  for (const dest of p.destinations) {
                    if (dest.completed) {
                      cDestDone += dest.scu;
                    } else if (dest.deliveredScu && dest.deliveredScu > 0) {
                      cDestDone += Math.min(dest.scu, dest.deliveredScu);
                    }
                  }
                }
              }

              const cPendingToCollect = Math.max(0, contractSCU - cPickDone);
              const cInHold = Math.max(0, cPickDone - cDestDone);

              return (
                <div
                  key={c.id}
                  className="bg-[#151a20] border border-[#2c3540] hover:border-teal-500/40 rounded-xl p-3.5 space-y-2.5 text-xs font-mono transition-all"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-bold text-white text-sm">{c.name}</h4>
                      <div className="text-[11px] text-teal-400/90 mt-0.5">
                        {contractSCU} SCU · {c.payloads.map((p) => p.commodity).join(', ')}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-amber-400 font-bold">{formatAuec(c.payout)} aUEC</div>
                      <button
                        onClick={() => onRemoveFromShip(c.id)}
                        className="text-[10px] text-rose-400/80 hover:text-rose-300 transition-colors mt-1 cursor-pointer flex items-center gap-1 justify-end"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Unload</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[10px]">
                    <div className="bg-[#151a20] border border-[#212831] p-1.5 rounded flex items-center justify-between">
                      <span className="text-slate-400">In Hold:</span>
                      <strong className="text-teal-300 font-bold">{cInHold} SCU</strong>
                    </div>
                    <div className="bg-[#151a20] border border-[#212831] p-1.5 rounded flex items-center justify-between">
                      <span className="text-slate-400">To Collect:</span>
                      <strong className="text-amber-400 font-bold">{cPendingToCollect} SCU</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Custom Ship Modal */}
      {isAddShipModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0b0e12]/88">
          <div className="relative w-full max-w-md bg-[#191f26] border border-[#2c3540] rounded-2xl shadow-2xl p-6 text-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-[#2c3540]">
              <h3 className="font-scifi text-lg font-bold text-[#d98a2b] flex items-center gap-2">
                <Rocket className="w-4 h-4" />
                <span>ADD CUSTOM SHIP</span>
              </h3>
              <button
                onClick={() => setIsAddShipModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomShip} className="space-y-3.5 mt-4 text-xs font-mono">
              <div>
                <label className="block text-slate-400 uppercase text-[10px] mb-1">
                  Ship Model / Name
                </label>
                <input
                  type="text"
                  value={customShipName}
                  onChange={(e) => setCustomShipName(e.target.value)}
                  placeholder="e.g. RSI Polaris, Zeus MR, Carrack..."
                  required
                  className="w-full bg-[#151a20] border border-[#2c3540] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-teal-400"
                />
              </div>

              <div>
                <label className="block text-slate-400 uppercase text-[10px] mb-1">
                  Manufacturer
                </label>
                <input
                  type="text"
                  value={customManufacturer}
                  onChange={(e) => setCustomManufacturer(e.target.value)}
                  placeholder="e.g. Drake Interplanetary, RSI, Crusader..."
                  className="w-full bg-[#151a20] border border-[#2c3540] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-teal-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 uppercase text-[10px] mb-1">
                    Cargo Capacity (SCU)
                  </label>
                  <input
                    type="number"
                    value={customSCU}
                    onChange={(e) => setCustomSCU(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="e.g. 576"
                    required
                    className="w-full bg-[#151a20] border border-[#2c3540] rounded-lg px-3 py-2 text-teal-300 font-mono font-bold focus:outline-none focus:border-teal-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 uppercase text-[10px] mb-1">
                    Max Box Fit (SCU)
                  </label>
                  <select
                    value={customMaxBox}
                    onChange={(e) => setCustomMaxBox(Number(e.target.value))}
                    className="w-full bg-[#151a20] border border-[#2c3540] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-teal-400"
                  >
                    <option value={32}>32 SCU</option>
                    <option value={24}>24 SCU</option>
                    <option value={16}>16 SCU</option>
                    <option value={8}>8 SCU</option>
                    <option value={4}>4 SCU</option>
                    <option value={2}>2 SCU</option>
                    <option value={1}>1 SCU</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 uppercase text-[10px] mb-1">
                  Grid Configuration Details
                </label>
                <input
                  type="text"
                  value={customGridConfig}
                  onChange={(e) => setCustomGridConfig(e.target.value)}
                  placeholder="e.g. Double-deck hydraulic elevator cargo bay"
                  className="w-full bg-[#151a20] border border-[#2c3540] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-teal-400"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#d98a2b] hover:bg-[#e59a3e] text-[#12161b] font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg transition-all cursor-pointer mt-2"
              >
                <Plus className="w-4 h-4" />
                <span>SAVE SHIP TO FLEET</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
});

ShipView.displayName = 'ShipView';
