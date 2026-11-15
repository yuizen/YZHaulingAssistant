import React, { useState, useEffect, useMemo } from 'react';
import { HaulingContract, ShipPreset, CargoBayDefinition } from '../types';
import { SHIPS_PRESETS } from '../data/shipsData';
import { formatAuec, calculateContainerBreakdown } from '../utils/cargoMath';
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
  Eye,
  SlidersHorizontal,
  Maximize2,
  Trash2,
  ExternalLink,
} from 'lucide-react';

interface ShipViewProps {
  contracts: HaulingContract[];
  onRemoveFromShip: (contractId: string) => void;
  onGoToNavMap: () => void;
  selectedShipId?: string;
  onSelectShipId?: (id: string) => void;
}

const CUSTOM_SHIPS_KEY = 'yx_custom_ships_v1';

// Standard Star Citizen SCU Box Dimensions and Footprints
// 1 SCU = 1.25m x 1.25m x 1.25m
// 32 SCU = 4L x 2W x 4H (approx 8 units footprint)
// 16 SCU = 2L x 2W x 4H
// 8 SCU = 2L x 2W x 2H
// 4 SCU = 2L x 2W x 1H
// 2 SCU = 2L x 1W x 1H
// 1 SCU = 1L x 1W x 1H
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
      accent: '#d97706',
    };
  }
  if (norm.includes('beryl') || norm.includes('agricium') || norm.includes('quartz')) {
    return {
      bg: 'bg-emerald-950/60',
      border: 'border-emerald-500/70',
      text: 'text-emerald-300',
      badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      accent: '#10b981',
    };
  }
  if (norm.includes('laranite') || norm.includes('titanium') || norm.includes('diamond')) {
    return {
      bg: 'bg-cyan-950/60',
      border: 'border-cyan-500/70',
      text: 'text-cyan-300',
      badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
      accent: '#06b6d4',
    };
  }
  if (norm.includes('med') || norm.includes('pharma') || norm.includes('vaccine')) {
    return {
      bg: 'bg-rose-950/60',
      border: 'border-rose-500/70',
      text: 'text-rose-300',
      badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      accent: '#f43f5e',
    };
  }
  if (norm.includes('quant') || norm.includes('helium') || norm.includes('hydrogen')) {
    return {
      bg: 'bg-purple-950/60',
      border: 'border-purple-500/70',
      text: 'text-purple-300',
      badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
      accent: '#a855f7',
    };
  }
  return {
    bg: 'bg-teal-950/60',
    border: 'border-teal-500/70',
    text: 'text-teal-300',
    badge: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    accent: '#14b8a6',
  };
};

export const ShipView: React.FC<ShipViewProps> = ({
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
  const selectedShip = fleet.find((s) => s.id === selectedShipId) || fleet[0];

  // Selected Active Bay for deep simulation view ('all' or bay.id)
  const [activeBayId, setActiveBayId] = useState<string>('all');

  // Simulation Filter: 'collected' (only loaded into hold) vs 'all' (projected full manifest)
  const [simFilter, setSimFilter] = useState<'collected' | 'projected'>('collected');

  // Hovered / Inspected crate telemetry HUD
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

  const shipContracts = contracts.filter((c) => c.inTruck && c.status !== 'completed');

  // Compute total SCU, collected in hold, and pending to collect
  let totalShipSCU = 0;
  let scuCollected = 0;
  let scuPending = 0;

  for (const c of shipContracts) {
    const cTotal = c.payloads.reduce((sum, p) => sum + p.qtySCU, 0);
    totalShipSCU += cTotal;

    let cPickDone = 0;
    let cDestDone = 0;
    for (const p of c.payloads) {
      if (p.pickups && p.pickups.length > 0) {
        for (const pick of p.pickups) {
          if (pick.completed) cPickDone += pick.scu;
        }
      } else {
        const inBoxes = c.containers.filter((b) => b.collected).reduce((s, b) => s + b.size, 0);
        cPickDone += inBoxes;
      }

      if (p.destinations && p.destinations.length > 0) {
        for (const dest of p.destinations) {
          if (dest.completed) cDestDone += dest.scu;
        }
      }
    }

    const cPendingPick = Math.max(0, cTotal - cPickDone);
    const cInHold = Math.max(0, cPickDone - cDestDone);

    scuPending += cPendingPick;
    scuCollected += cInHold;
  }

  const totalPayout = shipContracts.reduce((sum, c) => sum + c.payout, 0);
  const isOverloaded = totalShipSCU > selectedShip.cargoSCU;
  const capacityPercent = selectedShip.cargoSCU > 0
    ? Math.min(100, Math.round((totalShipSCU / selectedShip.cargoSCU) * 100))
    : 0;

  // Resolve ship bays or synthesize standard default bays if undefined
  const shipBays: CargoBayDefinition[] = useMemo(() => {
    if (selectedShip.bays && selectedShip.bays.length > 0) {
      return selectedShip.bays;
    }
    // Default fallback bay layout based on total cargoSCU
    return [
      {
        id: `${selectedShip.id}-main-bay`,
        name: 'Main Cargo Hold',
        capacitySCU: selectedShip.cargoSCU,
        rows: Math.max(8, Math.round(selectedShip.cargoSCU / 40)),
        cols: 6,
        height: 4,
        color: '#38d9b9',
        deckLabel: `MAIN DECK · ${selectedShip.cargoSCU} SCU`,
      },
    ];
  }, [selectedShip]);

  // Pack cargo boxes into the ship bays (sc-cargo.space simulator model)
  const { packedBays, allCratesList, crateBreakdown } = useMemo(() => {
    const rawCrates: CargoCrateItem[] = [];

    for (const c of shipContracts) {
      for (const p of c.payloads) {
        // Collect origin and destination strings
        const originStr = p.pickups?.map((x) => x.location).join(', ') || p.origin || 'Origin';
        const destStr = p.destinations?.map((x) => x.location).join(', ') || p.destination || 'Destination';

        // Check if container boxes exist for this contract
        const boxes = c.containers && c.containers.length > 0
          ? c.containers
          : calculateContainerBreakdown(p.qtySCU, c.maxBox || selectedShip.maxContainerFit || 32);

        boxes.forEach((box, idx) => {
          rawCrates.push({
            id: box.id || `${c.id}-box-${idx}`,
            contractId: c.id,
            contractName: c.name,
            commodity: p.commodity || 'General Cargo',
            size: box.size,
            collected: !!box.collected,
            origin: originStr,
            destination: destStr,
            bayId: '',
            bayName: '',
          });
        });
      }
    }

    // Filter crates based on simFilter
    const candidateCrates = simFilter === 'collected'
      ? rawCrates.filter((crate) => crate.collected)
      : rawCrates;

    // Distribute candidate crates into ship bays sequentially
    const bayMap: Record<string, CargoCrateItem[]> = {};
    shipBays.forEach((b) => {
      bayMap[b.id] = [];
    });

    let currentBayIdx = 0;
    let currentBayUsage = 0;

    for (const crate of candidateCrates) {
      while (
        currentBayIdx < shipBays.length - 1 &&
        currentBayUsage + crate.size > shipBays[currentBayIdx].capacitySCU
      ) {
        currentBayIdx++;
        currentBayUsage = 0;
      }

      const assignedBay = shipBays[currentBayIdx] || shipBays[0];
      crate.bayId = assignedBay.id;
      crate.bayName = assignedBay.name;
      bayMap[assignedBay.id].push(crate);
      currentBayUsage += crate.size;
    }

    // Count crate size breakdown (32, 16, 8, 4, 2, 1)
    const breakdown: Record<number, number> = { 32: 0, 16: 0, 8: 0, 4: 0, 2: 0, 1: 0 };
    candidateCrates.forEach((c) => {
      if (breakdown[c.size] !== undefined) {
        breakdown[c.size]++;
      } else {
        breakdown[c.size] = (breakdown[c.size] || 0) + 1;
      }
    });

    return {
      packedBays: bayMap,
      allCratesList: candidateCrates,
      crateBreakdown: breakdown,
    };
  }, [shipContracts, selectedShip, shipBays, simFilter]);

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
      bays: [
        {
          id: `custom-bay-${Date.now()}`,
          name: 'Main Cargo Deck',
          capacitySCU: Number(customSCU),
          rows: 15,
          cols: 6,
          height: 6,
          color: '#38d9b9',
          deckLabel: `CUSTOM DECK · ${customSCU} SCU`,
        },
      ],
    };

    const updated = [...fleet, newShip];
    setFleet(updated);
    setSelectedShipId(newShip.id);

    try {
      const userCustomOnly = updated.filter(
        (s) => !SHIPS_PRESETS.some((orig) => orig.id === s.id)
      );
      localStorage.setItem(CUSTOM_SHIPS_KEY, JSON.stringify(userCustomOnly));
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
          <p className="text-xs tracking-widest text-slate-400 font-mono mt-0.5">
            STAR CITIZEN MAG-LOCK DECK & CONTAINER STACKING SIMULATION
          </p>
        </div>

        {/* Action button to plot nav map */}
        <button
          onClick={onGoToNavMap}
          className="px-3.5 py-1.5 rounded-xl bg-[#112429] hover:bg-[#16353d] border border-teal-500/40 hover:border-teal-400 text-teal-300 font-mono text-xs font-bold transition-all cursor-pointer flex items-center gap-2 self-start sm:self-auto shadow-[0_0_12px_rgba(56,217,185,0.15)]"
        >
          <span>PLOT SHIP MANIFEST ON MAP</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Top 4 KPI Telemetry Strip: Collected, Pending, Total Capacity, Payout */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* SCU Collected */}
        <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-3.5 relative overflow-hidden">
          <div className="text-[10px] uppercase font-mono tracking-wider text-teal-400 font-bold flex items-center justify-between">
            <span>SCU IN HOLD (LOADED)</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#38d9b9] tabular-nums mt-1">
            {scuCollected}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {allCratesList.length} crates mag-locked
          </div>
        </div>

        {/* SCU Pending */}
        <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-3.5 relative overflow-hidden">
          <div className="text-[10px] uppercase font-mono tracking-wider text-amber-400 font-bold flex items-center justify-between">
            <span>SCU PENDING PICKUP</span>
            <Box className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#f6b245] tabular-nums mt-1">
            {scuPending}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">SCU awaiting collection</div>
        </div>

        {/* Total Ship Capacity */}
        <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-3.5 relative overflow-hidden">
          <div className="text-[10px] uppercase font-mono tracking-wider text-slate-400">
            SHIP CAPACITY FIT
          </div>
          <div className="text-2xl font-bold font-mono text-white tabular-nums mt-1">
            {totalShipSCU} / {selectedShip.cargoSCU}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {selectedShip.cargoSCU - totalShipSCU >= 0
              ? `${selectedShip.cargoSCU - totalShipSCU} SCU free`
              : `${Math.abs(selectedShip.cargoSCU - totalShipSCU)} SCU OVER CAPACITY`}
          </div>
        </div>

        {/* Ship Payout */}
        <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-3.5 relative overflow-hidden">
          <div className="text-[10px] uppercase font-mono tracking-wider text-slate-400">
            TOTAL MANIFEST PAYOUT
          </div>
          <div className="text-2xl font-bold font-mono text-[#f6b245] tabular-nums mt-1">
            {formatAuec(totalPayout)}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            Across {shipContracts.length} active contract{shipContracts.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Ship Selector & Fleet Configuration */}
      <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-mono text-teal-400 uppercase tracking-wider">
                Active Vessel Fleet
              </label>
              <button
                type="button"
                onClick={() => setIsAddShipModalOpen(true)}
                className="text-[10px] font-mono text-teal-300 hover:text-white flex items-center gap-1 bg-[#132238] px-2 py-0.5 rounded border border-teal-500/30 transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Ship</span>
              </button>
            </div>

            {/* Filterable Ship Selector */}
            <div className="relative" data-ship-dropdown="true">
              <div
                data-ship-trigger="true"
                onClick={() => setIsShipDropdownOpen(!isShipDropdownOpen)}
                className="w-full bg-[#070c16] border border-[#1d2d48] hover:border-teal-400 rounded-lg px-3 py-2 text-sm text-white font-mono flex items-center justify-between cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="font-bold text-white truncate">{selectedShip.name}</span>
                  <span className="text-teal-400 text-xs font-bold shrink-0">
                    ({selectedShip.cargoSCU} SCU)
                  </span>
                </div>
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-1" />
              </div>

              {isShipDropdownOpen && (
                <div
                  data-ship-dropdown="true"
                  className="absolute top-full left-0 right-0 mt-1 max-h-64 overflow-y-auto bg-[#070d18] border border-teal-500/40 rounded-xl shadow-2xl z-50 divide-y divide-[#17253b]"
                >
                  <div className="p-2 sticky top-0 bg-[#070d18] border-b border-[#17253b] z-10">
                    <div className="relative">
                      <input
                        type="text"
                        autoFocus
                        value={shipFilter}
                        onChange={(e) => setShipFilter(e.target.value)}
                        placeholder="Search ship (e.g. Ironclad, C2, Caterpillar)..."
                        className="w-full bg-[#0a1220] border border-[#1e304f] focus:border-teal-400 rounded-lg pl-7 pr-3 py-1.5 text-xs text-white font-mono focus:outline-none"
                      />
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-2 pointer-events-none" />
                    </div>
                  </div>

                  <div className="divide-y divide-[#132035]">
                    {fleet
                      .filter(
                        (ship) =>
                          ship.name.toLowerCase().includes(shipFilter.toLowerCase()) ||
                          ship.manufacturer.toLowerCase().includes(shipFilter.toLowerCase()) ||
                          ship.cargoSCU.toString().includes(shipFilter)
                      )
                      .map((ship) => (
                        <button
                          key={ship.id}
                          type="button"
                          onClick={() => {
                            setSelectedShipId(ship.id);
                            setActiveBayId('all');
                            setIsShipDropdownOpen(false);
                            setShipFilter('');
                          }}
                          className={`w-full text-left px-3 py-2 text-xs font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            ship.id === selectedShip.id
                              ? 'bg-teal-500/20 text-teal-300 font-bold'
                              : 'text-slate-200 hover:bg-[#122036] hover:text-teal-300'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-bold truncate text-white">{ship.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">{ship.manufacturer}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-teal-400 font-bold bg-teal-500/10 px-1.5 py-0.5 rounded border border-teal-500/30">
                              {ship.cargoSCU} SCU
                            </span>
                          </div>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
              Manufacturer & Bay Specs
            </div>
            <div className="text-xs font-mono text-slate-200">
              <span className="text-teal-300 font-bold">{selectedShip.manufacturer}</span>
              <div className="text-[11px] text-slate-400 truncate">{selectedShip.gridConfig}</div>
            </div>
          </div>

          <div className="text-right flex items-center justify-end gap-3">
            <div>
              <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
                Max Container Size
              </div>
              <div className="text-base font-bold font-mono text-teal-300">
                {selectedShip.maxContainerFit} SCU Crate
              </div>
            </div>
            <a
              href="https://sc-cargo.space/"
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-lg bg-[#070d18] border border-teal-500/30 text-teal-400 hover:text-white hover:border-teal-400 transition-colors"
              title="Reference sc-cargo.space specifications"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Capacity Bar */}
        <div className="space-y-1.5 pt-2 border-t border-[#182740]">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-slate-300">
              Cargo Deck Load: <strong className="text-white font-bold">{totalShipSCU}</strong> /{' '}
              {selectedShip.cargoSCU} SCU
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

          {isOverloaded && (
            <div className="flex items-center gap-1.5 text-xs text-red-400 font-mono pt-1">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Warning: Total cargo ({totalShipSCU} SCU) exceeds {selectedShip.name} grid limit (
                {selectedShip.cargoSCU} SCU)!
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Crate Decomposition & Manifest Controls Bar (sc-cargo.space style) */}
      <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#182740]">
          <div>
            <div className="text-xs font-mono font-bold text-teal-400 uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-teal-400" />
              <span>LOADED SCU CRATE BREAKDOWN</span>
            </div>
            <div className="text-[11px] font-mono text-slate-400 mt-0.5">
              Physical containers currently on ship mag-lock deck
            </div>
          </div>

          {/* Simulation View Mode Switcher */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-slate-400 uppercase">Sim Mode:</span>
            <div className="bg-[#070d17] p-1 rounded-lg border border-[#1a2c47] flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSimFilter('collected')}
                className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold transition-all cursor-pointer ${
                  simFilter === 'collected'
                    ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40 shadow-[0_0_8px_rgba(56,217,185,0.2)]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                IN HOLD ONLY ({scuCollected} SCU)
              </button>
              <button
                type="button"
                onClick={() => setSimFilter('projected')}
                className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold transition-all cursor-pointer ${
                  simFilter === 'projected'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-[0_0_8px_rgba(245,158,11,0.2)]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                FULL MANIFEST ({totalShipSCU} SCU)
              </button>
            </div>
          </div>
        </div>

        {/* Crate Tiles: 32, 16, 8, 4, 2, 1 SCU */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {[32, 16, 8, 4, 2, 1].map((boxSize) => {
            const count = crateBreakdown[boxSize] || 0;
            const totalVol = count * boxSize;
            return (
              <div
                key={boxSize}
                className={`rounded-lg p-2 border font-mono transition-all text-center ${
                  count > 0
                    ? 'bg-[#0d1728] border-teal-500/40 text-teal-200'
                    : 'bg-[#070c16] border-[#142338] text-slate-500 opacity-60'
                }`}
              >
                <div className="text-[10px] uppercase font-bold tracking-wider">
                  {boxSize} SCU CRATE
                </div>
                <div className="text-xl font-bold font-mono text-white tabular-nums my-0.5">
                  ×{count}
                </div>
                <div className="text-[10px] text-teal-400/80">
                  {totalVol} SCU total
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Cargo Bay Simulation Canvas (sc-cargo.space style) */}
      <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-5 space-y-4">
        {/* Bay Navigation Switcher Tabs */}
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

              return (
                <button
                  key={bay.id}
                  type="button"
                  onClick={() => setActiveBayId(bay.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-teal-500/20 text-teal-300 border border-teal-500/50 shadow-[0_0_10px_rgba(56,217,185,0.25)]'
                      : 'bg-[#070d17] text-slate-400 hover:text-white border border-[#172740]'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: bay.color || '#38d9b9' }} />
                  <span>{bay.deckLabel || bay.name}</span>
                  <span className="text-[10px] text-teal-400/80 ml-1">
                    ({bayUsedSCU} / {bay.capacitySCU} SCU)
                  </span>
                </button>
              );
            })}
          </div>

          <div className="text-[11px] font-mono text-slate-400 flex items-center gap-2">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded bg-emerald-500 animate-pulse"></span>
              <span>MAG-LOCKS ACTIVE</span>
            </span>
          </div>
        </div>

        {/* Inspected Crate Telemetry Floating Ribbon */}
        {inspectedCrate && (
          <div className="bg-[#08111e] border border-teal-500/50 rounded-xl p-3 text-xs font-mono flex items-center justify-between gap-4 animate-fadeIn shadow-xl">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded bg-teal-500/10 border border-teal-500/40 text-teal-300 font-bold text-sm">
                {inspectedCrate.size} SCU
              </div>
              <div>
                <div className="font-bold text-white text-sm flex items-center gap-2">
                  <span>{inspectedCrate.commodity}</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30">
                    MAG-LOCKED
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Contract: <span className="text-slate-200">{inspectedCrate.contractName}</span> · Deck: <span className="text-teal-300">{inspectedCrate.bayName}</span>
                </div>
              </div>
            </div>

            <div className="text-right text-[11px] text-slate-400 hidden sm:block">
              <div>Route: <span className="text-teal-300">{inspectedCrate.origin}</span> → <span className="text-purple-300">{inspectedCrate.destination}</span></div>
              <div className="text-slate-500 text-[10px] mt-0.5">Status: {inspectedCrate.collected ? 'Loaded in Hold' : 'Allocated / Ready to Collect'}</div>
            </div>

            <button
              onClick={() => setInspectedCrate(null)}
              className="text-slate-500 hover:text-white p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Render Cargo Bays Blueprint Representation - Scales to 2 columns on wide monitors */}
        <div className={activeBayId === 'all' ? 'grid grid-cols-1 xl:grid-cols-2 gap-5 2xl:gap-6' : 'space-y-6'}>
          {shipBays
            .filter((bay) => activeBayId === 'all' || activeBayId === bay.id)
            .map((bay) => {
              const crates = packedBays[bay.id] || [];
              const bayUsedSCU = crates.reduce((s, c) => s + c.size, 0);
              const bayCapacity = bay.capacitySCU;
              const bayPct = bayCapacity > 0 ? Math.min(100, Math.round((bayUsedSCU / bayCapacity) * 100)) : 0;

              return (
                <div
                  key={bay.id}
                  className="bg-[#070d18] border border-[#1b2b45] rounded-xl p-4 space-y-3 relative overflow-hidden"
                >
                  {/* Bay Header */}
                  <div className="flex items-center justify-between pb-2 border-b border-[#142338]">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-2.5 h-2.5 rounded-sm"
                        style={{ backgroundColor: bay.color || '#38d9b9' }}
                      />
                      <h4 className="font-scifi text-sm font-bold text-white tracking-wider uppercase">
                        {bay.name}
                      </h4>
                      <span className="text-[10px] font-mono text-slate-400 px-1.5 py-0.5 bg-[#0e1726] rounded border border-[#1c2d46]">
                        {bay.deckLabel}
                      </span>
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

                  {/* Visual Cargo Deck Grid (sc-cargo.space layout) */}
                  <div className="relative rounded-lg bg-[#040810] border border-[#15233a] p-3 overflow-x-auto min-h-[160px]">
                    {/* Industrial Deck Floor Markings */}
                    <div className="absolute inset-0 bg-[radial-gradient(#182844_1px,transparent_1px)] [background-size:16px_16px] opacity-40 pointer-events-none" />

                    {crates.length === 0 ? (
                      <div className="py-12 text-center text-xs font-mono text-slate-500 space-y-1 relative z-10">
                        <Box className="w-8 h-8 text-slate-600 mx-auto mb-1 stroke-1" />
                        <p className="text-slate-400 font-bold">CARGO BAY CLEAR · NO CONTAINERS LOADED</p>
                        <p className="text-[10px] text-slate-600">
                          {simFilter === 'collected'
                            ? 'Collect cargo in the Locations or Hauling tab to populate this deck'
                            : 'No contracts currently assigned to this ship'}
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2.5 relative z-10">
                        {crates.map((crate) => {
                          const colTheme = getCommodityColor(crate.commodity);
                          const isInspected = inspectedCrate?.id === crate.id;

                          // Container visual scale based on Star Citizen box size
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
                              onMouseEnter={() => setInspectedCrate(crate)}
                              onClick={() => setInspectedCrate(crate)}
                              className={`${widthClass} ${colTheme.bg} border ${
                                isInspected ? 'border-white shadow-[0_0_12px_rgba(255,255,255,0.4)] scale-[1.02]' : colTheme.border
                              } rounded-lg p-2 flex flex-col justify-between transition-all cursor-pointer relative group`}
                            >
                              {/* Top Bar: Size & Mag-lock */}
                              <div className="flex items-center justify-between">
                                <span className={`text-[10px] font-mono font-bold px-1 rounded ${colTheme.badge}`}>
                                  {crate.size}
                                </span>
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_4px_#34d399]" />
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
                                <span>MAG-LOCKED</span>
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

      {/* Loaded Manifest Contracts (Collapsible list with instant remove action) */}
      <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-[#182740]">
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
          <div className="p-6 text-center text-xs font-mono text-slate-400 bg-[#070d18] rounded-xl border border-[#17253b]">
            No contracts currently loaded on {selectedShip.name}. Go to the Hauling tab and click &quot;+ IN SHIP&quot; on any contract to allocate cargo.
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
                    if (dest.completed) cDestDone += dest.scu;
                  }
                }
              }

              const cPendingToCollect = Math.max(0, contractSCU - cPickDone);
              const cInHold = Math.max(0, cPickDone - cDestDone);

              return (
                <div
                  key={c.id}
                  className="bg-[#070d18] border border-[#182740] hover:border-teal-500/40 rounded-xl p-3.5 space-y-2.5 text-xs font-mono transition-all"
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
                    <div className="bg-[#040810] border border-[#15233a] p-1.5 rounded flex items-center justify-between">
                      <span className="text-slate-400">In Hold:</span>
                      <strong className="text-teal-300 font-bold">{cInHold} SCU</strong>
                    </div>
                    <div className="bg-[#040810] border border-[#15233a] p-1.5 rounded flex items-center justify-between">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative w-full max-w-md bg-[#0b1322] border border-[#1d2f4d] rounded-2xl shadow-2xl p-6 text-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-[#182740]">
              <h3 className="font-scifi text-lg font-bold text-[#38d9b9] flex items-center gap-2">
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
                  className="w-full bg-[#070c16] border border-[#1d2d48] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-teal-400"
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
                  className="w-full bg-[#070c16] border border-[#1d2d48] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-teal-400"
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
                    className="w-full bg-[#070c16] border border-[#1d2d48] rounded-lg px-3 py-2 text-teal-300 font-mono font-bold focus:outline-none focus:border-teal-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 uppercase text-[10px] mb-1">
                    Max Box Fit (SCU)
                  </label>
                  <select
                    value={customMaxBox}
                    onChange={(e) => setCustomMaxBox(Number(e.target.value))}
                    className="w-full bg-[#070c16] border border-[#1d2d48] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-teal-400"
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
                  className="w-full bg-[#070c16] border border-[#1d2d48] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-teal-400"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#38d9b9] hover:bg-[#43e6c5] text-[#05171a] font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg transition-all cursor-pointer mt-2"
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
};
