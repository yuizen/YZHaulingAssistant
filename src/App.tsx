import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { HaulingContract } from './types';
import { calculateContainerBreakdown, toggleLocationStop, toggleLocationAcrossContracts } from './utils/cargoMath';
import { Sidebar, AppTab } from './components/Sidebar';
import { HaulingView } from './components/HaulingView';
import { NavMap } from './components/NavMap';
import { ShipView } from './components/ShipView';
import { GuideView } from './components/GuideView';
import { ChangelogsView } from './components/ChangelogsView';
import { NewContractModal } from './components/NewContractModal';
import { FeedbackModal } from './components/FeedbackModal';
import { SelectLocationModal } from './components/SelectLocationModal';
import { getStoredNavTimerElapsedSec, getStoredNavTimerStartIso, resetStoredNavTimer } from './components/RouteMissionTimer';

import { SHIPS_PRESETS } from './data/shipsData';

const STORAGE_KEY = 'helm_sc_cargo_contracts_v3';
const SELECTED_SHIP_KEY = 'yx_selected_ship_id';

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
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [lang, setLang] = useState('EN');
  const [communityCount, setCommunityCount] = useState(2);

  // Active Selected Ship State
  const [selectedShipId, setSelectedShipId] = useState<string>(() => {
    try {
      return localStorage.getItem(SELECTED_SHIP_KEY) || 'c2-hercules';
    } catch {
      return 'c2-hercules';
    }
  });

  const selectedShip = SHIPS_PRESETS.find((s) => s.id === selectedShipId) || SHIPS_PRESETS[0];

  const handleSelectShipId = (id: string) => {
    setSelectedShipId(id);
    try {
      localStorage.setItem(SELECTED_SHIP_KEY, id);
    } catch (e) {
      console.warn('Failed to persist selected ship', e);
    }
  };

  // Player's Current Ship Location and Route Optimization Modal
  const [currentShipLocation, setCurrentShipLocation] = useState<string>('Starlight Service Station');
  const [isSelectLocationOpen, setIsSelectLocationOpen] = useState(false);
  const [targetContractForPlot, setTargetContractForPlot] = useState<HaulingContract | null>(null);

  // Sync to local storage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(contracts));
    } catch (e) {
      console.error('Failed to save to localStorage', e);
    }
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
    setCommunityCount((c) => c + 1);
  }, []);

  // Delete contract
  const handleDeleteContract = useCallback((contractId: string) => {
    setContracts((prev) => prev.filter((c) => c.id !== contractId));
  }, []);

  const handleEditContract = useCallback((contract: HaulingContract) => {
    setContractToEdit(contract);
    setIsModalOpen(true);
  }, []);

  const handleOpenNewModal = () => {
    setContractToEdit(null);
    setIsModalOpen(true);
  };

  // User requested:
  // "In Hauling, when you click plot on nav map if individual it automatically adds the contract to the ship if not yet added."
  const handleOpenPlotOnNavMap = (contract?: HaulingContract) => {
    if (contract) {
      setContracts((prev) =>
        prev.map((c) => (c.id === contract.id ? { ...c, inTruck: true } : c))
      );
      setTargetContractForPlot(contract);
    } else {
      setTargetContractForPlot(null);
    }
    setIsSelectLocationOpen(true);
  };

  // User requested:
  // "Change the PLOT ON NAV MAP on top on the right side of ADD CONTRACT into PLOT ALL ON NAV MAP this button automatically adds all contracts to the ship if not yet added."
  const handlePlotAllOnNavMap = () => {
    setContracts((prev) =>
      prev.map((c) => (c.status !== 'completed' ? { ...c, inTruck: true } : c))
    );
    setTargetContractForPlot(null);
    setIsSelectLocationOpen(true);
  };

  const handleSelectLocation = (locationName: string) => {
    setCurrentShipLocation(locationName);
    if (targetContractForPlot) {
      setContracts((prev) =>
        prev.map((c) => (c.id === targetContractForPlot.id ? { ...c, inTruck: true } : c))
      );
    }
    setActiveTab('map');
  };

  const handleViewLocationOnMap = (locationName: string) => {
    setCurrentShipLocation(locationName);
    setActiveTab('map');
  };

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

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#040812] text-slate-100 font-sans">
      {/* Sidebar Navigation */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={handleSetActiveTab}
        shipCount={truckCount}
        onOpenFeedback={() => setIsFeedbackOpen(true)}
        lang={lang}
        setLang={setLang}
      />

      {/* Main Viewport Workspace - Balanced ergonomic width for wide & standard monitors */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-gradient-to-b from-[#090f1d] to-[#060913]">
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
              onGoToTruckTab={() => setActiveTab('ship')}
              onPlotOnNavMap={handleOpenPlotOnNavMap}
              onPlotAllOnNavMap={handlePlotAllOnNavMap}
              onCompleteContracts={handleFinalizeCompletedRoute}
              selectedShip={selectedShip}
              communityCount={communityCount}
            />
          )}

          {activeTab === 'trading' && (
            <div className="bg-[#09101d] border border-[#16253c] rounded-2xl p-8 text-center space-y-2 font-mono">
              <span className="inline-block text-[10px] px-2.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-700/40 font-bold uppercase tracking-wider">
                PENDING MODULE
              </span>
              <h2 className="font-scifi text-lg font-bold text-white uppercase tracking-wider pt-1">
                COMMODITY TRADING TELEMETRY
              </h2>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                The Trading module is currently pending and will be enabled in a future update.
              </p>
            </div>
          )}

          {activeTab === 'map' && (
            <NavMap
              contracts={contracts}
              onRemoveFromTruck={handleToggleTruck}
              truckCount={truckCount}
              currentShipLocation={currentShipLocation}
              onOpenSelectLocation={() => setIsSelectLocationOpen(true)}
              onSelectLocation={handleSelectLocation}
              onToggleLocationStop={handleToggleLocationStop}
              onToggleLocationByName={handleToggleLocationByName}
              onFinalizeCompletedRoute={handleFinalizeCompletedRoute}
            />
          )}

          {activeTab === 'ship' && (
            <ShipView
              contracts={contracts}
              onRemoveFromShip={handleToggleTruck}
              onGoToNavMap={() => setActiveTab('map')}
              selectedShipId={selectedShipId}
              onSelectShipId={handleSelectShipId}
            />
          )}

          {activeTab === 'guide' && <GuideView />}

          {activeTab === 'changelogs' && <ChangelogsView />}
        </div>
      </main>

      {/* New / Edit Contract Modal with OCR */}
      <NewContractModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setContractToEdit(null);
        }}
        onSubmit={handleSaveContract}
        contractToEdit={contractToEdit}
        selectedShip={selectedShip}
        existingContracts={contracts}
      />

      {/* Select Current Location for Route Optimization Modal */}
      <SelectLocationModal
        isOpen={isSelectLocationOpen}
        onClose={() => setIsSelectLocationOpen(false)}
        onSelectLocation={handleSelectLocation}
        contract={targetContractForPlot}
        currentLocation={currentShipLocation}
      />

      {/* Feedback Modal */}
      <FeedbackModal
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
      />
    </div>
  );
}
