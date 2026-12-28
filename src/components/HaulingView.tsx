import React, { useState, useMemo, useCallback } from 'react';
import { GameLogDraft, GameLogTelemetryState, HaulingContract, ShipPreset, TelemetryBridgeState } from '../types';
import { formatAuec, formatDurationHMS, getManifestMetrics, calculateContainerBreakdown } from '../utils/cargoMath';
import { LOCATIONS_LIST, getCargoElevatorType, getCargoElevatorLabel, getCargoElevatorTooltip, getStationOperationalInfo } from '../data/commoditiesData';
import { getShipHaulingCapacity, getShipVaultCapacity, getShipManualOnlyCapacity } from '../data/shipsData';
import { ContractCard } from './ContractCard';
import { cleanBridgeTitle, doesBridgeMatchGameLogDraft, findSavedContractForBridge } from '../utils/contractFusion';

const CalculatorGridPlanner = React.lazy(() =>
  import('./CalculatorGridPlanner').then((m) => ({ default: m.CalculatorGridPlanner }))
);
import {
  Package,
  MapPin,
  Calculator,
  History,
  Plus,
  Rocket,
  Search,
  Compass,
  RotateCcw,
  AlertTriangle,
  Trash2,
  List,
  LayoutGrid,
  ChevronDown,
  ChevronUp,
  Clock,
  Layers,
  Download,
  Upload,
  CheckCircle2,
  Radio,
  PlugZap,
  MoreHorizontal,
} from 'lucide-react';

// Static telemetry precomputed once at module load
const LOCATION_DIRECTORY_STATS = (() => {
  const total = LOCATIONS_LIST.length;
  let stantonCount = 0;
  let pyroCount = 0;
  let nyxCount = 0;
  let extCount = 0;
  for (const loc of LOCATIONS_LIST) {
    if (loc.system === 'Stanton') stantonCount++;
    else if (loc.system === 'Pyro') pyroCount++;
    else if (loc.system === 'Nyx') nyxCount++;
    if ((loc.cargoElevator || getCargoElevatorType(loc.name)) === 'external') extCount++;
  }
  return {
    total,
    stantonCount,
    pyroCount,
    nyxCount,
    extCount,
    internalCount: total - extCount,
  };
})();

interface HaulingViewProps {
  contracts: HaulingContract[];
  onToggleBox: (contractId: string, boxId: string) => void;
  onToggleLocationStop: (contractId: string, stopId: string) => void;
  onCollectAll: (contractId: string) => void;
  onResetBoxes: (contractId: string) => void;
  onToggleTruck: (contractId: string) => void;
  onEditContract: (contract: HaulingContract) => void;
  onDeleteContract: (contractId: string) => void;
  onUndoContract?: (contractId: string) => void;
  onClearHistory?: () => void;
  onClearAllContracts?: () => void;
  onOpenNewContractModal: () => void;
  onGoToTruckTab: () => void;
  onPlotOnNavMap?: (contract?: HaulingContract) => void;
  onPlotAllOnNavMap?: () => void;
  onCompleteContracts?: (contractIds: string[]) => void;
  onExportBackup?: () => void;
  onImportBackup?: (rawJson: string) => { ok: boolean; count?: number; error?: string };
  gameLogTelemetry?: GameLogTelemetryState;
  pendingGameLogDrafts?: GameLogDraft[];
  onOpenGameLogModal?: () => void;
  onAcceptGameLogDraft?: (draft: GameLogDraft) => void;
  onDismissGameLogDraft?: (missionId: string) => void;
  onDismissAllGameLogDrafts?: () => void;
  telemetryBridgeState?: TelemetryBridgeState;
  onOpenTelemetryBridgeModal?: () => void;
  activeSyncMode?: 'both' | 'bridge' | 'gamelog' | 'manual';
  selectedShip?: ShipPreset;
  communityCount: number;
}

export const HaulingView: React.FC<HaulingViewProps> = ({
  contracts,
  onToggleBox,
  onToggleLocationStop,
  onCollectAll,
  onResetBoxes,
  onToggleTruck,
  onEditContract,
  onDeleteContract,
  onUndoContract,
  onClearHistory,
  onClearAllContracts,
  onOpenNewContractModal,
  onGoToTruckTab,
  onPlotOnNavMap,
  onPlotAllOnNavMap,
  onCompleteContracts,
  onExportBackup,
  onImportBackup,
  gameLogTelemetry,
  pendingGameLogDrafts,
  onOpenGameLogModal,
  onAcceptGameLogDraft,
  onDismissGameLogDraft,
  onDismissAllGameLogDrafts,
  telemetryBridgeState,
  onOpenTelemetryBridgeModal,
  activeSyncMode,
  selectedShip,
}) => {
  const [subTab, setSubTab] = useState<'contracts' | 'locations' | 'calculator' | 'history'>('contracts');
  const [verseSearch, setVerseSearch] = useState('');
  const [verseSystemFilter, setVerseSystemFilter] = useState<'ALL' | 'Stanton' | 'Pyro' | 'Nyx'>('ALL');
  const [facilityTypeFilter, setFacilityTypeFilter] = useState<'ALL' | 'station' | 'city' | 'outpost' | 'settlement' | 'gateway'>('ALL');
  const [elevatorFilter, setElevatorFilter] = useState<'ALL' | 'external' | 'internal'>('ALL');
  const [locDisplayMode, setLocDisplayMode] = useState<'list' | 'cards'>('list');
  const [expandedLoc, setExpandedLoc] = useState<string | null>(null);
  const [isConfirmClearAllOpen, setIsConfirmClearAllOpen] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [openToolbarMenu, setOpenToolbarMenu] = useState<'sync' | 'more' | null>(null);
  const backupInputRef = React.useRef<HTMLInputElement>(null);
  const toolbarMenusRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!openToolbarMenu) return;
    const handleOutside = (e: PointerEvent) => {
      if (toolbarMenusRef.current && !toolbarMenusRef.current.contains(e.target as Node)) {
        setOpenToolbarMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenToolbarMenu(null);
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openToolbarMenu]);

  // Calculator subtab state
  const [calcSCU, setCalcSCU] = useState<number>(281);
  const [calcMaxBox, setCalcMaxBox] = useState<number>(8);

  const metrics = useMemo(() => getManifestMetrics(contracts), [contracts]);
  const activeContracts = useMemo(
    () => contracts.filter((c) => c.status !== 'completed'),
    [contracts]
  );
  const historyContracts = useMemo(
    () => contracts.filter((c) => c.status === 'completed'),
    [contracts]
  );
  const truckCount = useMemo(
    () => contracts.filter((c) => c.inTruck && c.status !== 'completed').length,
    [contracts]
  );

  const handleCompleteSingleContract = useCallback(
    (id: string) => onCompleteContracts?.([id]),
    [onCompleteContracts]
  );

  // Filtered VerseGuide locations (only evaluated when Locations tab is active)
  const filteredLocations = useMemo(() => {
    if (subTab !== 'locations') return [];
    const query = verseSearch.toLowerCase().trim();
    return LOCATIONS_LIST.filter((loc) => {
      if (verseSystemFilter !== 'ALL' && loc.system !== verseSystemFilter) return false;
      if (facilityTypeFilter !== 'ALL' && loc.type !== facilityTypeFilter) return false;
      if (elevatorFilter !== 'ALL') {
        const elevatorType = loc.cargoElevator || getCargoElevatorType(loc.name);
        if (elevatorType !== elevatorFilter) return false;
      }
      if (query) {
        const matches =
          loc.name.toLowerCase().includes(query) ||
          (loc.planet && loc.planet.toLowerCase().includes(query)) ||
          (loc.faction && loc.faction.toLowerCase().includes(query)) ||
          loc.system.toLowerCase().includes(query) ||
          loc.type.toLowerCase().includes(query) ||
          (loc.description && loc.description.toLowerCase().includes(query));
        if (!matches) return false;
      }
      return true;
    });
  }, [subTab, verseSearch, verseSystemFilter, facilityTypeFilter, elevatorFilter]);

  // Grouped history batches (same batchId or started & completed in the same run window)
  const historyBatches = useMemo(() => {
    if (subTab !== 'history' || historyContracts.length === 0) return [];

    const sorted = [...historyContracts].sort((a, b) => {
      const ta = new Date(a.completedAt || a.createdAt).getTime();
      const tb = new Date(b.completedAt || b.createdAt).getTime();
      return tb - ta;
    });

    interface HistoryBatch {
      batchKey: string;
      contracts: HaulingContract[];
      startedAtMs: number | null;
      completedAtMs: number;
      totalPayout: number;
      totalSCU: number;
      durationSec: number | undefined;
    }

    const batches: HistoryBatch[] = [];
    const SAME_WINDOW_MS = 120 * 1000;

    for (const c of sorted) {
      const cCompletedMs = new Date(c.completedAt || c.createdAt).getTime();
      const cStartedMs = c.startedAt ? new Date(c.startedAt).getTime() : null;
      const cDur =
        c.completionDurationSec !== undefined
          ? c.completionDurationSec
          : c.completedAt && (c.startedAt || c.createdAt)
          ? Math.max(0, Math.round((cCompletedMs - new Date(c.startedAt || c.createdAt).getTime()) / 1000))
          : undefined;

      const match = batches.find((b) => {
        if (c.batchId && b.contracts.some((item) => item.batchId === c.batchId)) {
          return true;
        }
        const closeCompleted = Math.abs(b.completedAtMs - cCompletedMs) <= SAME_WINDOW_MS;
        const closeStarted =
          cStartedMs !== null && b.startedAtMs !== null
            ? Math.abs(b.startedAtMs - cStartedMs) <= SAME_WINDOW_MS
            : !c.startedAt && b.startedAtMs === null;
        return closeCompleted && closeStarted;
      });

      const contractSCU = c.payloads.reduce((s, p) => s + p.qtySCU, 0);

      if (match) {
        match.contracts.push(c);
        match.totalPayout += c.payout;
        match.totalSCU += contractSCU;
        if (cDur !== undefined) {
          match.durationSec = match.durationSec !== undefined ? Math.max(match.durationSec, cDur) : cDur;
        }
      } else {
        batches.push({
          batchKey: c.batchId || c.id,
          contracts: [c],
          startedAtMs: cStartedMs,
          completedAtMs: cCompletedMs,
          totalPayout: c.payout,
          totalSCU: contractSCU,
          durationSec: cDur,
        });
      }
    }

    return batches;
  }, [subTab, historyContracts]);

  // Calculator preview boxes (memoized)
  const calcBoxes = useMemo(
    () => (subTab === 'calculator' ? calculateContainerBreakdown(calcSCU, calcMaxBox) : []),
    [subTab, calcSCU, calcMaxBox]
  );

  return (
    <div className="space-y-5">
      {/* Page Title */}
      <div>
        <h1 className="font-scifi text-2xl font-bold tracking-wider text-slate-100 uppercase">
          HAULING MANIFEST
        </h1>
        <p className="text-xs tracking-widest text-slate-400 font-mono mt-0.5">
          STAR CITIZEN · HAULING, TRADING & NAVIGATION
        </p>
      </div>

      {/* Unified mobiGlas Fleet Telemetry Strip (Clean, Spacious, Zero-Box Clutter) */}
      <div className="bg-[#191f26] border border-[#212831] rounded-2xl p-4 sm:p-5 shadow-lg">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 divide-y lg:divide-y-0 lg:divide-x divide-[#212831]">
          {/* Active Payout */}
          <div className="space-y-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
              Active Payout
            </span>
            <div className="text-2xl font-mono font-bold text-[#d98a2b] tabular-nums">
              {formatAuec(metrics.activePayout)} <span className="text-xs font-normal text-amber-400/80">aUEC</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              {activeContracts.length} active contract{activeContracts.length === 1 ? '' : 's'}
            </div>
          </div>

          {/* Cargo To Collect */}
          <div className="space-y-1 lg:pl-6 pt-3 lg:pt-0">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
              To Collect
            </span>
            <div className="text-2xl font-mono font-bold text-teal-300 tabular-nums">
              {metrics.toCollect} <span className="text-xs font-normal text-teal-400/80">SCU</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              Pending elevator pickup
            </div>
          </div>

          {/* Ship Cargo Hold */}
          {(() => {
            const haulCap = selectedShip ? getShipHaulingCapacity(selectedShip) : 0;
            const vaultCap = selectedShip ? getShipVaultCapacity(selectedShip) : 0;
            const manualCap = selectedShip ? getShipManualOnlyCapacity(selectedShip) : 0;
            const pct = haulCap > 0 ? Math.round((metrics.inHold / haulCap) * 100) : 0;
            return (
              <div className="space-y-1 lg:pl-6 pt-3 lg:pt-0">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                    Ship Cargo Hold
                  </span>
                  {selectedShip && (
                    <span className="text-[10px] font-mono text-teal-400/80 truncate max-w-[110px]" title={selectedShip.name}>
                      {selectedShip.name}
                    </span>
                  )}
                </div>
                <div className="text-2xl font-mono font-bold tabular-nums flex items-baseline gap-1.5">
                  <span className={selectedShip && metrics.inHold > haulCap ? 'text-red-400' : 'text-white'}>
                    {metrics.inHold}
                  </span>
                  <span className="text-sm font-normal text-slate-500">
                    / {haulCap} SCU
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  {selectedShip && haulCap > 0
                    ? `${pct}% haulable${manualCap > 0 ? ` (+${manualCap}M)` : ''}${vaultCap > 0 ? ` (+${vaultCap}V)` : ''}`
                    : 'No ship active'}
                </div>
              </div>
            );
          })()}

          {/* Mission Progress */}
          <div className="space-y-1 lg:pl-6 pt-3 lg:pt-0">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
              Mission Progress
            </span>
            <div className="text-2xl font-mono font-bold text-slate-100 tabular-nums flex items-baseline gap-2">
              <span>{metrics.progressPercent}%</span>
              <span className="text-xs font-normal text-slate-400">
                ({metrics.completedLegs}/{metrics.totalLegs} legs)
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              {historyContracts.length} contract{historyContracts.length === 1 ? '' : 's'} finalized
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Bar & Action Controls (Clean Segmented Toolbar) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {/* Unified Segmented Rail */}
        <div className="flex items-center gap-1 bg-[#191f26] border border-[#212831] p-1 rounded-xl font-mono text-xs">
          {(['contracts', 'locations', 'calculator', 'history'] as const).map((tab) => {
            const isActive = subTab === tab;
            const count = tab === 'contracts' ? activeContracts.length : tab === 'history' ? historyContracts.length : null;
            return (
              <button
                key={tab}
                onClick={() => setSubTab(tab)}
                className={`px-3.5 py-1.5 rounded-lg font-bold tracking-wider uppercase transition-all cursor-pointer flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-[#212831] text-white border border-[#3b4654] shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#191f26]'
                }`}
              >
                {tab === 'contracts' && <Package className="w-3.5 h-3.5 text-teal-400" />}
                {tab === 'locations' && <MapPin className="w-3.5 h-3.5 text-teal-400" />}
                {tab === 'calculator' && <Calculator className="w-3.5 h-3.5 text-teal-400" />}
                {tab === 'history' && <History className="w-3.5 h-3.5 text-teal-400" />}
                <span>{tab}</span>
                {count !== null && (
                  <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${isActive ? 'bg-[#191f26] text-teal-300' : 'text-slate-500'}`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Action Controls on Right — Progressive Disclosure Toolbar */}
        <div ref={toolbarMenusRef} className="flex items-center gap-2 relative">
          {/* Hidden JSON import input shared by the More menu */}
          {onImportBackup && (
            <input
              ref={backupInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const result = onImportBackup(String(reader.result || ''));
                  setBackupNotice({
                    ok: result.ok,
                    message: result.ok
                      ? `Restored ${result.count ?? 0} contract(s) from backup.`
                      : result.error || 'Import failed.',
                  });
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />
          )}

          {/* New Contract Button - Primary Action */}
          <button
            onClick={onOpenNewContractModal}
            className="px-4 py-2 rounded-xl bg-[#d98a2b] hover:bg-[#e59a3e] text-[#12161b] font-mono font-bold text-xs tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ADD CONTRACT</span>
          </button>

          {/* Plot All on Nav Map Button */}
          {(onPlotAllOnNavMap || onPlotOnNavMap) && (
            <button
              onClick={() => (onPlotAllOnNavMap ? onPlotAllOnNavMap() : onPlotOnNavMap?.())}
              className="px-3.5 py-2 rounded-xl bg-[#191f26] hover:bg-[#212831] text-[#e4e7eb] border border-[#2c3540] hover:border-[#3b4654] font-mono text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Add all active contracts to ship & optimize route on 3D starmap"
            >
              <Compass className="w-3.5 h-3.5 text-[#5b9bd5]" />
              <span className="hidden sm:inline">PLOT ON MAP</span>
              <span className="sm:hidden">MAP</span>
            </button>
          )}

          {/* Unified Optional Sync Dropdown (Game.log + Desktop Bridge) */}
          {(onOpenGameLogModal || onOpenTelemetryBridgeModal) && (() => {
            const bridgeConnected = telemetryBridgeState?.status === 'connected';
            const bridgePending =
              telemetryBridgeState?.status === 'reconnecting' ||
              telemetryBridgeState?.status === 'connecting';
            const logLive = gameLogTelemetry?.status === 'live';
            const logSnapshot = gameLogTelemetry?.status === 'snapshot';
            const syncLabel =
              activeSyncMode === 'both'
                ? 'Bridge + Log'
                : bridgeConnected
                ? 'Bridge LIVE'
                : logLive
                ? 'Log LIVE'
                : logSnapshot
                ? 'Snapshot'
                : bridgePending
                ? 'Bridge...'
                : 'Sync';

            return (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenToolbarMenu((prev) => (prev === 'sync' ? null : 'sync'))}
                  aria-expanded={openToolbarMenu === 'sync'}
                  title="Optional live sync: Game.log or Desktop Telemetry Bridge"
                  className={`px-3 py-2 rounded-xl border font-mono text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    activeSyncMode === 'both'
                      ? 'bg-cyan-950/60 hover:bg-cyan-950/90 border-cyan-500/55 text-cyan-200'
                      : bridgeConnected
                      ? 'bg-teal-950/60 hover:bg-teal-950/90 border-teal-500/50 text-teal-300'
                      : logLive
                      ? 'bg-emerald-950/50 hover:bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                      : logSnapshot
                      ? 'bg-sky-950/50 hover:bg-sky-950/80 border-sky-500/40 text-sky-300'
                      : bridgePending
                      ? 'bg-amber-950/50 hover:bg-amber-950/80 border-amber-500/40 text-amber-300'
                      : 'bg-[#191f26] hover:bg-[#212831] border-[#2c3540] text-slate-300 hover:text-white'
                  }`}
                >
                  <Radio
                    className={`w-3.5 h-3.5 ${
                      activeSyncMode === 'both'
                        ? 'text-cyan-300 animate-pulse'
                        : bridgeConnected
                        ? 'text-teal-400 animate-pulse'
                        : logLive
                        ? 'text-emerald-400 animate-pulse'
                        : logSnapshot
                        ? 'text-sky-400'
                        : bridgePending
                        ? 'text-amber-400 animate-pulse'
                        : 'text-slate-400'
                    }`}
                  />
                  <span className="hidden sm:inline">{syncLabel}</span>
                  <ChevronDown className="w-3 h-3 opacity-70" />
                </button>

                {openToolbarMenu === 'sync' && (
                  <div className="absolute right-0 mt-2 w-64 rounded-xl bg-[#191f26] border border-[#2c3540] shadow-2xl p-1.5 z-40 font-mono text-xs space-y-1">
                    <div className="px-2.5 py-1 text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Optional Live Sync
                    </div>
                    {onOpenGameLogModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenToolbarMenu(null);
                          onOpenGameLogModal();
                        }}
                        className="w-full px-2.5 py-2 rounded-lg hover:bg-[#212831] text-left flex items-start gap-2.5 transition-colors cursor-pointer"
                      >
                        <Radio
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            logLive ? 'text-emerald-400' : logSnapshot ? 'text-sky-400' : 'text-slate-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-100 flex items-center gap-1.5">
                            <span>Game.log Sync</span>
                            {logLive && (
                              <span className="text-[10px] text-emerald-400 font-bold">
                                {gameLogTelemetry?.source === 'bridge' ? 'BRIDGE' : 'LIVE'}
                              </span>
                            )}
                            {logSnapshot && <span className="text-[10px] text-sky-400 font-bold">SNAPSHOT</span>}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Auto-detect accepted contracts from Game.log
                          </div>
                        </div>
                      </button>
                    )}
                    {onOpenTelemetryBridgeModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenToolbarMenu(null);
                          onOpenTelemetryBridgeModal();
                        }}
                        className="w-full px-2.5 py-2 rounded-lg hover:bg-[#212831] text-left flex items-start gap-2.5 transition-colors cursor-pointer"
                      >
                        <PlugZap
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            bridgeConnected ? 'text-cyan-300' : bridgePending ? 'text-amber-400' : 'text-slate-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-100 flex items-center gap-1.5">
                            <span>Telemetry Bridge</span>
                            {bridgeConnected && <span className="text-[10px] text-cyan-300 font-bold">LIVE</span>}
                            {bridgePending && <span className="text-[10px] text-amber-400 font-bold">RETRYING</span>}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {bridgeConnected &&
                            telemetryBridgeState?.sessionUecDelta !== undefined &&
                            telemetryBridgeState.sessionUecDelta !== 0
                              ? `Session delta: ${telemetryBridgeState.sessionUecDelta >= 0 ? '+' : ''}${telemetryBridgeState.sessionUecDelta.toLocaleString()} aUEC`
                              : 'Live ship, location & reward telemetry'}
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Compact More Menu (Ship, Export, Import, Clear All) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenToolbarMenu((prev) => (prev === 'more' ? null : 'more'))}
              aria-expanded={openToolbarMenu === 'more'}
              title="More manifest actions"
              className="p-2 rounded-xl bg-[#191f26] hover:bg-[#212831] text-slate-300 hover:text-white border border-[#2c3540] transition-colors cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {openToolbarMenu === 'more' && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl bg-[#191f26] border border-[#2c3540] shadow-2xl p-1.5 z-40 font-mono text-xs space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setOpenToolbarMenu(null);
                    onGoToTruckTab();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-[#212831] text-slate-200 hover:text-white text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Rocket className="w-3.5 h-3.5 text-teal-400" />
                    <span>Ship Loadout</span>
                  </span>
                  <span className="text-[10px] text-slate-400 tabular-nums">{truckCount} in ship</span>
                </button>

                {(onExportBackup || onImportBackup) && (
                  <div className="border-t border-[#212831] my-1" />
                )}

                {onExportBackup && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenToolbarMenu(null);
                      onExportBackup();
                      setBackupNotice({ ok: true, message: 'Exported JSON backup of contracts & custom ships.' });
                    }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-[#212831] text-slate-200 hover:text-teal-300 text-left flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-400" />
                    <span>Export Backup</span>
                  </button>
                )}

                {onImportBackup && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenToolbarMenu(null);
                      backupInputRef.current?.click();
                    }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-[#212831] text-slate-200 hover:text-teal-300 text-left flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-slate-400" />
                    <span>Import Backup</span>
                  </button>
                )}

                {onClearAllContracts && activeContracts.length > 0 && (
                  <>
                    <div className="border-t border-[#212831] my-1" />
                    <button
                      type="button"
                      onClick={() => {
                        setOpenToolbarMenu(null);
                        setIsConfirmClearAllOpen(true);
                      }}
                      className="w-full px-2.5 py-2 rounded-lg hover:bg-red-950/50 text-red-400 hover:text-red-300 text-left flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear All Active</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Detected Game.log / Bridge Contract Prompt Banner */}
      {pendingGameLogDrafts && pendingGameLogDrafts.length > 0 && onAcceptGameLogDraft && (() => {
        const latestDraft = pendingGameLogDrafts[0];
        const liveTC = telemetryBridgeState?.trackedContract;
        const savedBridgeMatch = liveTC ? findSavedContractForBridge(liveTC, contracts) : null;
        const draftBridgeMatch = liveTC ? doesBridgeMatchGameLogDraft(liveTC, latestDraft) : { matches: false };
        const hasBridgeTC = Boolean(
          liveTC &&
            (liveTC.title || liveTC.currentObjectiveText) &&
            !savedBridgeMatch &&
            draftBridgeMatch.matches
        );
        const destSummary = latestDraft.destinations
          .filter((d) => d.location)
          .map((d) => d.location)
          .join(', ');
        return (
          <div className={`px-4 py-3 rounded-2xl border shadow-lg font-mono text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            hasBridgeTC
              ? 'bg-[#191f26] border-cyan-500/55'
              : 'bg-[#191f26] border-teal-500/50'
          }`}>
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <Radio className={`w-4 h-4 animate-pulse shrink-0 ${hasBridgeTC ? 'text-cyan-400' : 'text-emerald-400'}`} />
                <span className={`font-bold uppercase tracking-wider text-[11px] ${hasBridgeTC ? 'text-cyan-300' : 'text-emerald-300'}`}>
                  {hasBridgeTC ? 'Bridge + Game.log Contract Ready' : 'Contract Accepted in Game.log'}
                </span>
                {hasBridgeTC && liveTC?.giverName && (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-[#191f26] border border-cyan-500/30 text-teal-200">
                    {liveTC.giverName}
                  </span>
                )}
                {pendingGameLogDrafts.length > 1 && (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-[#191f26] border border-teal-500/30 text-teal-300">
                    +{pendingGameLogDrafts.length - 1} more queued
                  </span>
                )}
              </div>
              <div className="text-white font-semibold truncate">
                {hasBridgeTC && liveTC?.title
                  ? cleanBridgeTitle(liveTC.title)
                  : cleanBridgeTitle(latestDraft.name)}
              </div>
              <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2">
                {latestDraft.system && <span className="text-amber-300">{latestDraft.system}</span>}
                {latestDraft.commodity && <span className="text-teal-300">{latestDraft.commodity}</span>}
                {latestDraft.totalSCU ? <span>{latestDraft.totalSCU} SCU</span> : <span>SCU unconfirmed</span>}
                {destSummary && <span>→ {destSummary}</span>}
                {hasBridgeTC && typeof liveTC?.objectivesTotal === 'number' && liveTC.objectivesTotal > 0 && (
                  <span className="text-cyan-300">
                    Obj {liveTC.objectivesCompleted ?? 0}/{liveTC.objectivesTotal}
                  </span>
                )}
                <span className="text-slate-500">· Add to manifest &amp; enter payout/splits?</span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onAcceptGameLogDraft(latestDraft)}
                className="px-3.5 py-1.5 rounded-xl bg-teal-400 hover:bg-teal-300 text-[#12161b] font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Contract</span>
              </button>
              {onDismissGameLogDraft && (
                <button
                  type="button"
                  onClick={() => onDismissGameLogDraft(latestDraft.missionId)}
                  className="px-3 py-1.5 rounded-xl bg-[#191f26] hover:bg-[#212831] border border-[#2c3540] text-slate-300 hover:text-white text-xs transition-colors cursor-pointer"
                >
                  Dismiss
                </button>
              )}
              {pendingGameLogDrafts.length > 1 && onDismissAllGameLogDrafts && (
                <button
                  type="button"
                  onClick={onDismissAllGameLogDrafts}
                  className="px-2.5 py-1.5 rounded-xl text-slate-400 hover:text-white text-[11px] transition-colors cursor-pointer"
                >
                  Dismiss All
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {backupNotice && (
        <div
          className={`px-3.5 py-2 rounded-xl border font-mono text-xs flex items-center justify-between gap-3 ${
            backupNotice.ok
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
              : 'bg-red-950/40 border-red-500/40 text-red-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {backupNotice.ok ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{backupNotice.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setBackupNotice(null)}
            className="text-[10px] uppercase tracking-wider opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Subtab Views */}
      {subTab === 'contracts' && (
        <div className="space-y-4">
          {activeContracts.length === 0 ? (
            <div className="bg-[#191f26] border border-[#2c3540] rounded-2xl p-8 text-center space-y-3">
              <Package className="w-10 h-10 text-teal-400/60 mx-auto" />
              <h3 className="font-scifi text-lg font-bold text-white">No Active Hauling Contracts</h3>
              <p className="text-xs text-slate-400 font-mono max-w-md mx-auto">
                Scan a Star Citizen mission contract screenshot with the built-in OCR or create one manually to track SCU container boxes and payout rates.
              </p>
              <button
                onClick={onOpenNewContractModal}
                className="px-4 py-2 rounded-xl bg-[#d98a2b] text-[#12161b] font-mono font-bold text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>ADD CONTRACT</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {activeContracts.map((contract) => (
                <ContractCard
                  key={contract.id}
                  contract={contract}
                  onToggleBox={onToggleBox}
                  onToggleLocationStop={onToggleLocationStop}
                  onCollectAll={onCollectAll}
                  onResetBoxes={onResetBoxes}
                  onToggleTruck={onToggleTruck}
                  onPlotOnNavMap={onPlotOnNavMap}
                  onCompleteContract={onCompleteContracts ? handleCompleteSingleContract : undefined}
                  onEdit={onEditContract}
                  onDelete={onDeleteContract}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'locations' && (
        <div className="bg-[#191f26] border border-[#2c3540] rounded-2xl p-5 sm:p-6 space-y-5 shadow-xl">
          {/* Header */}
          <div className="pb-4 border-b border-[#2c3540]">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-scifi text-lg font-bold text-teal-400 tracking-wider flex items-center gap-2 uppercase">
                <Compass className="w-5 h-5 text-teal-400" />
                <span>STAR CITIZEN LOCATIONS & CARGO ELEVATOR DIRECTORY</span>
              </h3>
              <span className="text-[11px] font-mono text-teal-300 bg-teal-500/15 px-2.5 py-0.5 rounded-full border border-teal-500/30 font-bold">
                VERSEGUIDE 4.0
              </span>
            </div>
            <p className="text-xs font-mono text-slate-400 mt-1">
              Complete navigation directory for Stanton, Pyro, and Nyx. Filter by system, facility type, and external vs internal cargo elevator capabilities.
            </p>
          </div>

          <div className="space-y-3.5">
            {/* Precomputed Telemetry Summary Bar */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono text-slate-400 px-1 py-0.5">
              <span className="text-slate-200 font-semibold">{LOCATION_DIRECTORY_STATS.total} Total Facilities</span>
              <span className="text-slate-600">·</span>
              <span>Stanton <strong className="text-amber-300 font-medium">{LOCATION_DIRECTORY_STATS.stantonCount}</strong></span>
              <span className="text-slate-600">·</span>
              <span>Pyro <strong className="text-orange-400 font-medium">{LOCATION_DIRECTORY_STATS.pyroCount}</strong></span>
              <span className="text-slate-600">·</span>
              <span>Nyx <strong className="text-sky-400 font-medium">{LOCATION_DIRECTORY_STATS.nyxCount}</strong></span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-1.5" title="Locations equipped with both External Loading Docks and Internal Hangar Elevators">
                <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block"></span>
                <strong className="text-emerald-300 font-medium">{LOCATION_DIRECTORY_STATS.extCount}</strong> External &amp; Internal
              </span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-1.5" title="Locations with Internal Cargo Elevators ONLY (no External Loading Dock)">
                <span className="w-2 h-2 rounded-full bg-amber-400/80 inline-block"></span>
                <strong className="text-slate-300 font-medium">{LOCATION_DIRECTORY_STATS.internalCount}</strong> Internal Only
              </span>
            </div>

              {/* Clean Filter Rail */}
              <div className="bg-[#191f26] border border-[#212831] rounded-xl p-3.5 space-y-3">
                {/* Top Row: Systems, Search, and View Mode Toggle */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  {/* System Filter Pills */}
                  <div className="flex items-center gap-1 font-mono text-xs flex-wrap">
                    <span className="text-[10px] text-slate-500 uppercase tracking-wider mr-1 font-semibold">System:</span>
                    {(['ALL', 'Stanton', 'Pyro', 'Nyx'] as const).map((sys) => {
                      const isActive = verseSystemFilter === sys;
                      const count =
                        sys === 'ALL'
                          ? LOCATION_DIRECTORY_STATS.total
                          : sys === 'Stanton'
                          ? LOCATION_DIRECTORY_STATS.stantonCount
                          : sys === 'Pyro'
                          ? LOCATION_DIRECTORY_STATS.pyroCount
                          : LOCATION_DIRECTORY_STATS.nyxCount;
                      return (
                        <button
                          key={sys}
                          type="button"
                          onClick={() => setVerseSystemFilter(sys)}
                          className={`px-3 py-1.5 rounded-lg border font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                            isActive
                              ? 'bg-[#212831] border-teal-500/50 text-teal-300 shadow-sm'
                              : 'bg-[#151a20] border-[#212831] text-slate-400 hover:text-slate-200 hover:bg-[#191f26]'
                          }`}
                        >
                          <span>{sys.toUpperCase()}</span>
                          <span className={`text-[10px] px-1 py-0.2 rounded font-mono ${isActive ? 'bg-[#191f26] text-teal-200' : 'text-slate-500'}`}>
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Search & Layout Mode Controls */}
                  <div className="flex items-center gap-2">
                    {/* Search Input */}
                    <div className="relative w-full md:w-64">
                      <input
                        type="text"
                        value={verseSearch}
                        onChange={(e) => setVerseSearch(e.target.value)}
                        placeholder="Filter by name, planet, faction..."
                        className="w-full bg-[#151a20] border border-[#2c3540] focus:border-teal-500 rounded-lg pl-8 pr-7 py-1.5 text-xs text-white font-mono focus:outline-none placeholder:text-slate-500"
                      />
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2 pointer-events-none" />
                      {verseSearch && (
                        <button
                          type="button"
                          onClick={() => setVerseSearch('')}
                          className="absolute right-2 top-2 text-slate-500 hover:text-white text-xs cursor-pointer"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    {/* View Switcher: List vs Cards */}
                    <div className="flex items-center gap-0.5 bg-[#151a20] p-0.5 rounded-lg border border-[#2c3540] shrink-0">
                      <button
                        type="button"
                        onClick={() => setLocDisplayMode('list')}
                        title="Comfortable List View (Easy scanning)"
                        className={`p-1.5 rounded transition-all cursor-pointer ${
                          locDisplayMode === 'list'
                            ? 'bg-[#212831] text-teal-300 shadow-sm'
                            : 'text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        <List className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setLocDisplayMode('cards')}
                        title="Card Grid View"
                        className={`p-1.5 rounded transition-all cursor-pointer ${
                          locDisplayMode === 'cards'
                            ? 'bg-[#212831] text-teal-300 shadow-sm'
                            : 'text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        <LayoutGrid className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bottom Row: Facility & Elevator Filters */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#212831] text-xs font-mono">
                  {/* Facility Type Filter */}
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="text-[10px] text-slate-500 uppercase tracking-wider mr-1 font-semibold">Facility:</span>
                    {[
                      { id: 'ALL', label: 'All' },
                      { id: 'station', label: 'Station' },
                      { id: 'city', label: 'City' },
                      { id: 'outpost', label: 'Outpost' },
                      { id: 'settlement', label: 'Settlement' },
                      { id: 'gateway', label: 'Gateway' },
                    ].map((item) => {
                      const isActive = facilityTypeFilter === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setFacilityTypeFilter(item.id as typeof facilityTypeFilter)}
                          className={`px-2.5 py-1 rounded text-[11px] transition-all cursor-pointer ${
                            isActive
                              ? 'bg-[#212831] text-white font-medium border border-[#3b4654]'
                              : 'text-slate-400 hover:text-slate-200 hover:bg-[#191f26]'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Cargo Capability Filter */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] text-slate-500 uppercase tracking-wider mr-1 font-semibold">Elevator:</span>
                    {[
                      { id: 'ALL', label: 'All Elevators' },
                      { id: 'external', label: 'External & Internal' },
                      { id: 'internal', label: 'Internal Cargo Elevator ONLY' },
                    ].map((item) => {
                      const isActive = elevatorFilter === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setElevatorFilter(item.id as typeof elevatorFilter)}
                          className={`px-2.5 py-1 rounded text-[11px] font-medium transition-all cursor-pointer ${
                            isActive
                              ? 'bg-[#212831] text-teal-300 border border-teal-500/40'
                              : 'text-slate-400 hover:text-slate-200 hover:bg-[#191f26]'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Filtered Locations Content */}
              {(() => {
                const filtered = filteredLocations;
                const isFiltered =
                  verseSystemFilter !== 'ALL' ||
                  facilityTypeFilter !== 'ALL' ||
                  elevatorFilter !== 'ALL' ||
                  verseSearch !== '';

                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs font-mono text-slate-400 px-1">
                      <div>
                        Displaying <strong className="text-white font-medium">{filtered.length}</strong> of{' '}
                        <span>{LOCATION_DIRECTORY_STATS.total}</span> locations
                        {isFiltered && (
                          <span className="text-teal-400 ml-1 font-medium">
                            (Filtered)
                          </span>
                        )}
                      </div>

                      {isFiltered && (
                        <button
                          type="button"
                          onClick={() => {
                            setVerseSystemFilter('ALL');
                            setFacilityTypeFilter('ALL');
                            setElevatorFilter('ALL');
                            setVerseSearch('');
                          }}
                          className="text-teal-400 hover:text-teal-300 underline cursor-pointer text-[11px]"
                        >
                          Reset Filters
                        </button>
                      )}
                    </div>

                    {filtered.length === 0 ? (
                      <div className="p-12 text-center text-xs font-mono text-slate-400 bg-[#151a20] rounded-xl border border-[#212831] space-y-2">
                        <Compass className="w-8 h-8 text-slate-600 mx-auto" />
                        <p className="text-slate-300 font-bold text-sm">No Star Citizen Locations Found</p>
                        <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                          No VerseGuide locations match your search query &quot;{verseSearch}&quot; with current system and elevator filters.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setVerseSystemFilter('ALL');
                            setFacilityTypeFilter('ALL');
                            setElevatorFilter('ALL');
                            setVerseSearch('');
                          }}
                          className="mt-2 px-3.5 py-1.5 rounded-lg bg-[#212831] text-teal-300 hover:text-white border border-[#3b4654] cursor-pointer"
                        >
                          Clear All Filters
                        </button>
                      </div>
                    ) : locDisplayMode === 'list' ? (
                      /* Comfortable List View (Default: Clean & Easy to Scan) */
                      <div className="bg-[#191f26] border border-[#212831] rounded-xl overflow-hidden shadow-sm divide-y divide-[#212831]">
                        {/* Table Header Row */}
                        <div className="hidden lg:grid grid-cols-12 gap-3 px-4 py-2.5 bg-[#151a20] text-[10px] uppercase tracking-wider text-slate-500 font-mono font-semibold border-b border-[#212831]">
                          <div className="col-span-3">Facility & Location</div>
                          <div className="col-span-2">Cargo Capability</div>
                          <div className="col-span-2">Hangars / Pads</div>
                          <div className="col-span-2">Maintenance & Medical</div>
                          <div className="col-span-2">Trading & Security</div>
                          <div className="col-span-1 text-right">Distance</div>
                        </div>

                        {/* List Items */}
                        {filtered.map((loc, i) => {
                          const elevatorType = loc.cargoElevator || getCargoElevatorType(loc.name);
                          const isExternalElevator = elevatorType === 'external';
                          const info = getStationOperationalInfo(loc);
                          const isExpanded = expandedLoc === `${loc.name}-${i}`;

                          return (
                            <div key={`${loc.name}-${i}`} className="hover:bg-[#191f26]/80 transition-colors">
                              {/* Main Row */}
                              <div
                                onClick={() => setExpandedLoc(isExpanded ? null : `${loc.name}-${i}`)}
                                className="px-4 py-3 cursor-pointer flex flex-col lg:grid lg:grid-cols-12 lg:items-center gap-2 lg:gap-3 text-xs font-mono"
                              >
                                {/* Col 1: Name, System, Planet, Category */}
                                <div className="lg:col-span-3 space-y-0.5">
                                  <div className="font-semibold text-slate-100 hover:text-teal-300 transition-colors flex items-center gap-1.5">
                                    <span>{loc.name}</span>
                                    <span className="text-[10px] text-slate-500 capitalize lg:hidden">({loc.type})</span>
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    <span>{loc.system}</span>
                                    {loc.planet && (
                                      <>
                                        <span className="text-slate-600 mx-1">·</span>
                                        <span>{loc.planet}</span>
                                      </>
                                    )}
                                    <span className="text-slate-600 mx-1">·</span>
                                    <span className="text-slate-500 capitalize">{loc.type}</span>
                                  </div>
                                </div>

                                {/* Col 2: Cargo Capability */}
                                <div className="lg:col-span-2 flex items-center" title={getCargoElevatorTooltip(elevatorType)}>
                                  {isExternalElevator ? (
                                    <div className="flex items-start gap-1.5 min-w-0">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0 mt-1.5"></span>
                                      <div className="min-w-0 leading-tight">
                                        <span className="text-xs text-emerald-300 font-medium block">External &amp; Internal</span>
                                        <span className="text-[10px] text-emerald-400/70 block">Loading Dock + Hangar</span>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="flex items-start gap-1.5 min-w-0">
                                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400/80 shrink-0 mt-1.5"></span>
                                      <div className="min-w-0 leading-tight">
                                        <span className="text-xs text-slate-300 font-medium block">Internal Elevator ONLY</span>
                                        <span className="text-[10px] text-slate-500 block">No Loading Dock</span>
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {/* Col 3: Hangars / Pads */}
                                <div className="lg:col-span-2 text-slate-300 truncate text-[11px]" title={info.hangars}>
                                  <span className="text-slate-500 lg:hidden mr-1">Hangars:</span>
                                  <span>{info.hangars}</span>
                                </div>

                                {/* Col 4: Maintenance & Medical */}
                                <div className="lg:col-span-2 space-y-0.5 text-[11px]">
                                  <div className={info.refuelRepair ? "text-emerald-300/90 font-medium" : "text-slate-500"}>
                                    {info.refuelRepair ? "Refuel / Repair / Rearm" : "No Maintenance Deck"}
                                  </div>
                                  <div className="text-slate-400 truncate" title={info.medical}>
                                    {info.medical}
                                  </div>
                                </div>

                                {/* Col 5: Trading & Security */}
                                <div className="lg:col-span-2 space-y-0.5 text-[11px]">
                                  <div className="text-slate-300 truncate" title={info.trading}>
                                    {info.trading}
                                  </div>
                                  <div className="text-slate-500 truncate">
                                    {info.security}
                                  </div>
                                </div>

                                {/* Col 6: Distance & Expand Indicator */}
                                <div className="lg:col-span-1 flex items-center justify-between lg:justify-end gap-2 text-right">
                                  <div className="font-mono text-amber-300/90 text-xs">
                                    {loc.distanceGm !== undefined ? `${loc.distanceGm} Gm` : '—'}
                                  </div>
                                  <div className="text-slate-500">
                                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                  </div>
                                </div>
                              </div>

                              {/* Expanded Drawer */}
                              {isExpanded && (
                                <div className="px-4 py-3.5 bg-[#151a20] border-t border-[#212831] space-y-2.5 text-xs font-mono">
                                  {loc.description && (
                                    <p className="text-slate-300 leading-relaxed text-[11px] max-w-4xl">
                                      {loc.description}
                                    </p>
                                  )}

                                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-[11px] text-slate-400">
                                    <div>
                                      <span className="text-slate-500 mr-1.5 uppercase text-[10px]">Jurisdiction:</span>
                                      <span className="text-slate-200 font-medium">{loc.faction || 'Independent'}</span>
                                    </div>
                                    <div>
                                      <span className="text-slate-500 mr-1.5 uppercase text-[10px]">Stellar Distance:</span>
                                      <span className="text-amber-300 font-medium">{loc.distanceGm} Gm ({loc.distanceAU} AU)</span>
                                    </div>
                                    <div>
                                      <span className="text-slate-500 mr-1.5 uppercase text-[10px]">Security Rating:</span>
                                      <span className="text-slate-200 font-medium">{info.security}</span>
                                    </div>
                                  </div>

                                  <div className="pt-1.5">
                                    <span className="text-[10px] uppercase text-slate-500 font-semibold block mb-1">
                                      Station Amenities & Stores:
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {info.services.map((svc, sIdx) => (
                                        <span
                                          key={sIdx}
                                          className="text-[10px] px-2 py-0.5 rounded bg-[#191f26] border border-[#212831] text-slate-300"
                                        >
                                          {svc}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      /* Spacious Cards View */
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {filtered.map((loc, i) => {
                          const elevatorType = loc.cargoElevator || getCargoElevatorType(loc.name);
                          const isExternalElevator = elevatorType === 'external';
                          const info = getStationOperationalInfo(loc);

                          return (
                            <div
                              key={`${loc.name}-${i}`}
                              className="bg-[#191f26] border border-[#212831] hover:border-slate-500/50 rounded-xl p-4 space-y-3 text-xs font-mono transition-all flex flex-col justify-between shadow-sm"
                            >
                              <div className="space-y-2.5">
                                {/* Header */}
                                <div>
                                  <div className="flex items-start justify-between gap-2">
                                    <h4 className="font-semibold text-slate-100 text-sm leading-snug">
                                      {loc.name}
                                    </h4>
                                    <span className="text-[10px] text-slate-400 capitalize shrink-0">
                                      {loc.type}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-400 mt-0.5">
                                    <span>{loc.system}</span>
                                    {loc.planet && (
                                      <>
                                        <span className="text-slate-600 mx-1">·</span>
                                        <span>{loc.planet}</span>
                                      </>
                                    )}
                                  </div>
                                </div>

                                {/* Elevator Status */}
                                <div title={getCargoElevatorTooltip(elevatorType)}>
                                  {isExternalElevator ? (
                                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-medium">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"></span>
                                      <span>{getCargoElevatorLabel('external', 'full')}</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 text-xs text-amber-300/90 font-medium">
                                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400/80 shrink-0"></span>
                                      <span>{getCargoElevatorLabel('internal', 'full')}</span>
                                    </span>
                                  )}
                                </div>

                                {/* Specifications */}
                                <div className="space-y-1.5 pt-2 border-t border-[#212831] text-[11px]">
                                  <div className="flex justify-between gap-2">
                                    <span className="text-slate-500">Hangars:</span>
                                    <span className="text-slate-300 text-right truncate">{info.hangars}</span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span className="text-slate-500">Medical:</span>
                                    <span className="text-slate-300 text-right truncate">{info.medical}</span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span className="text-slate-500">Maintenance:</span>
                                    <span className={info.refuelRepair ? "text-emerald-300 text-right truncate" : "text-slate-500 text-right truncate"}>
                                      {info.refuelRepair ? "Refuel / Repair / Rearm" : "None"}
                                    </span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span className="text-slate-500">Commerce:</span>
                                    <span className="text-slate-300 text-right truncate">{info.trading}</span>
                                  </div>
                                </div>

                                {loc.description && (
                                  <p className="text-[11px] text-slate-400 line-clamp-2 pt-1 border-t border-[#212831] leading-relaxed">
                                    {loc.description}
                                  </p>
                                )}
                              </div>

                              {/* Footer */}
                              <div className="pt-2 border-t border-[#212831] flex items-center justify-between text-[11px]">
                                <span className="text-slate-500 truncate" title={loc.faction}>
                                  {loc.faction || 'Independent'}
                                </span>
                                <span className="font-mono text-amber-300/90 font-medium shrink-0">
                                  {loc.distanceGm !== undefined ? `${loc.distanceGm} Gm` : '—'}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
          </div>
        </div>
      )}

      {subTab === 'calculator' && (
        <div className="space-y-6">
          <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-5 space-y-5">
            <div className="flex items-center justify-between pb-2 border-b border-[#2c3540]">
              <div>
                <h3 className="font-scifi text-base font-bold text-teal-400 tracking-wider flex items-center gap-2">
                  <Calculator className="w-4 h-4" />
                  <span>SCU CONTAINER DECOMPOSITION CALCULATOR</span>
                </h3>
                <p className="text-xs font-mono text-slate-400 mt-0.5">
                  Calculate the exact container breakdown for any cargo load based on Star Citizen SCU crate sizes.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono text-teal-400 uppercase mb-1">
                  Cargo Volume (SCU)
                </label>
                <input
                  type="number"
                  value={calcSCU}
                  onChange={(e) => setCalcSCU(Math.max(1, Number(e.target.value)))}
                  className="w-full bg-[#151a20] border border-[#2c3540] rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-teal-400"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-teal-400 uppercase mb-1">
                  Max Allowed SCU Crate Size
                </label>
                <select
                  value={calcMaxBox}
                  onChange={(e) => setCalcMaxBox(Number(e.target.value))}
                  className="w-full bg-[#151a20] border border-[#2c3540] rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-teal-400"
                >
                  <option value={32}>32 SCU (Large Hull Clamps / Heavy Bays)</option>
                  <option value={24}>24 SCU</option>
                  <option value={16}>16 SCU (Standard Medium Bay)</option>
                  <option value={8}>8 SCU (Standard Small Bay)</option>
                  <option value={4}>4 SCU</option>
                  <option value={2}>2 SCU</option>
                  <option value={1}>1 SCU (Individual Hand Crane)</option>
                </select>
              </div>
            </div>

            {/* Container Breakdown Display */}
            <div className="bg-[#151a20] border border-[#2c3540] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono text-slate-300">
                <span>
                  Total Containers:{' '}
                  <strong className="text-teal-400 font-bold">{calcBoxes.length} scu crates</strong>
                </span>
                <span className="text-slate-400">
                  Formula: Greedy Largest SCU Decomposition
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto pr-1">
                {calcBoxes.map((crate, idx) => (
                  <div
                    key={idx}
                    className="min-w-6 h-6 px-1.5 rounded-md text-[11px] font-mono font-bold flex items-center justify-center bg-[#1c2630] text-[#d98a2b] border border-[#d98a2b]/40"
                  >
                    {crate.size}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <React.Suspense
            fallback={
              <div className="p-6 text-center font-mono text-xs text-slate-400">
                LOADING CALCULATOR...
              </div>
            }
          >
            <CalculatorGridPlanner defaultShipId={selectedShip?.id} />
          </React.Suspense>
        </div>
      )}

      {subTab === 'history' && (
        <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-5 space-y-5">
          {/* History Header & Action Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#2c3540]">
            <div>
              <h3 className="font-scifi text-base font-bold text-teal-400 tracking-wider flex items-center gap-2">
                <History className="w-4 h-4" />
                <span>COMPLETED HAULING HISTORY</span>
              </h3>
              <p className="text-xs font-mono text-slate-400 mt-0.5">
                Session ledger of completed Star Citizen cargo delivery missions and aUEC payouts.
              </p>
            </div>

            {historyContracts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (confirm('Clear all completed contracts from history?')) {
                    onClearHistory?.();
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-red-950/40 hover:bg-red-900/60 text-red-300 border border-red-800/40 font-mono text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>CLEAR ALL HISTORY</span>
              </button>
            )}
          </div>

          {/* Top KPI Cards for History */}
          {(() => {
            const totalHistoryAuec = historyContracts.reduce((sum, c) => sum + c.payout, 0);
            const totalHistorySCU = historyContracts.reduce(
              (sum, c) => sum + c.payloads.reduce((s, p) => s + p.qtySCU, 0),
              0
            );
            const batchDurations = historyBatches
              .map((b) => b.durationSec)
              .filter((d): d is number => d !== undefined && d > 0);
            const avgBatchSec =
              batchDurations.length > 0
                ? Math.round(batchDurations.reduce((a, b) => a + b, 0) / batchDurations.length)
                : null;

            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-3.5">
                  <div className="text-[10px] uppercase font-mono tracking-wider text-slate-400">
                    TOTAL aUEC EARNED
                  </div>
                  <div className="text-xl font-bold font-mono text-[#d98a2b] tabular-nums mt-1">
                    +{formatAuec(totalHistoryAuec)}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">Gross session revenue</div>
                </div>

                <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-3.5">
                  <div className="text-[10px] uppercase font-mono tracking-wider text-slate-400">
                    CONTRACTS & BATCHES
                  </div>
                  <div className="text-xl font-bold font-mono text-teal-300 tabular-nums mt-1">
                    {historyContracts.length}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      ({historyBatches.length} batch{historyBatches.length === 1 ? '' : 'es'})
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">Finalized deliveries</div>
                </div>

                <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-3.5">
                  <div className="text-[10px] uppercase font-mono tracking-wider text-slate-400">
                    TOTAL SCU DELIVERED
                  </div>
                  <div className="text-xl font-bold font-mono text-purple-300 tabular-nums mt-1">
                    {totalHistorySCU}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">Freight volume moved</div>
                </div>

                <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-3.5">
                  <div className="text-[10px] uppercase font-mono tracking-wider text-slate-400">
                    AVG BATCH TIME
                  </div>
                  <div className="text-xl font-bold font-mono text-emerald-300 tabular-nums mt-1">
                    {avgBatchSec !== null ? formatDurationHMS(avgBatchSec) : '—'}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">Mean time to complete</div>
                </div>
              </div>
            );
          })()}

          {historyBatches.length === 0 ? (
            <div className="p-8 text-center text-xs font-mono text-slate-400 bg-[#151a20] rounded-xl border border-[#212831] space-y-1">
              <p className="text-slate-300 font-bold">No Completed Contracts in Session History</p>
              <p className="text-[11px] text-slate-500">
                Complete and deliver all cargo on an active contract to record it here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {historyBatches.map((batch, bIdx) => {
                const batchNumber = historyBatches.length - bIdx;
                const isMulti = batch.contracts.length > 1;
                const completedLabel = new Date(batch.completedAtMs).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <div
                    key={batch.batchKey}
                    className="bg-[#191f26] border border-[#2c3540] rounded-xl overflow-hidden shadow-sm"
                  >
                    {/* Batch Header */}
                    <div className="px-4 py-2.5 bg-[#151a20] border-b border-[#212831] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-teal-500/15 text-teal-300 border border-teal-500/30 font-bold text-[11px]">
                          <Layers className="w-3 h-3" />
                          <span>BATCH #{batchNumber}</span>
                        </span>
                        <span className="text-slate-300 font-semibold">
                          {batch.contracts.length} Contract{isMulti ? 's' : ''}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-purple-300 font-semibold">{batch.totalSCU} SCU</span>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-400 text-[11px]">Finished {completedLabel}</span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-700/40 font-bold text-[11px] tabular-nums">
                          <Clock className="w-3 h-3 text-emerald-400" />
                          <span>
                            {batch.durationSec !== undefined ? formatDurationHMS(batch.durationSec) : '—'}
                          </span>
                        </span>
                        <span className="text-[#d98a2b] font-bold text-sm tabular-nums">
                          +{formatAuec(batch.totalPayout)} aUEC
                        </span>
                      </div>
                    </div>

                    {/* Batch Contracts List */}
                    <div className="divide-y divide-[#212831]">
                      {batch.contracts.map((c) => {
                        const totalSCU = c.payloads.reduce((s, p) => s + p.qtySCU, 0);
                        const commodityName = c.payloads[0]?.commodity || 'Cargo';
                        const contractDurSec =
                          c.completionDurationSec !== undefined
                            ? c.completionDurationSec
                            : c.completedAt && (c.startedAt || c.createdAt)
                            ? Math.max(
                                0,
                                Math.round(
                                  (new Date(c.completedAt).getTime() -
                                    new Date(c.startedAt || c.createdAt).getTime()) /
                                    1000
                                )
                              )
                            : undefined;

                        return (
                          <div
                            key={c.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between px-4 py-3 text-xs font-mono gap-3 hover:bg-[#191f26]/60 transition-colors"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-white text-sm">{c.name}</span>
                                <span className="text-teal-400 font-bold">
                                  ×{totalSCU} SCU {commodityName}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {c.payloads[0]?.origin} &gt;&gt; {c.payloads[0]?.destination}
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                              <span
                                className="inline-flex items-center gap-1 text-[11px] text-slate-300 bg-[#191f26] border border-[#2c3540] px-2 py-1 rounded-lg tabular-nums"
                                title="Time to complete contract"
                              >
                                <Clock className="w-3 h-3 text-teal-400" />
                                <span>
                                  {contractDurSec !== undefined ? formatDurationHMS(contractDurSec) : '—'}
                                </span>
                              </span>

                              <span className="text-amber-400 font-bold text-sm tabular-nums">
                                +{formatAuec(c.payout)} aUEC
                              </span>

                              {/* Undo Button */}
                              <button
                                type="button"
                                onClick={() => onUndoContract?.(c.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#212831] hover:bg-[#2c3540] text-teal-300 border border-teal-500/40 hover:border-teal-400 flex items-center gap-1.5 font-bold transition-all cursor-pointer shadow-sm"
                                title="Undo completion and move contract back to active"
                              >
                                <RotateCcw className="w-3.5 h-3.5 text-teal-400" />
                                <span>UNDO</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* WHAT IS YX HAULING ASSISTANT? Informational Section */}
      <div className="bg-[#191f26] border border-[#2c3540] rounded-2xl p-6 space-y-4 text-xs font-mono text-slate-400 leading-relaxed shadow-lg">
        <h2 className="font-scifi text-base font-bold text-white tracking-wider uppercase flex items-center gap-2">
          <span>WHAT IS YX HAULING ASSISTANT?</span>
          <span className="text-[10px] text-teal-400 font-mono font-normal bg-teal-500/10 px-2 py-0.5 rounded border border-teal-500/30">
            CITIZEN MISSION COMPANION
          </span>
        </h2>
        <p>
          YX Hauling Assistant is a dedicated mission management tool for Star Citizen pilots, built specifically to make hauling contracts easier, faster, and organized. It helps you manage multi-stop hauling contracts, calculate standardized SCU crate breakdowns, find profitable trade routes, and optimize your flight plan with nearest-neighbor routing on an interactive 3D starmap across Stanton, Pyro and Nyx.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-3">
          <div className="bg-[#151a20] border border-[#212831] rounded-xl p-3.5 space-y-1.5">
            <h4 className="font-bold text-teal-300 text-xs flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-teal-400" />
              <span>Cargo Hauling Missions</span>
            </h4>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Scan screenshots with in-browser OCR or enter manifests manually. Automatically breaks down cargo into standard SCU crates (1, 2, 4, 8, 16, 24, 32 SCU) with live tracking.
            </p>
          </div>

          <div className="bg-[#151a20] border border-[#212831] rounded-xl p-3.5 space-y-1.5">
            <h4 className="font-bold text-purple-300 text-xs flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-purple-400" />
              <span>Route Optimizer & Nav Map</span>
            </h4>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Density-First nearest-neighbor routing guides you through multi-stop pickups first to maximize hold capacity, then plots optimal quantum travel jumps to delivery drop-offs.
            </p>
          </div>

          <div className="bg-[#151a20] border border-[#212831] rounded-xl p-3.5 space-y-1.5">
            <h4 className="font-bold text-amber-300 text-xs flex items-center gap-1.5">
              <Rocket className="w-3.5 h-3.5 text-amber-400" />
              <span>Ship Bay Simulator</span>
            </h4>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Simulates container placement onto your vessel&apos;s physical mag-lock decks (Drake Ironclad, C2, etc.) as you collect cargo, showing exact bay utilization and crate sizes.
            </p>
          </div>
        </div>
      </div>

      {/* Confirmation Modal to Clear All Contracts */}
      {isConfirmClearAllOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#191f26] border border-red-500/50 rounded-2xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <div className="p-2.5 rounded-xl bg-red-950/60 border border-red-800/60">
                <AlertTriangle className="w-6 h-6 text-red-400" />
              </div>
              <div>
                <h3 className="font-scifi font-bold text-base text-white tracking-wider uppercase">
                  CLEAR ALL CONTRACTS?
                </h3>
                <p className="text-xs text-red-300/80 font-mono">
                  Destructive action confirmation
                </p>
              </div>
            </div>
            <p className="text-xs font-mono text-slate-300 leading-relaxed">
              Are you sure you want to clear all active contracts? This will remove all ongoing hauling contracts from your active manifest. This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsConfirmClearAllOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#212831] hover:bg-[#2c3540] text-slate-300 border border-[#3b4654] text-xs font-mono font-bold transition-colors cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAllContracts?.();
                  setIsConfirmClearAllOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-mono text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>CONFIRM CLEAR ALL</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
