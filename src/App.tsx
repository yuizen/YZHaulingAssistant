import React, { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react';
import { GameLogDraft, HaulingContract, RouteOptimizationMode, ShowLocationCoord } from './types';
import {
  calculateContainerBreakdown,
  toggleLocationStop,
  toggleLocationAcrossContracts,
  applyPartialDeliveryAtLocation,
} from './utils/cargoMath';
import { Sidebar, AppTab } from './components/Sidebar';
import { HaulingView } from './components/HaulingView';
import { getStoredNavTimerElapsedSec, getStoredNavTimerStartIso, resetStoredNavTimer } from './components/RouteMissionTimer';
import { useGameLogSync } from './hooks/useGameLogSync';
import { useTelemetryBridge } from './hooks/useTelemetryBridge';
import { invalidateTelemetryShipCache } from './utils/telemetryMapper';

import { SHIPS_PRESETS } from './data/shipsData';

// Lazy-loaded heavy tabs & modals to keep initial bundle and RAM usage minimal
const NavMap = lazy(() => import('./components/NavMap').then((m) => ({ default: m.NavMap })));
const ShipView = lazy(() => import('./components/ShipView').then((m) => ({ default: m.ShipView })));
const GuideView = lazy(() => import('./components/GuideView').then((m) => ({ default: m.GuideView })));
const ChangelogsView = lazy(() => import('./components/ChangelogsView').then((m) => ({ default: m.ChangelogsView })));
const NewContractModal = lazy(() => import('./components/NewContractModal').then((m) => ({ default: m.NewContractModal })));
const FeedbackModal = lazy(() => import('./components/FeedbackModal').then((m) => ({ default: m.FeedbackModal })));
const SelectLocationModal = lazy(() => import('./components/SelectLocationModal').then((m) => ({ default: m.SelectLocationModal })));
const GameLogSyncModal = lazy(() => import('./components/GameLogSyncModal').then((m) => ({ default: m.GameLogSyncModal })));
const TelemetryBridgeModal = lazy(() => import('./components/TelemetryBridgeModal').then((m) => ({ default: m.TelemetryBridgeModal })));

const TabFallback = () => (
  <div className="p-8 text-center font-mono text-xs text-slate-400 tracking-wider">
    LOADING MODULE...
  </div>
);

const STORAGE_KEY = 'helm_sc_cargo_contracts_v3';
const SELECTED_SHIP_KEY = 'yx_selected_ship_id';
const GAMELOG_ONBOARDING_SEEN_KEY = 'yx_gamelog_onboarding_seen_v1';
const ROUTE_OPT_MODE_KEY = 'yx_route_opt_mode_v1';
const SHOWLOCATION_COORD_KEY = 'yx_showlocation_coord_v1';

// Initial authentic Star Citizen contracts matching Screenshot 1
function getInitialContracts(): HaulingContract[] {
  // 281 SCU with maxBox 8: produces 35 boxes of 8 SCU + 1 box of 1 SCU = 36 boxes total!
  const boxes = calculateContainerBreakdown(281, 8);
  // In screenshot 1: 22/36 boxes collected (176 SCU collected)
  for (let i = 0; i < 22 && i < boxes.length; i++) {
    boxes[i].collected = true;
  }

  const contract1: HaulingContract = {
    id: 'contract-1',
    name: 'Member | Stellar Medium Haul | to Ruin Station',
    payout: 745250,
    maxBox: 8,
    status: 'ready',
    payloads: [
      {
        id: 'p-1',
        commodity: 'Carbon',
        qtySCU: 281,
        origin: 'Starlight Service Station + Gaslight + Orbituary',
        destination: 'Ruin Station',
        pickups: [
          { id: 'stop-p1', location: 'Starlight Service Station', scu: 100, completed: true, commodity: 'Carbon' },
          { id: 'stop-p2', location: 'Gaslight', scu: 100, completed: true, commodity: 'Carbon' },
          { id: 'stop-p3', location: 'Orbituary', scu: 81, completed: false, commodity: 'Carbon' },
        ],
        destinations: [
          { id: 'stop-d1', location: 'Ruin Station', scu: 281, completed: false, commodity: 'Carbon' },
        ],
      },
    ],
    containers: boxes,
    inTruck: true,
    system: 'Pyro',
    createdAt: new Date().toISOString(),
  };

  return [contract1];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('hauling');
  const [contracts, setContracts] = useState<HaulingContract[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.warn('Failed to parse localStorage contracts', e);
    }
    return getInitialContracts();
  });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [contractToEdit, setContractToEdit] = useState<HaulingContract | null>(null);
  const [activeGameLogDraft, setActiveGameLogDraft] = useState<GameLogDraft | null>(null);
  const [isGameLogModalOpen, setIsGameLogModalOpen] = useState<boolean>(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [lang, setLang] = useState('EN');
  const [communityCount, setCommunityCount] = useState(2);

  // Optional Game.log telemetry & contract sync (isolated, never blocks if declined)
  const {
    isLiveApiSupported,
    liveBlockReason,
    telemetry: gameLogTelemetry,
    availableDrafts: availableGameLogDrafts,
    pendingPromptDrafts,
    connectLiveLog,
    loadSnapshotFile,
    disconnectLog,
    ingestBridgeLogChunk,
    clearBridgeLog,
    dismissPrompt: dismissGameLogPrompt,
    dismissAllPrompts: dismissAllGameLogPrompts,
    markDraftAdded: markGameLogDraftAdded,
  } = useGameLogSync(contracts);

  const handleCloseGameLogModal = useCallback(() => {
    setIsGameLogModalOpen(false);
    try {
      localStorage.setItem(GAMELOG_ONBOARDING_SEEN_KEY, '1');
    } catch {
      // Ignore storage failures
    }
  }, []);

  // Active Selected Ship State
  const [selectedShipId, setSelectedShipId] = useState<string>(() => {
    try {
      return localStorage.getItem(SELECTED_SHIP_KEY) || 'c2-hercules';
    } catch {
      return 'c2-hercules';
    }
  });

  const selectedShip = useMemo(() => {
    const preset = SHIPS_PRESETS.find((s) => s.id === selectedShipId);
    if (preset) return preset;
    try {
      const savedCustom = localStorage.getItem('yx_custom_ships_v1');
      if (savedCustom) {
        const parsed = JSON.parse(savedCustom);
        if (Array.isArray(parsed)) {
          const customMatch = parsed.find((s) => s && s.id === selectedShipId);
          if (customMatch) return customMatch;
        }
      }
    } catch {
      // Ignore parse failure and fall back to preset
    }
    return SHIPS_PRESETS.find((s) => s.id === 'ironclad') || SHIPS_PRESETS[0];
  }, [selectedShipId]);

  const handleSelectShipId = useCallback((id: string) => {
    setSelectedShipId(id);
    try {
      localStorage.setItem(SELECTED_SHIP_KEY, id);
    } catch (e) {
      console.warn('Failed to persist selected ship', e);
    }
  }, []);

  // Player's Current Ship Location, /showlocation 3D coords, and Route Optimization Mode
  const [currentShipLocation, setCurrentShipLocation] = useState<string>('Starlight Service Station');
  const [showLocationCoord, setShowLocationCoord] = useState<ShowLocationCoord | null>(() => {
    try {
      const saved = localStorage.getItem(SHOWLOCATION_COORD_KEY);
      if (saved) return JSON.parse(saved) as ShowLocationCoord;
    } catch {
      // ignore malformed storage
    }
    return null;
  });
  const [routeOptMode, setRouteOptMode] = useState<RouteOptimizationMode>(() => {
    try {
      const saved = localStorage.getItem(ROUTE_OPT_MODE_KEY);
      if (saved === 'density' || saved === 'shortest' || saved === 'internal_first') return saved;
    } catch {
      // ignore malformed storage
    }
    return 'density';
  });
  const [isTelemetryBridgeModalOpen, setIsTelemetryBridgeModalOpen] = useState(false);
  const [isSelectLocationOpen, setIsSelectLocationOpen] = useState(false);
  const [targetContractForPlot, setTargetContractForPlot] = useState<HaulingContract | null>(null);

  const handleChangeRouteOptMode = useCallback((mode: RouteOptimizationMode) => {
    setRouteOptMode(mode);
    try {
      localStorage.setItem(ROUTE_OPT_MODE_KEY, mode);
    } catch {
      // ignore storage failure
    }
  }, []);

  const persistShowLocation = useCallback((coord: ShowLocationCoord | null) => {
    setShowLocationCoord(coord);
    try {
      if (coord) {
        localStorage.setItem(SHOWLOCATION_COORD_KEY, JSON.stringify(coord));
      } else {
        localStorage.removeItem(SHOWLOCATION_COORD_KEY);
      }
    } catch {
      // ignore storage failure
    }
  }, []);

  // Optional 5.0 Desktop Telemetry Bridge (strictly off until user connects)
  const {
    bridgeState,
    calibratedLegs,
    connectBridge,
    disconnectBridge,
    resetSessionEarnings,
  } = useTelemetryBridge({
    onLocationUpdate: (locName) => {
      setCurrentShipLocation(locName);
      // Clear stale /showlocation when player moves to a different named station
      persistShowLocation(null);
    },
    onShowLocationUpdate: (coord) => {
      persistShowLocation(coord);
      if (coord.nearestBodyName) {
        setCurrentShipLocation(coord.nearestBodyName);
      }
    },
    onShipDetected: (shipId) => {
      handleSelectShipId(shipId);
    },
    onGameLogChunk: ingestBridgeLogChunk,
    onBridgeDisconnect: clearBridgeLog,
  });

  const activeSyncMode: 'both' | 'bridge' | 'gamelog' | 'manual' = useMemo(() => {
    const bridgeLive =
      bridgeState.status === 'connected' && bridgeState.bridgeConnectedToGame;
    const logLive =
      gameLogTelemetry.status === 'live' || gameLogTelemetry.status === 'snapshot';
    if (bridgeLive && logLive) return 'both';
    if (bridgeLive) return 'bridge';
    if (logLive) return 'gamelog';
    return 'manual';
  }, [bridgeState.status, bridgeState.bridgeConnectedToGame, gameLogTelemetry.status]);

  // Debounce localStorage writes so rapid crate clicks do not stall the main thread
  useEffect(() => {
    const persist = () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(contracts));
      } catch (e) {
        console.error('Failed to save to localStorage', e);
      }
    };
    const timer = window.setTimeout(persist, 250);
    window.addEventListener('pagehide', persist);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', persist);
    };
  }, [contracts]);

  // Container Box click handler
  const handleToggleBox = useCallback((contractId: string, boxId: string) => {
    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== contractId) return c;
        const updatedContainers = c.containers.map((b) =>
          b.id === boxId ? { ...b, collected: !b.collected } : b
        );
        const anyCollected = updatedContainers.some((b) => b.collected);
        return {
          ...c,
          containers: updatedContainers,
          status: c.status === 'completed' ? 'completed' : anyCollected ? 'in_transit' : 'ready',
          startedAt: c.startedAt || (anyCollected ? new Date().toISOString() : undefined),
        };
      })
    );
  }, []);

  // Single Location Stop click handler: toggles only the specific stopId inside contractId
  const handleToggleLocationStop = useCallback((contractId: string, stopId: string) => {
    setContracts((prev) =>
      prev.map((c) => (c.id === contractId ? toggleLocationStop(c, stopId) : c))
    );
  }, []);

  // Direct location toggle by location name across all contracts
  const handleToggleLocationByName = useCallback((
    locationName: string,
    type: 'pickup' | 'destination',
    desiredCompleted?: boolean
  ) => {
    setContracts((prev) => toggleLocationAcrossContracts(prev, locationName, type, desiredCompleted));
  }, []);

  // Partial delivery at a destination based on currently collected pickup SCU
  const handlePartialDeliverLocation = useCallback((locationName: string) => {
    setContracts((prev) => applyPartialDeliveryAtLocation(prev, locationName));
  }, []);

  // Collect All Boxes in a contract
  const handleCollectAll = useCallback((contractId: string) => {
    const nowIso = new Date().toISOString();
    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== contractId) return c;
        const updatedPayloads = c.payloads.map((p) => ({
          ...p,
          pickups: (p.pickups || []).map((pick) => ({ ...pick, completed: true })),
        }));
        return {
          ...c,
          payloads: updatedPayloads,
          containers: c.containers.map((b) => ({ ...b, collected: true })),
          status: 'in_transit',
          startedAt: c.startedAt || nowIso,
        };
      })
    );
  }, []);

  // Reset all boxes in a contract
  const handleResetBoxes = useCallback((contractId: string) => {
    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== contractId) return c;
        const updatedPayloads = c.payloads.map((p) => ({
          ...p,
          pickups: (p.pickups || []).map((pick) => ({ ...pick, completed: false })),
          destinations: (p.destinations || []).map((d) => ({ ...d, completed: false })),
        }));
        return {
          ...c,
          payloads: updatedPayloads,
          containers: c.containers.map((b) => ({ ...b, collected: false })),
          status: 'ready',
          startedAt: undefined,
          completedAt: undefined,
          completionDurationSec: undefined,
          batchId: undefined,
        };
      })
    );
  }, []);

  // Undo completed contract: returns contract to in_transit
  const handleUndoContract = useCallback((contractId: string) => {
    setContracts((prev) =>
      prev.map((c) => {
        if (c.id !== contractId) return c;
        const updatedPayloads = c.payloads.map((p) => ({
          ...p,
          destinations: (p.destinations || []).map((d) => ({ ...d, completed: false })),
        }));
        return {
          ...c,
          payloads: updatedPayloads,
          containers: c.containers.map((b) => ({ ...b, collected: true })),
          status: 'in_transit',
          completedAt: undefined,
          completionDurationSec: undefined,
          batchId: undefined,
        };
      })
    );
  }, []);

  // Clear all completed contracts from history
  const handleClearHistory = useCallback(() => {
    setContracts((prev) => prev.filter((c) => c.status !== 'completed'));
  }, []);

  // Clear all contracts from manifest
  const handleClearAllContracts = useCallback(() => {
    setContracts([]);
  }, []);

  // Toggle In Truck
  const handleToggleTruck = useCallback((contractId: string) => {
    setContracts((prev) =>
      prev.map((c) => (c.id === contractId ? { ...c, inTruck: !c.inTruck } : c))
    );
  }, []);

  // Save new or edited contract
  const handleSaveContract = useCallback((contract: HaulingContract) => {
    setContracts((prev) => {
      const exists = prev.some((c) => c.id === contract.id);
      if (exists) {
        return prev.map((c) => (c.id === contract.id ? contract : c));
      }
      return [contract, ...prev];
    });
    if (contract.gameLogMissionId) {
      markGameLogDraftAdded(contract.gameLogMissionId);
    }
    setCommunityCount((c) => c + 1);
  }, [markGameLogDraftAdded]);

  // Delete contract
  const handleDeleteContract = useCallback((contractId: string) => {
    setContracts((prev) => prev.filter((c) => c.id !== contractId));
  }, []);

  const handleEditContract = useCallback((contract: HaulingContract) => {
    setActiveGameLogDraft(null);
    setContractToEdit(contract);
    setIsModalOpen(true);
  }, []);

  const handleOpenNewModal = useCallback(() => {
    setActiveGameLogDraft(null);
    setContractToEdit(null);
    setIsModalOpen(true);
  }, []);

  const handleAcceptGameLogDraft = useCallback((draft: GameLogDraft) => {
    setContractToEdit(null);
    setActiveGameLogDraft(draft);
    setIsModalOpen(true);
  }, []);

  const handleOpenPlotOnNavMap = useCallback((contract?: HaulingContract) => {
    if (contract) {
      setContracts((prev) =>
        prev.map((c) => (c.id === contract.id ? { ...c, inTruck: true } : c))
      );
      setTargetContractForPlot(contract);
    } else {
      setTargetContractForPlot(null);
    }
    setIsSelectLocationOpen(true);
  }, []);

  const handlePlotAllOnNavMap = useCallback(() => {
    setContracts((prev) =>
      prev.map((c) => (c.status !== 'completed' ? { ...c, inTruck: true } : c))
    );
    setTargetContractForPlot(null);
    setIsSelectLocationOpen(true);
  }, []);

  const handleSelectLocation = useCallback(
    (locationName: string) => {
      setCurrentShipLocation(locationName);
      persistShowLocation(null);
      if (targetContractForPlot) {
        setContracts((prev) =>
          prev.map((c) => (c.id === targetContractForPlot.id ? { ...c, inTruck: true } : c))
        );
      }
      setActiveTab('map');
    },
    [targetContractForPlot, persistShowLocation]
  );

  const handleSelectShowLocation = useCallback(
    (coord: ShowLocationCoord) => {
      persistShowLocation(coord);
      if (coord.nearestBodyName) {
        setCurrentShipLocation(coord.nearestBodyName);
      }
      if (targetContractForPlot) {
        setContracts((prev) =>
          prev.map((c) => (c.id === targetContractForPlot.id ? { ...c, inTruck: true } : c))
        );
      }
      setActiveTab('map');
    },
    [targetContractForPlot, persistShowLocation]
  );

  const handleGoToShipTab = useCallback(() => setActiveTab('ship'), []);
  const handleGoToMapTab = useCallback(() => setActiveTab('map'), []);
  const handleOpenSelectLocation = useCallback(() => setIsSelectLocationOpen(true), []);
  const handleOpenFeedback = useCallback(() => setIsFeedbackOpen(true), []);
  const handleOpenGameLogModal = useCallback(() => setIsGameLogModalOpen(true), []);
  const handleOpenTelemetryBridgeModal = useCallback(() => setIsTelemetryBridgeModalOpen(true), []);

  const truckCount = useMemo(
    () => contracts.filter((c) => c.inTruck && c.status !== 'completed').length,
    [contracts]
  );

  // Finalize completed contracts: stamps batchId, completion timestamp, elapsed duration, and clears ship
  const handleFinalizeCompletedRoute = useCallback((contractIds: string[], durationSec?: number) => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const batchId = `batch-${nowMs}`;
    const timerElapsed = durationSec ?? getStoredNavTimerElapsedSec();
    const timerStartIso = getStoredNavTimerStartIso();

    setContracts((prev) => {
      const remainingOnTruck = prev.some(
        (c) => !contractIds.includes(c.id) && c.inTruck && c.status !== 'completed'
      );
      if (!remainingOnTruck && durationSec === undefined) {
        resetStoredNavTimer();
      }

      return prev.map((c) => {
        if (!contractIds.includes(c.id)) return c;
        const effectiveStart = c.startedAt || timerStartIso || c.createdAt;
        const fallbackSec = effectiveStart
          ? Math.max(1, Math.round((nowMs - new Date(effectiveStart).getTime()) / 1000))
          : 0;
        const resolvedDuration =
          timerElapsed !== undefined && (durationSec !== undefined || c.inTruck)
            ? timerElapsed
            : fallbackSec;

        return {
          ...c,
          status: 'completed',
          inTruck: false,
          startedAt: effectiveStart,
          completedAt: nowIso,
          completionDurationSec: resolvedDuration,
          batchId,
        };
      });
    });
  }, []);

  const handleSetActiveTab = useCallback(
    (tab: AppTab) => {
      if (tab === 'trading') return;
      setActiveTab(tab);
    },
    []
  );

  const handleExportBackup = useCallback(() => {
    let customShips: unknown[] = [];
    let customPlacements: Record<string, unknown> = {};
    try {
      const shipsRaw = localStorage.getItem('yx_custom_ships_v1');
      if (shipsRaw) customShips = JSON.parse(shipsRaw);
      const placementsRaw = localStorage.getItem('yx_ship_crate_placements_v1');
      if (placementsRaw) customPlacements = JSON.parse(placementsRaw);
    } catch {
      // Ignore malformed optional storage keys during export
    }

    const payload = {
      app: 'YX Hauling Assistant',
      version: 1,
      exportedAt: new Date().toISOString(),
      selectedShipId,
      contracts,
      customShips,
      customPlacements,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yx-hauling-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [contracts, selectedShipId]);

  const handleImportBackup = useCallback(
    (rawJson: string): { ok: boolean; count?: number; error?: string } => {
      try {
        const parsed = JSON.parse(rawJson);
        const importedContracts: unknown[] = Array.isArray(parsed)
          ? parsed
          : parsed && Array.isArray(parsed.contracts)
          ? parsed.contracts
          : null;

        if (!importedContracts) {
          return { ok: false, error: 'Invalid backup format: missing contracts array.' };
        }

        const validContracts = importedContracts.filter(
          (c): c is HaulingContract =>
            Boolean(
              c &&
                typeof c === 'object' &&
                typeof (c as HaulingContract).id === 'string' &&
                typeof (c as HaulingContract).name === 'string' &&
                Array.isArray((c as HaulingContract).payloads) &&
                Array.isArray((c as HaulingContract).containers)
            )
        );

        if (validContracts.length === 0 && importedContracts.length > 0) {
          return { ok: false, error: 'Backup contains no valid hauling contract entries.' };
        }

        setContracts(validContracts);

        if (parsed && !Array.isArray(parsed)) {
          if (Array.isArray(parsed.customShips)) {
            localStorage.setItem('yx_custom_ships_v1', JSON.stringify(parsed.customShips));
            invalidateTelemetryShipCache();
          }
          if (parsed.customPlacements && typeof parsed.customPlacements === 'object') {
            localStorage.setItem(
              'yx_ship_crate_placements_v1',
              JSON.stringify(parsed.customPlacements)
            );
          }
          if (typeof parsed.selectedShipId === 'string' && parsed.selectedShipId.trim()) {
            handleSelectShipId(parsed.selectedShipId);
          }
        }

        return { ok: true, count: validContracts.length };
      } catch {
        return { ok: false, error: 'Failed to parse JSON backup file.' };
      }
    },
    [handleSelectShipId]
  );

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#12161b] text-[#e4e7eb] font-sans">
      {/* Sidebar Navigation */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={handleSetActiveTab}
        shipCount={truckCount}
        onOpenFeedback={handleOpenFeedback}
        lang={lang}
        setLang={setLang}
      />

      {/* Main Viewport Workspace */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-[#12161b]">
        <div className="w-full max-w-[1480px] mx-auto pb-16">
          {activeTab === 'hauling' && (
            <HaulingView
              contracts={contracts}
              onToggleBox={handleToggleBox}
              onToggleLocationStop={handleToggleLocationStop}
              onCollectAll={handleCollectAll}
              onResetBoxes={handleResetBoxes}
              onToggleTruck={handleToggleTruck}
              onEditContract={handleEditContract}
              onDeleteContract={handleDeleteContract}
              onUndoContract={handleUndoContract}
              onClearHistory={handleClearHistory}
              onClearAllContracts={handleClearAllContracts}
              onOpenNewContractModal={handleOpenNewModal}
              onGoToTruckTab={handleGoToShipTab}
              onPlotOnNavMap={handleOpenPlotOnNavMap}
              onPlotAllOnNavMap={handlePlotAllOnNavMap}
              onCompleteContracts={handleFinalizeCompletedRoute}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              gameLogTelemetry={gameLogTelemetry}
              pendingGameLogDrafts={pendingPromptDrafts}
              onOpenGameLogModal={handleOpenGameLogModal}
              onAcceptGameLogDraft={handleAcceptGameLogDraft}
              onDismissGameLogDraft={dismissGameLogPrompt}
              onDismissAllGameLogDrafts={dismissAllGameLogPrompts}
              telemetryBridgeState={bridgeState}
              onOpenTelemetryBridgeModal={handleOpenTelemetryBridgeModal}
              activeSyncMode={activeSyncMode}
              selectedShip={selectedShip}
              communityCount={communityCount}
            />
          )}

          <Suspense fallback={<TabFallback />}>
            {activeTab === 'map' && (
              <NavMap
                contracts={contracts}
                onRemoveFromTruck={handleToggleTruck}
                truckCount={truckCount}
                currentShipLocation={currentShipLocation}
                onOpenSelectLocation={handleOpenSelectLocation}
                onSelectLocation={handleSelectLocation}
                onToggleLocationStop={handleToggleLocationStop}
                onToggleLocationByName={handleToggleLocationByName}
                onPartialDeliverLocation={handlePartialDeliverLocation}
                onFinalizeCompletedRoute={handleFinalizeCompletedRoute}
                selectedShip={selectedShip}
                selectedShipId={selectedShipId}
                onSelectShipId={handleSelectShipId}
                routeOptMode={routeOptMode}
                onChangeRouteOptMode={handleChangeRouteOptMode}
                showLocationCoord={showLocationCoord}
                calibratedLegs={calibratedLegs}
                liveQuantumTravel={bridgeState.quantumTravel}
              />
            )}

            {activeTab === 'ship' && (
              <ShipView
                contracts={contracts}
                onRemoveFromShip={handleToggleTruck}
                onGoToNavMap={handleGoToMapTab}
                selectedShipId={selectedShipId}
                onSelectShipId={handleSelectShipId}
              />
            )}

            {activeTab === 'guide' && <GuideView />}

            {activeTab === 'changelogs' && <ChangelogsView />}
          </Suspense>
        </div>
      </main>

      {/* Lazy-mounted Modals (only mounted when open to save DOM & listener overhead) */}
      <Suspense fallback={null}>
        {isModalOpen && (
          <NewContractModal
            isOpen={isModalOpen}
            onClose={() => {
              setIsModalOpen(false);
              setContractToEdit(null);
              setActiveGameLogDraft(null);
            }}
            onSubmit={handleSaveContract}
            contractToEdit={contractToEdit}
            gameLogDraft={activeGameLogDraft}
            availableGameLogDrafts={availableGameLogDrafts}
            telemetryContract={bridgeState.trackedContract}
            bridgeSystem={bridgeState.currentSystem}
            selectedShip={selectedShip}
            existingContracts={contracts}
          />
        )}

        {isGameLogModalOpen && (
          <GameLogSyncModal
            isOpen={isGameLogModalOpen}
            onClose={handleCloseGameLogModal}
            isLiveApiSupported={isLiveApiSupported}
            liveBlockReason={liveBlockReason}
            telemetry={gameLogTelemetry}
            availableDrafts={availableGameLogDrafts}
            onConnectLive={connectLiveLog}
            onLoadSnapshot={loadSnapshotFile}
            onDisconnect={disconnectLog}
            onSelectDraftToAdd={handleAcceptGameLogDraft}
          />
        )}

        {isTelemetryBridgeModalOpen && (
          <TelemetryBridgeModal
            isOpen={isTelemetryBridgeModalOpen}
            onClose={() => setIsTelemetryBridgeModalOpen(false)}
            bridgeState={bridgeState}
            calibratedLegCount={Object.keys(calibratedLegs).length}
            onConnect={connectBridge}
            onDisconnect={disconnectBridge}
            onResetSessionEarnings={resetSessionEarnings}
          />
        )}

        {isSelectLocationOpen && (
          <SelectLocationModal
            isOpen={isSelectLocationOpen}
            onClose={() => setIsSelectLocationOpen(false)}
            onSelectLocation={handleSelectLocation}
            onSelectShowLocation={handleSelectShowLocation}
            contract={targetContractForPlot}
            currentLocation={currentShipLocation}
            currentShowLocation={showLocationCoord}
            preferredSystem={bridgeState.currentSystem || gameLogTelemetry.currentSystem}
          />
        )}

        {isFeedbackOpen && (
          <FeedbackModal
            isOpen={isFeedbackOpen}
            onClose={() => setIsFeedbackOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
}
