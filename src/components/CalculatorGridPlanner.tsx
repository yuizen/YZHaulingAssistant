import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { ShipPreset, CargoBayDefinition } from '../types';
import {
  SHIPS_PRESETS,
  getShipBays,
  getShipHaulingCapacity,
  getShipVaultCapacity,
  getShipManualOnlyCapacity,
} from '../data/shipsData';
import {
  SCU_SIZES,
  autoFillShipBaysMaxFit,
  autoDistributeCratesToBays,
  canPlaceCrateInBay,
  getBayMaxBoxFit,
  getBayMaxCountForSize,
  getShipMaxCountForSize,
} from '../utils/cargoMath';
import {
  Boxes,
  Search,
  ExternalLink,
  AlertTriangle,
  Layers,
  Lock,
  Unlock,
  RotateCcw,
  GripVertical,
  Ban,
  X,
  CheckCircle2,
  Shield,
  Box,
  Plus,
  Minus,
  Sparkles,
  Trash2,
} from 'lucide-react';

const CUSTOM_SHIPS_KEY = 'yx_custom_ships_v1';
const MAX_RENDERED_CRATES_PER_BAY = 240;

interface CalculatorGridPlannerProps {
  defaultShipId?: string;
}

export interface PlannedCrateItem {
  id: string;
  size: number;
  label: string;
  bayId: string;
  bayName: string;
}

const getSizeTheme = (size: number) => {
  switch (size) {
    case 32:
      return {
        bg: 'bg-teal-950/60',
        border: 'border-teal-500/70',
        text: 'text-teal-300',
        badge: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
      };
    case 24:
      return {
        bg: 'bg-emerald-950/60',
        border: 'border-emerald-500/70',
        text: 'text-emerald-300',
        badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      };
    case 16:
      return {
        bg: 'bg-cyan-950/60',
        border: 'border-cyan-500/70',
        text: 'text-cyan-300',
        badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
      };
    case 8:
      return {
        bg: 'bg-amber-950/60',
        border: 'border-amber-500/70',
        text: 'text-amber-300',
        badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      };
    case 4:
      return {
        bg: 'bg-orange-950/60',
        border: 'border-orange-500/70',
        text: 'text-orange-300',
        badge: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
      };
    case 2:
      return {
        bg: 'bg-purple-950/60',
        border: 'border-purple-500/70',
        text: 'text-purple-300',
        badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
      };
    default:
      return {
        bg: 'bg-slate-900/80',
        border: 'border-slate-500/60',
        text: 'text-slate-200',
        badge: 'bg-slate-600/30 text-slate-200 border-slate-500/40',
      };
  }
};

const EMPTY_COUNTS: Record<number, number> = {
  32: 0,
  24: 0,
  16: 0,
  8: 0,
  4: 0,
  2: 0,
  1: 0,
};

function loadFleet(): ShipPreset[] {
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
}

export const CalculatorGridPlanner: React.FC<CalculatorGridPlannerProps> = ({ defaultShipId }) => {
  const [fleet] = useState<ShipPreset[]>(() => loadFleet());

  const initialShip = useMemo(() => {
    return (
      (defaultShipId && fleet.find((s) => s.id === defaultShipId)) ||
      fleet.find((s) => s.id === 'ironclad') ||
      fleet[0]
    );
  }, [defaultShipId, fleet]);

  const [selectedShipId, setSelectedShipId] = useState<string>(() => initialShip.id);
  const selectedShip = useMemo(
    () => fleet.find((s) => s.id === selectedShipId) || fleet.find((s) => s.id === 'ironclad') || fleet[0],
    [fleet, selectedShipId]
  );

  const [includeSecureVault, setIncludeSecureVault] = useState<boolean>(true);
  const [includeManualOnly, setIncludeManualOnly] = useState<boolean>(true);
  const [countsBySize, setCountsBySize] = useState<Record<number, number>>(
    () =>
      autoFillShipBaysMaxFit(getShipBays(initialShip), {
        allowSecureVault: true,
        allowManualOnly: true,
      }).countsBySize
  );

  const [activeBayId, setActiveBayId] = useState<string>('all');
  const [customPlacements, setCustomPlacements] = useState<Record<string, string>>({});
  const [draggingCrateId, setDraggingCrateId] = useState<string | null>(null);
  const [dragOverBayId, setDragOverBayId] = useState<string | null>(null);
  const [dropErrorBanner, setDropErrorBanner] = useState<string | null>(null);
  const [inspectedCrate, setInspectedCrate] = useState<PlannedCrateItem | null>(null);

  const [shipFilter, setShipFilter] = useState('');
  const [isShipDropdownOpen, setIsShipDropdownOpen] = useState(false);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement;
      if (
        !target.closest('[data-calc-ship-dropdown="true"]') &&
        !target.closest('[data-calc-ship-trigger="true"]')
      ) {
        setIsShipDropdownOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  useEffect(() => {
    if (!dropErrorBanner) return;
    const t = setTimeout(() => setDropErrorBanner(null), 4000);
    return () => clearTimeout(t);
  }, [dropErrorBanner]);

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

  const shipBays: CargoBayDefinition[] = useMemo(() => getShipBays(selectedShip), [selectedShip]);
  const haulableSCU = useMemo(() => getShipHaulingCapacity(selectedShip, false), [selectedShip]);
  const vaultSCU = useMemo(() => getShipVaultCapacity(selectedShip), [selectedShip]);
  const manualOnlySCU = useMemo(() => getShipManualOnlyCapacity(selectedShip), [selectedShip]);
  const effectiveHaulCap =
    haulableSCU +
    (includeSecureVault ? vaultSCU : 0) +
    (includeManualOnly ? manualOnlySCU : 0);

  const shipMaxSizeCounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const size of SCU_SIZES) {
      map[size] = getShipMaxCountForSize(shipBays, size, includeSecureVault, includeManualOnly);
    }
    return map;
  }, [shipBays, includeSecureVault, includeManualOnly]);

  const { totalPlannedSCU, totalPlannedCrates } = useMemo(() => {
    let scu = 0;
    let crates = 0;
    for (const size of SCU_SIZES) {
      const count = countsBySize[size] || 0;
      scu += count * size;
      crates += count;
    }
    return { totalPlannedSCU: scu, totalPlannedCrates: crates };
  }, [countsBySize]);

  const isOverloaded = totalPlannedSCU > effectiveHaulCap;
  const capacityPercent =
    effectiveHaulCap > 0 ? Math.min(100, Math.round((totalPlannedSCU / effectiveHaulCap) * 100)) : 0;

  // Build deterministic crate list from container size counts & distribute across bays
  const { packedBays, unassignedCrates, unassignedReasons, allCratesList } = useMemo(() => {
    const rawCrates: PlannedCrateItem[] = [];
    for (const size of SCU_SIZES) {
      const count = Math.max(0, Math.floor(countsBySize[size] || 0));
      for (let i = 0; i < count; i++) {
        rawCrates.push({
          id: `calc::${size}::${i}`,
          size,
          label: `${size}-SCU Container #${i + 1}`,
          bayId: '',
          bayName: '',
        });
      }
    }

    const { packedBays: baysMap, unassigned, unassignedReasons: reasons } = autoDistributeCratesToBays(
      shipBays,
      rawCrates,
      customPlacements,
      { allowSecureVault: includeSecureVault, allowManualOnly: includeManualOnly }
    );

    return {
      packedBays: baysMap,
      unassignedCrates: unassigned,
      unassignedReasons: reasons,
      allCratesList: rawCrates,
    };
  }, [countsBySize, shipBays, customPlacements, includeSecureVault, includeManualOnly]);

  const activeDragCrate = useMemo(() => {
    if (!draggingCrateId) return null;
    return allCratesList.find((c) => c.id === draggingCrateId) || null;
  }, [draggingCrateId, allCratesList]);

  const hasCustomPlacements = Object.keys(customPlacements).length > 0;

  const handleSelectShip = useCallback(
    (shipId: string) => {
      const target = fleet.find((s) => s.id === shipId);
      if (!target) return;
      const bays = getShipBays(target);
      const autoResult = autoFillShipBaysMaxFit(bays, {
        allowSecureVault: true,
        allowManualOnly: true,
      });
      setSelectedShipId(target.id);
      setIncludeSecureVault(true);
      setIncludeManualOnly(true);
      setCountsBySize(autoResult.countsBySize);
      setCustomPlacements({});
      setActiveBayId('all');
      setInspectedCrate(null);
      setDropErrorBanner(null);
      setIsShipDropdownOpen(false);
      setShipFilter('');
    },
    [fleet]
  );

  const handleAutoFill = useCallback(() => {
    const autoResult = autoFillShipBaysMaxFit(shipBays, {
      allowSecureVault: includeSecureVault,
      allowManualOnly: includeManualOnly,
    });
    setCountsBySize(autoResult.countsBySize);
    setCustomPlacements({});
    setInspectedCrate(null);
    setDropErrorBanner(null);
  }, [shipBays, includeSecureVault, includeManualOnly]);

  const handleClearAll = useCallback(() => {
    setCountsBySize({ ...EMPTY_COUNTS });
    setCustomPlacements({});
    setInspectedCrate(null);
    setDropErrorBanner(null);
  }, []);

  const handleAdjustCount = useCallback(
    (size: number, nextCount: number) => {
      const maxForSize = shipMaxSizeCounts[size] || 0;
      const prevCount = countsBySize[size] || 0;
      let clamped = Math.max(0, Math.min(15000, Math.floor(Number.isFinite(nextCount) ? nextCount : 0)));

      if (maxForSize === 0 && clamped > prevCount) {
        return;
      }

      if (clamped < prevCount) {
        const prefix = `calc::${size}::`;
        setCustomPlacements((prev) => {
          let changed = false;
          const next: Record<string, string> = {};
          for (const [k, v] of Object.entries(prev)) {
            if (k.startsWith(prefix)) {
              const idx = Number(k.slice(prefix.length));
              if (idx >= clamped) {
                changed = true;
                continue;
              }
            }
            next[k] = v;
          }
          return changed ? next : prev;
        });

        if (inspectedCrate && inspectedCrate.size === size) {
          const idx = Number(inspectedCrate.id.slice(prefix.length));
          if (idx >= clamped) {
            setInspectedCrate(null);
          }
        }
      }

      setCountsBySize((prev) => ({
        ...prev,
        [size]: clamped,
      }));
    },
    [shipMaxSizeCounts, countsBySize, inspectedCrate]
  );

  const handleAddOffGridCrate = useCallback(
    (size: number) => {
      if ((shipMaxSizeCounts[size] || 0) === 0) return;
      const prevCount = countsBySize[size] || 0;
      const newCrateId = `calc::${size}::${prevCount}`;
      setCountsBySize((prev) => ({
        ...prev,
        [size]: (prev[size] || 0) + 1,
      }));
      setCustomPlacements((prev) => ({
        ...prev,
        [newCrateId]: 'unassigned',
      }));
      setDropErrorBanner(null);
    },
    [shipMaxSizeCounts, countsBySize]
  );

  const handleRemoveCrate = useCallback(
    (crate: PlannedCrateItem) => {
      const prefix = `calc::${crate.size}::`;
      const targetIdx = Number(crate.id.slice(prefix.length));
      if (!Number.isFinite(targetIdx)) return;

      setCountsBySize((prev) => ({
        ...prev,
        [crate.size]: Math.max(0, (prev[crate.size] || 0) - 1),
      }));

      setCustomPlacements((prev) => {
        const next: Record<string, string> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (k.startsWith(prefix)) {
            const idx = Number(k.slice(prefix.length));
            if (idx === targetIdx) continue;
            if (idx > targetIdx) {
              next[`${prefix}${idx - 1}`] = v;
              continue;
            }
          }
          next[k] = v;
        }
        return next;
      });

      if (inspectedCrate?.id === crate.id) {
        setInspectedCrate(null);
      }
      setDropErrorBanner(null);
    },
    [inspectedCrate]
  );

  const handleSnapCrateToGrid = useCallback((crateId: string) => {
    setCustomPlacements((prev) => {
      if (!(crateId in prev)) return prev;
      const next = { ...prev };
      delete next[crateId];
      return next;
    });
    setDropErrorBanner(null);
  }, []);

  const handleClearOffGrid = useCallback(() => {
    if (unassignedCrates.length === 0) return;

    const unassignedSet = new Set(unassignedCrates.map((c) => c.id));
    const nextCounts: Record<number, number> = { ...countsBySize };
    const nextPlacements: Record<string, string> = {};

    for (const size of SCU_SIZES) {
      const totalForSize = countsBySize[size] || 0;
      const prefix = `calc::${size}::`;
      let keptIdx = 0;
      for (let i = 0; i < totalForSize; i++) {
        const oldId = `${prefix}${i}`;
        if (unassignedSet.has(oldId)) continue;
        if (customPlacements[oldId]) {
          nextPlacements[`${prefix}${keptIdx}`] = customPlacements[oldId];
        }
        keptIdx++;
      }
      nextCounts[size] = keptIdx;
    }

    setCountsBySize(nextCounts);
    setCustomPlacements(nextPlacements);
    if (inspectedCrate && unassignedSet.has(inspectedCrate.id)) {
      setInspectedCrate(null);
    }
    setDropErrorBanner(null);
  }, [unassignedCrates, countsBySize, customPlacements, inspectedCrate]);

  const checkDropAllowed = useCallback(
    (bay: CargoBayDefinition, crate: PlannedCrateItem): { allowed: boolean; reason?: string } => {
      const existingCrates = (packedBays[bay.id] || []).filter((c) => c.id !== crate.id);
      const currentSizes = existingCrates.map((c) => c.size);
      return canPlaceCrateInBay(bay, currentSizes, crate.size, {
        allowSecureVault: includeSecureVault,
        allowManualOnly: true,
      });
    },
    [packedBays, includeSecureVault]
  );

  const handleMoveCrateToBay = useCallback(
    (crateId: string, targetBayId: string) => {
      const crate = allCratesList.find((c) => c.id === crateId);
      if (!crate) return;

      if (targetBayId === 'unassigned') {
        setCustomPlacements((prev) => ({
          ...prev,
          [crateId]: 'unassigned',
        }));
        setDropErrorBanner(null);
        if (inspectedCrate?.id === crateId) {
          setInspectedCrate({ ...crate, bayId: 'unassigned', bayName: 'Staging / Unassigned' });
        }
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

      setCustomPlacements((prev) => ({
        ...prev,
        [crateId]: targetBay.id,
      }));
      setDropErrorBanner(null);
      if (inspectedCrate?.id === crateId) {
        setInspectedCrate({ ...crate, bayId: targetBay.id, bayName: targetBay.name });
      }
    },
    [allCratesList, shipBays, checkDropAllowed, inspectedCrate]
  );

  const handleResetPlacements = useCallback(() => {
    setCustomPlacements({});
    setDropErrorBanner(null);
  }, []);

  const snappedCount = totalPlannedCrates - unassignedCrates.length;
  const snappedSCU = totalPlannedSCU - unassignedCrates.reduce((s, c) => s + c.size, 0);

  return (
    <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-5 space-y-5">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#182740]">
        <div>
          <h3 className="font-scifi text-base font-bold text-teal-400 tracking-wider flex items-center gap-2">
            <Boxes className="w-4 h-4" />
            <span>SHIP CARGO LOADOUT &amp; BAY GRID SIMULATOR</span>
          </h3>
          <p className="text-xs font-mono text-slate-400 mt-0.5">
            Select any vessel to auto-populate every cargo grid with its maximum sc-cargo.space container sizes, or adjust crate counts manually.
          </p>
        </div>

        <a
          href="https://sc-cargo.space/"
          target="_blank"
          rel="noopener noreferrer"
          className="px-3 py-1.5 rounded-lg bg-[#070d18] border border-teal-500/30 text-teal-300 hover:text-white hover:border-teal-400 text-xs font-mono font-bold flex items-center gap-1.5 transition-colors self-start sm:self-auto"
          title="Reference sc-cargo.space 3D cargo grid specifications"
        >
          <span>sc-cargo.space</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Ship Selector + Specs + Capacity Bar */}
      <div className="bg-[#080e1a] border border-[#182740] rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <div>
            <label className="block text-[11px] font-mono text-teal-400 uppercase tracking-wider mb-1">
              Target Vessel (Auto-Populates Grids)
            </label>
            <div className="relative" data-calc-ship-dropdown="true">
              <div
                data-calc-ship-trigger="true"
                onClick={() => setIsShipDropdownOpen(!isShipDropdownOpen)}
                className="w-full bg-[#070c16] border border-[#1d2d48] hover:border-teal-400 rounded-lg px-3 py-2 text-sm text-white font-mono flex items-center justify-between cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="font-bold text-white truncate">{selectedShip.name}</span>
                  {selectedShip.isConcept && (
                    <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
                      CONCEPT
                    </span>
                  )}
                  <span className="text-teal-400 text-xs font-bold shrink-0">
                    ({haulableSCU} SCU{manualOnlySCU > 0 ? ` + ${manualOnlySCU}M` : ''}{vaultSCU > 0 ? ` + ${vaultSCU}V` : ''})
                  </span>
                </div>
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-1" />
              </div>

              {isShipDropdownOpen && (
                <div
                  data-calc-ship-dropdown="true"
                  className="absolute top-full left-0 right-0 mt-1 max-h-64 overflow-y-auto bg-[#070d18] border border-teal-500/40 rounded-xl shadow-2xl z-50 divide-y divide-[#17253b]"
                >
                  <div className="p-2 sticky top-0 bg-[#070d18] border-b border-[#17253b] z-10">
                    <div className="relative">
                      <input
                        type="text"
                        autoFocus
                        value={shipFilter}
                        onChange={(e) => setShipFilter(e.target.value)}
                        placeholder="Search ship, manufacturer, or 'concept'..."
                        className="w-full bg-[#0a1220] border border-[#1e304f] focus:border-teal-400 rounded-lg pl-7 pr-3 py-1.5 text-xs text-white font-mono focus:outline-none"
                      />
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-2 pointer-events-none" />
                    </div>
                  </div>

                  <div className="divide-y divide-[#132035]">
                    {filteredFleet.map((ship) => {
                      const sHaul = getShipHaulingCapacity(ship, false);
                      const sVault = getShipVaultCapacity(ship);
                      return (
                        <button
                          key={ship.id}
                          type="button"
                          onClick={() => handleSelectShip(ship.id)}
                          className={`w-full text-left px-3 py-2 text-xs font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            ship.id === selectedShip.id
                              ? 'bg-teal-500/20 text-teal-300 font-bold'
                              : 'text-slate-200 hover:bg-[#122036] hover:text-teal-300'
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
                              <span className="text-amber-300 text-[10px] bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/30">
                                +{sVault}V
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

          <div className="md:text-right">
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
              Max Container / 32-SCU Cap
            </div>
            <div className="text-base font-bold font-mono text-teal-300">
              {selectedShip.maxContainerFit} SCU Max Size
              {shipMaxSizeCounts[32] > 0 && (
                <span className="text-xs text-slate-300 ml-1.5">
                  ({shipMaxSizeCounts[32]}× 32-SCU)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Capacity Bar */}
        <div className="space-y-1.5 pt-2 border-t border-[#182740]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="text-slate-300">
              Planned Load: <strong className="text-white font-bold">{totalPlannedSCU}</strong> /{' '}
              {effectiveHaulCap} SCU{' '}
              <span className="text-teal-400">
                ({snappedCount} snapped · {snappedSCU} SCU on grid)
              </span>
              {(vaultSCU > 0 || manualOnlySCU > 0) && (
                <span className="text-[11px] text-amber-300/90 ml-2">
                  ({selectedShip.cargoSCU} total
                  {vaultSCU > 0 ? ` · ${vaultSCU} SCU Secured Bay ${includeSecureVault ? 'Included' : 'Excluded'}` : ''}
                  {manualOnlySCU > 0 ? ` · ${manualOnlySCU} SCU Dual Cargo Elevators ${includeManualOnly ? 'Included (Buggy Grid)' : 'Excluded'}` : ''})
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

          <div className="w-full h-2.5 rounded-full bg-[#070d17] border border-[#1c2e48] overflow-hidden p-0.5">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isOverloaded
                  ? 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.5)]'
                  : 'bg-gradient-to-r from-teal-500 to-[#38d9b9] shadow-[0_0_12px_rgba(56,217,185,0.4)]'
              }`}
              style={{ width: `${capacityPercent}%` }}
            />
          </div>

          {manualOnlySCU > 0 && includeManualOnly && (
            <div className="flex items-center gap-2 text-xs text-amber-300 font-mono bg-amber-950/35 border border-amber-500/45 rounded-lg px-3 py-2 mt-1">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Warning: Dual Cargo Elevators ({manualOnlySCU} SCU) are included in this calculator, but this elevator grid is buggy in-game and cargo placed there may disappear.
              </span>
            </div>
          )}

          {isOverloaded && (
            <div className="flex items-center gap-1.5 text-xs text-red-400 font-mono pt-1">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Warning: Planned cargo ({totalPlannedSCU} SCU) exceeds {selectedShip.name} active grid limit ({effectiveHaulCap} SCU). Overflow crates will appear in Off-Grid Staging.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Containers By Size Builder */}
      <div className="bg-[#080e1a] border border-[#182740] rounded-xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#182740]">
          <div>
            <div className="text-xs font-mono font-bold text-teal-400 uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-teal-400" />
              <span>CONTAINERS BY SCU SIZE ({totalPlannedCrates} CRATES · {totalPlannedSCU} SCU)</span>
            </div>
            <div className="text-[11px] font-mono text-slate-400 mt-0.5">
              Adjust container counts by size or auto-fill every bay with the largest physical containers that fit
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {vaultSCU > 0 && (
              <button
                type="button"
                onClick={() => setIncludeSecureVault((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
                  includeSecureVault
                    ? 'bg-teal-500/15 text-teal-300 border-teal-500/45'
                    : 'bg-[#070d17] text-slate-400 hover:text-amber-300 border-[#1a2c47]'
                }`}
                title="Include or exclude Secured Cargo Bay in calculator totals and Auto-Fill."
              >
                {includeSecureVault ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{includeSecureVault ? `Secured Bay Included (+${vaultSCU} SCU)` : `Secured Bay Excluded (${vaultSCU} SCU)`}</span>
              </button>
            )}

            {manualOnlySCU > 0 && (
              <button
                type="button"
                onClick={() => setIncludeManualOnly((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
                  includeManualOnly
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : 'bg-[#070d17] text-slate-400 hover:text-amber-300 border-[#1a2c47]'
                }`}
                title="Include or exclude Dual Cargo Elevators (buggy grid in-game; cargo may disappear) in calculator totals and Auto-Fill."
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>{includeManualOnly ? `Elevators Included (+${manualOnlySCU} SCU)` : `Elevators Excluded (${manualOnlySCU} SCU)`}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleAutoFill}
              className="px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border border-teal-500/45 flex items-center gap-1.5 transition-all cursor-pointer"
              title="Auto-populate grids using the largest SCU containers each bay accommodates"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto-Fill Max Fit</span>
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              className="px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold bg-[#070d17] hover:bg-red-950/50 text-slate-300 hover:text-red-300 border border-[#1a2c47] hover:border-red-500/40 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear All</span>
            </button>
          </div>
        </div>

        {/* 7 Interactive SCU Crate Size Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {SCU_SIZES.map((boxSize) => {
            const count = countsBySize[boxSize] || 0;
            const totalVol = count * boxSize;
            const maxOnShip = shipMaxSizeCounts[boxSize] || 0;
            const isUnsupported = maxOnShip === 0;
            const overGridLimit = !isUnsupported && count > maxOnShip;

            return (
              <div
                key={boxSize}
                title={
                  isUnsupported
                    ? `${selectedShip.name} cargo grids cannot accommodate ${boxSize} SCU containers`
                    : undefined
                }
                className={`rounded-lg p-2.5 border font-mono transition-all flex flex-col justify-between gap-2 ${
                  isUnsupported
                    ? 'bg-[#05080f] border-[#111927] text-slate-600 opacity-50'
                    : overGridLimit
                    ? 'bg-red-950/40 border-red-500/60 text-red-200'
                    : count > 0
                    ? 'bg-[#0d1728] border-teal-500/45 text-teal-200'
                    : 'bg-[#070c16] border-[#142338] text-slate-400'
                }`}
              >
                <div className="text-[10px] uppercase font-bold tracking-wider text-center">
                  {boxSize} SCU CRATE
                </div>

                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => handleAdjustCount(boxSize, count - 1)}
                    disabled={count <= 0}
                    className="w-6 h-7 rounded bg-[#070c16] hover:bg-[#142338] border border-[#1d2d48] text-slate-300 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer transition-colors"
                    aria-label={`Decrease ${boxSize} SCU count`}
                  >
                    <Minus className="w-3 h-3" />
                  </button>

                  <input
                    type="number"
                    min={0}
                    max={15000}
                    disabled={isUnsupported}
                    value={count}
                    onChange={(e) => handleAdjustCount(boxSize, Number(e.target.value))}
                    className="w-full min-w-0 bg-[#050911] border border-[#1b2b45] focus:border-teal-400 rounded px-1 py-1 text-center text-sm font-bold text-white tabular-nums focus:outline-none disabled:opacity-45 disabled:cursor-not-allowed"
                    aria-label={`${boxSize} SCU container count`}
                  />

                  <button
                    type="button"
                    onClick={() => handleAdjustCount(boxSize, count + 1)}
                    disabled={isUnsupported}
                    className="w-6 h-7 rounded bg-[#070c16] hover:bg-[#142338] border border-[#1d2d48] text-slate-300 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer transition-colors"
                    aria-label={`Increase ${boxSize} SCU count`}
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                <div
                  className={`text-[10px] text-center ${
                    isUnsupported
                      ? 'text-slate-600'
                      : overGridLimit
                      ? 'text-red-400 font-bold'
                      : 'text-teal-400/80'
                  }`}
                >
                  {isUnsupported ? 'Grid Unsupported' : `${totalVol} SCU · Max ${maxOnShip}`}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cargo Bay Grid Simulator Canvas */}
      <div className="bg-[#080e1a] border border-[#182740] rounded-xl p-4 sm:p-5 space-y-4">
        {/* Bay Navigation Switcher Tabs + Reset Layout Button */}
        <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-[#182740]">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveBayId('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeBayId === 'all'
                  ? 'bg-teal-500/20 text-teal-300 border border-teal-500/50 shadow-[0_0_10px_rgba(56,217,185,0.25)]'
                  : 'bg-[#070d17] text-slate-400 hover:text-white border border-[#172740]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-teal-400" />
              <span>ALL DECKS OVERVIEW</span>
            </button>

            {shipBays.map((bay) => {
              const bayCrates = packedBays[bay.id] || [];
              const bayUsedSCU = bayCrates.reduce((s, c) => s + c.size, 0);
              const isSelected = activeBayId === bay.id;
              const isVaultLocked = bay.isSecureVault && !includeSecureVault;
              const isManualBay = Boolean(bay.isManualOnly);

              return (
                <button
                  key={bay.id}
                  type="button"
                  onClick={() => setActiveBayId(bay.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-teal-500/20 text-teal-300 border border-teal-500/50 shadow-[0_0_10px_rgba(56,217,185,0.25)]'
                      : isVaultLocked || isManualBay
                      ? 'bg-[#120e07] text-amber-400/85 border border-amber-600/35 hover:border-amber-500/60'
                      : 'bg-[#070d17] text-slate-400 hover:text-white border border-[#172740]'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: bay.color || '#38d9b9' }} />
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
                className="px-2.5 py-1 rounded-lg bg-[#0d1728] hover:bg-[#14233c] border border-teal-500/40 text-teal-300 hover:text-white flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Clear manual drag positions and auto-pack optimally"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Auto-Distribute Grids</span>
              </button>
            )}
            <span className="text-slate-400 hidden sm:flex items-center gap-1.5">
              <GripVertical className="w-3.5 h-3.5 text-teal-400" />
              <span>Drag crates between compatible grids</span>
            </span>
          </div>
        </div>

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

        {/* Unassigned / Off-Grid Staging Tray (Always available for Add / Remove / Drag-and-Drop) */}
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
          className={`rounded-xl p-4 border-2 border-dashed transition-all space-y-3 ${
            dragOverBayId === 'unassigned'
              ? 'bg-amber-950/30 border-amber-400'
              : unassignedCrates.length > 0
              ? 'bg-red-950/20 border-red-500/50'
              : 'bg-[#070c16] border-[#1d2e4a]'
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

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] text-slate-400 uppercase mr-1">Add Off-Grid:</span>
              {SCU_SIZES.map((size) => {
                const isUnsupported = (shipMaxSizeCounts[size] || 0) === 0;
                return (
                  <button
                    key={size}
                    type="button"
                    disabled={isUnsupported}
                    onClick={() => handleAddOffGridCrate(size)}
                    title={
                      isUnsupported
                        ? `Disabled: ${selectedShip.name} cargo grids cannot accommodate ${size} SCU`
                        : `Add ${size} SCU crate directly to Off-Grid Staging`
                    }
                    className="px-2 py-1 rounded bg-[#0c1424] hover:bg-amber-500/20 border border-[#1d2e4a] hover:border-amber-400/60 text-[10px] font-bold text-slate-200 hover:text-amber-200 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    +{size}
                  </button>
                );
              })}

              {unassignedCrates.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearOffGrid}
                  className="ml-1 px-2.5 py-1 rounded bg-red-950/50 hover:bg-red-900/70 border border-red-500/50 text-[10px] font-bold text-red-200 flex items-center gap-1 cursor-pointer transition-colors"
                  title="Remove all off-grid crates from loadout"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear Off-Grid</span>
                </button>
              )}
            </div>
          </div>

          {unassignedCrates.length === 0 ? (
            <div className="text-[11px] font-mono text-slate-500">
              Drop any crate here to unstage, use &quot;Add Off-Grid&quot; above, or overflow crates will appear here automatically when grids are full.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {unassignedCrates.slice(0, MAX_RENDERED_CRATES_PER_BAY).map((crate) => {
                const colTheme = getSizeTheme(crate.size);
                const reason = unassignedReasons[crate.id];
                const isInspected = inspectedCrate?.id === crate.id;
                const isManuallyUnstaged = customPlacements[crate.id] === 'unassigned';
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
                    className={`px-2.5 py-2 rounded-lg border font-mono cursor-grab active:cursor-grabbing flex flex-col gap-1 min-w-[132px] ${
                      isInspected
                        ? 'bg-red-950/70 border-white shadow-[0_0_10px_rgba(255,255,255,0.3)]'
                        : 'bg-[#0a101d] border-red-500/50 hover:border-red-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[10px] font-bold px-1.5 rounded border ${colTheme.badge}`}>
                        {crate.size} SCU
                      </span>
                      <div className="flex items-center gap-1">
                        {isManuallyUnstaged && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSnapCrateToGrid(crate.id);
                            }}
                            title="Return crate to automatic grid packing"
                            className="p-0.5 rounded text-teal-400 hover:text-white hover:bg-teal-500/20 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveCrate(crate);
                          }}
                          title="Remove crate from off-grid and loadout"
                          className="p-0.5 rounded text-red-400 hover:text-white hover:bg-red-500/30 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div className={`text-[11px] font-bold truncate ${colTheme.text}`}>
                      {crate.label}
                    </div>
                    <div className="text-[9px] text-red-300/90 leading-tight max-w-[160px]">
                      {reason}
                    </div>
                  </div>
                );
              })}
              {unassignedCrates.length > MAX_RENDERED_CRATES_PER_BAY && (
                <div className="px-3 py-2 rounded-lg border border-red-500/40 bg-red-950/30 font-mono text-xs text-red-200 flex items-center">
                  +{unassignedCrates.length - MAX_RENDERED_CRATES_PER_BAY} more off-grid crates
                </div>
              )}
            </div>
          )}
        </div>

        {/* Inspected Crate Telemetry Ribbon + Click-to-Move Bar */}
        {inspectedCrate && (
          <div className="bg-[#07101d] border border-teal-500/50 rounded-xl p-3 text-xs font-mono space-y-2.5 animate-fadeIn shadow-xl">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded bg-teal-500/10 border border-teal-500/40 text-teal-300 font-bold text-sm">
                  {inspectedCrate.size} SCU
                </div>
                <div>
                  <div className="font-bold text-white text-sm flex items-center gap-2">
                    <span>{inspectedCrate.label}</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30">
                      {inspectedCrate.bayId === 'unassigned' ? 'OFF-GRID' : 'MAG-LOCKED'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Assigned Deck: <span className="text-teal-300">{inspectedCrate.bayName}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setInspectedCrate(null)}
                className="text-slate-500 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-[#162742]">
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
                        ? 'bg-[#0b1628] hover:bg-teal-500/20 text-slate-200 hover:text-teal-200 border-[#1e3456] hover:border-teal-400 cursor-pointer'
                        : 'bg-[#070b14] text-slate-600 border-[#131d2f] cursor-not-allowed line-through'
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
                  className="px-2 py-1 rounded text-[10px] font-bold border bg-[#130e08] hover:bg-amber-950/60 text-amber-300 border-amber-600/40 cursor-pointer"
                >
                  Unstage Off-Grid
                </button>
              )}
              <button
                type="button"
                onClick={() => handleRemoveCrate(inspectedCrate)}
                className="px-2 py-1 rounded text-[10px] font-bold border bg-red-950/40 hover:bg-red-900/60 text-red-300 border-red-500/40 cursor-pointer"
              >
                Remove Crate
              </button>
            </div>
          </div>
        )}

        {/* Cargo Bays Grid Cards */}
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
              const isVaultLocked = bay.isSecureVault && !includeSecureVault;

              const dragCheck =
                activeDragCrate && activeDragCrate.bayId !== bay.id
                  ? checkDropAllowed(bay, activeDragCrate)
                  : null;
              const isDropHover = dragOverBayId === bay.id;

              const visibleCrates = crates.slice(0, MAX_RENDERED_CRATES_PER_BAY);
              const hiddenCount = crates.length - visibleCrates.length;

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
                          ? 'bg-[#091c22] border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.25)]'
                          : 'bg-[#07131a] border-emerald-500/50'
                        : isDropHover
                        ? 'bg-red-950/30 border-red-500 shadow-[0_0_16px_rgba(239,68,68,0.25)]'
                        : 'bg-[#0a0b12] border-red-500/35 opacity-80'
                      : isVaultLocked
                      ? 'bg-[#0b0a08] border-amber-600/40'
                      : bay.isManualOnly
                      ? 'bg-[#0c0a07] border-amber-500/45'
                      : 'bg-[#070d18] border-[#1b2b45]'
                  }`}
                >
                  {/* Bay Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#142338]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: bay.color || '#38d9b9' }}
                      />
                      <h4 className="font-scifi text-sm font-bold text-white tracking-wider uppercase">
                        {bay.name}
                      </h4>
                      <span className="text-[10px] font-mono text-slate-400 px-1.5 py-0.5 bg-[#0e1726] rounded border border-[#1c2d46]">
                        {bay.rows}×{bay.cols}×{bay.height} SCU · Max {bayMaxSingleBox}-SCU
                      </span>
                      {bayMax32 > 0 && !bay.isSecureVault && !bay.isManualOnly && (
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                            bayUsed32 >= bayMax32
                              ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                              : 'bg-[#0c1a24] text-teal-300 border-teal-500/30'
                          }`}
                        >
                          32-SCU: {bayUsed32}/{bayMax32}
                        </span>
                      )}
                      {bay.isManualOnly && (
                        <span
                          title={bay.exclusionNote || 'Buggy elevator grid in-game — cargo placed here may disappear.'}
                          className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/45 flex items-center gap-1"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          <span>BUGGY GRID · CARGO MAY DISAPPEAR</span>
                        </span>
                      )}
                      {bay.isSecureVault && (
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border flex items-center gap-1 ${
                            isVaultLocked
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                              : 'bg-teal-500/15 text-teal-300 border-teal-500/40'
                          }`}
                        >
                          {isVaultLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                          <span>{isVaultLocked ? 'SECURED BAY · EXCLUDED' : 'SECURED BAY · INCLUDED'}</span>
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

                  {/* Persistent Buggy Elevator Grid Warning Strip */}
                  {bay.isManualOnly && (
                    <div className="px-2.5 py-1.5 rounded-lg text-[11px] font-mono bg-amber-950/45 text-amber-200 border border-amber-500/45 flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>
                        Buggy elevator grid in-game: cargo placed on {bay.name} may disappear.{' '}
                        {!includeManualOnly && 'Currently excluded from Auto-Fill (still available for manual drag-and-drop).'}
                      </span>
                    </div>
                  )}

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
                  <div className="relative rounded-lg bg-[#040810] border border-[#15233a] p-3 overflow-x-auto min-h-[150px]">
                    <div className="absolute inset-0 bg-[radial-gradient(#182844_1px,transparent_1px)] [background-size:16px_16px] opacity-40 pointer-events-none" />

                    {crates.length === 0 ? (
                      <div className="py-10 text-center text-xs font-mono text-slate-500 space-y-1 relative z-10">
                        {isVaultLocked ? (
                          <>
                            <Shield className="w-7 h-7 text-amber-500/60 mx-auto mb-1 stroke-1.5" />
                            <p className="text-amber-300/90 font-bold">
                              SECURED BAY · EXCLUDED ({bay.capacitySCU} SCU)
                            </p>
                            <p className="text-[10px] text-slate-500">
                              Enable &quot;Secured Bay&quot; above to include in calculator totals and Auto-Fill (≤{bayMaxSingleBox} SCU).
                            </p>
                          </>
                        ) : bay.isManualOnly ? (
                          <>
                            <AlertTriangle className="w-7 h-7 text-amber-500/75 mx-auto mb-1 stroke-1.5" />
                            <p className="text-amber-300 font-bold">
                              DUAL CARGO ELEVATORS · BUGGY GRID ({bay.capacitySCU} SCU)
                            </p>
                            <p className="text-[10px] text-slate-400 max-w-md mx-auto">
                              In-game elevator grid is buggy and cargo may disappear. Enable &quot;Elevators&quot; above for Auto-Fill or drag crates (≤{bayMaxSingleBox} SCU) here manually.
                            </p>
                          </>
                        ) : (
                          <>
                            <Box className="w-8 h-8 text-slate-600 mx-auto mb-1 stroke-1" />
                            <p className="text-slate-400 font-bold">CARGO BAY CLEAR · NO CONTAINERS LOADED</p>
                            <p className="text-[10px] text-slate-600">
                              Add containers by size above, click Auto-Fill Max Fit, or drag crates into this bay
                            </p>
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2.5 relative z-10">
                        {visibleCrates.map((crate) => {
                          const colTheme = getSizeTheme(crate.size);
                          const isInspected = inspectedCrate?.id === crate.id;
                          const isBeingDragged = draggingCrateId === crate.id;

                          const widthClass =
                            crate.size >= 32
                              ? 'w-32 min-h-[78px]'
                              : crate.size >= 16
                              ? 'w-28 min-h-[70px]'
                              : crate.size >= 8
                              ? 'w-20 min-h-[62px]'
                              : crate.size >= 4
                              ? 'w-16 min-h-[54px]'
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
                                  ? 'border-white shadow-[0_0_12px_rgba(255,255,255,0.4)] scale-[1.02]'
                                  : colTheme.border
                              } rounded-lg p-2 flex flex-col justify-between transition-all cursor-grab active:cursor-grabbing relative group select-none`}
                            >
                              <div className="flex items-center justify-between">
                                <span className={`text-[10px] font-mono font-bold px-1 rounded border ${colTheme.badge}`}>
                                  {crate.size}
                                </span>
                                <GripVertical className="w-3 h-3 text-slate-500 group-hover:text-slate-200 transition-colors" />
                              </div>

                              <div className="my-1">
                                <div className={`text-[11px] font-mono font-bold truncate ${colTheme.text}`}>
                                  {crate.size} SCU
                                </div>
                                <div className="text-[9px] font-mono text-slate-400 truncate">
                                  {bay.name}
                                </div>
                              </div>

                              <div className="text-[8px] font-mono uppercase tracking-wider text-slate-500 flex items-center justify-between pt-1 border-t border-white/10">
                                <span>{customPlacements[crate.id] ? 'MANUAL' : 'AUTO-FIT'}</span>
                                <span className="text-slate-400 font-bold">{crate.size} SCU</span>
                              </div>
                            </div>
                          );
                        })}
                        {hiddenCount > 0 && (
                          <div className="px-3 py-2 rounded-lg border border-teal-500/40 bg-[#0b1829] font-mono text-xs text-teal-300 flex items-center">
                            +{hiddenCount} more crates stacked in {bay.name}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
};
