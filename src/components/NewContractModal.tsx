import React, { useState, useEffect, useRef, useMemo } from 'react';
import { HaulingContract, CargoPayload, LocationStop, ShipPreset, SystemName, GameLogDraft, ContractFusionSummary, TelemetryTrackedContract } from '../types';
import { COMMODITIES_LIST, LOCATIONS_LIST, getCargoElevatorType, getCargoElevatorLabel, getCargoElevatorTooltip, findLocationEntry } from '../data/commoditiesData';
import { getShipHaulingCapacity, getShipVaultCapacity, getShipManualOnlyCapacity } from '../data/shipsData';
import { calculateContainerBreakdown } from '../utils/cargoMath';
import { findMatchingGameLogDraft } from '../utils/gameLogParser';
import { cleanBridgeTitle, fuseInitialContractForm, fuseOcrWithSources, getContractShortId, matchBridgeToGameLogDraft } from '../utils/contractFusion';
import type { ParsedContractOCR } from '../utils/tesseractOcr';
import { X, Camera, Upload, Plus, Trash2, Check, Search, Sparkles, MapPin, Divide, Lock, Unlock, FileText, AlertTriangle, ChevronDown, ChevronUp, Radio, PlugZap, RefreshCw } from 'lucide-react';

interface NewContractModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (contract: HaulingContract) => void;
  contractToEdit?: HaulingContract | null;
  gameLogDraft?: GameLogDraft | null;
  availableGameLogDrafts?: GameLogDraft[];
  telemetryContract?: TelemetryTrackedContract | null;
  bridgeSystem?: SystemName;
  selectedShip?: ShipPreset;
  existingContracts?: HaulingContract[];
}

interface TempLocationSlot {
  id: string;
  location: string;
  scu: number | '';
  commodity?: string;
}

export const NewContractModal: React.FC<NewContractModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  contractToEdit,
  gameLogDraft,
  availableGameLogDrafts,
  telemetryContract,
  bridgeSystem,
  selectedShip,
  existingContracts,
}) => {
  const [name, setName] = useState('');
  const [payout, setPayout] = useState<number | ''>('');
  const [maxBox, setMaxBox] = useState<number>(8);
  const [commodity, setCommodity] = useState('Carbon');
  const [totalSCUInput, setTotalSCUInput] = useState<number | ''>('');

  // Per-location commodity toggle (user requested)
  // Checkbox: "All locations share the same commodity"
  const [sameCommodityForAll, setSameCommodityForAll] = useState(true);

  // Multiple pickup locations
  const [pickups, setPickups] = useState<TempLocationSlot[]>([
    { id: 'pickup-1', location: '', scu: '', commodity: 'Carbon' },
  ]);

  // Multiple destination locations
  const [destinations, setDestinations] = useState<TempLocationSlot[]>([
    { id: 'dest-1', location: '', scu: '', commodity: 'Carbon' },
  ]);

  // Dropdown Autocomplete states
  const [isCommodityDropdownOpen, setIsCommodityDropdownOpen] = useState(false);
  const [commodityFilter, setCommodityFilter] = useState('');

  // Dropdown for individual location slot commodities
  const [activeCommodityDropdown, setActiveCommodityDropdown] = useState<{
    type: 'pickup' | 'destination';
    id: string;
  } | null>(null);
  const [slotCommodityFilter, setSlotCommodityFilter] = useState('');

  // Location Autocomplete states
  const [activeLocationDropdown, setActiveLocationDropdown] = useState<{
    type: 'pickup' | 'destination';
    id: string;
  } | null>(null);
  const [locationFilter, setLocationFilter] = useState('');

  // OCR scanning state (client-side Tesseract.js)
  const [isScanning, setIsScanning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<number>(0);
  const [ocrLog, setOcrLog] = useState<string | null>(null);
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [ocrWarnings, setOcrWarnings] = useState<string[]>([]);
  const [ocrRawText, setOcrRawText] = useState<string | null>(null);
  const [showRawOcr, setShowRawOcr] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [activeGameLogDraft, setActiveGameLogDraft] = useState<GameLogDraft | null>(null);
  const [fusionSummary, setFusionSummary] = useState<ContractFusionSummary | null>(null);
  const [matchedTelemetryId, setMatchedTelemetryId] = useState<string | undefined>(undefined);
  const [fusedGiverName, setFusedGiverName] = useState<string | undefined>(undefined);
  const [fusedEndsAtUnixMs, setFusedEndsAtUnixMs] = useState<number | undefined>(undefined);
  const [payoutSource, setPayoutSource] = useState<'manual' | 'ocr' | 'bridge' | null>(null);
  const initSessionKeyRef = useRef<string | null>(null);
  const lastOcrParsedRef = useRef<ParsedContractOCR | null>(null);
  const didRunOcrRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const modalContentRef = useRef<HTMLDivElement>(null);

  // Ship cargo capacity overload warning states
  const [showOverloadWarning, setShowOverloadWarning] = useState(false);
  const [hasConfirmedOverload, setHasConfirmedOverload] = useState(false);

  useEffect(() => {
    setShowOverloadWarning(false);
    setHasConfirmedOverload(false);
  }, [isOpen, contractToEdit]);

  // Helper to evenly divide total SCU across an array of slots
  const distributeSCU = (total: number, slots: TempLocationSlot[]): TempLocationSlot[] => {
    if (slots.length === 0 || total <= 0) return slots;
    const base = Math.floor(total / slots.length);
    const remainder = total % slots.length;

    return slots.map((slot, index) => ({
      ...slot,
      scu: base + (index < remainder ? 1 : 0),
    }));
  };

  // Close dropdowns when clicking anywhere outside of them
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-dropdown="true"]') && !target.closest('[data-dropdown-trigger="true"]')) {
        setIsCommodityDropdownOpen(false);
        setActiveCommodityDropdown(null);
        setActiveLocationDropdown(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen]);

  // Helper to apply unified Bridge + Game.log fusion on open or explicit user Re-sync
  const applyLiveFusionToForm = (preserveUserPayout: boolean, forceUseBridge = false) => {
    const fused = fuseInitialContractForm({
      bridgeContract: telemetryContract,
      bridgeSystem,
      gameLogDraft,
      availableGameLogDrafts,
      existingContracts,
      excludeContractId: contractToEdit?.id,
      forceUseBridge,
    });
    const ts = Date.now();
    setName(fused.name);
    if (!preserveUserPayout) {
      setPayout(fused.payout);
      setPayoutSource(typeof fused.payout === 'number' && fused.payout > 0 ? 'bridge' : null);
    }
    setMaxBox(8);
    setCommodity(fused.commodity);
    setSameCommodityForAll(true);
    setTotalSCUInput(fused.totalSCU);
    setPickups(
      fused.pickups.map((p, idx) => ({
        id: `pickup-${idx}-${ts}`,
        location: p.location,
        scu: p.scu,
        commodity: p.commodity,
      }))
    );
    setDestinations(
      fused.destinations.map((d, idx) => ({
        id: `dest-${idx}-${ts}`,
        location: d.location,
        scu: d.scu,
        commodity: d.commodity,
      }))
    );
    setActiveGameLogDraft(fused.matchedGameLogDraft);
    setFusionSummary(fused.fusionSummary);
    setMatchedTelemetryId(fused.telemetryContractId);
    setFusedGiverName(fused.giverName);
    setFusedEndsAtUnixMs(fused.endsAtUnixMs);
  };

  // Initialize form ONCE per open session — never reset while typing when live telemetry ticks arrive
  useEffect(() => {
    if (!isOpen) {
      initSessionKeyRef.current = null;
      lastOcrParsedRef.current = null;
      if (didRunOcrRef.current) {
        didRunOcrRef.current = false;
        void import('../utils/tesseractOcr')
          .then((m) => m.terminateBackgroundWorker())
          .catch(() => {});
      }
      return;
    }

    const sessionKey = contractToEdit
      ? `edit:${contractToEdit.id}`
      : gameLogDraft
      ? `draft:${gameLogDraft.missionId}`
      : 'new';

    if (initSessionKeyRef.current === sessionKey) {
      return;
    }
    initSessionKeyRef.current = sessionKey;

    if (contractToEdit) {
      setName(contractToEdit.name);
      setPayout(contractToEdit.payout);
      setPayoutSource('manual');
      setMaxBox(contractToEdit.maxBox);

      const firstPayload = contractToEdit.payloads[0];
      const initialCommodity = firstPayload?.commodity || 'Carbon';
      setCommodity(initialCommodity);
      setTotalSCUInput(firstPayload?.qtySCU || '');

      if (firstPayload?.pickups && firstPayload.pickups.length > 0) {
        setPickups(
          firstPayload.pickups.map((p) => ({
            id: p.id,
            location: p.location,
            scu: p.scu,
            commodity: p.commodity || initialCommodity,
          }))
        );
      } else if (firstPayload?.origin) {
        setPickups([{ id: 'p-1', location: firstPayload.origin, scu: firstPayload.qtySCU, commodity: initialCommodity }]);
      } else {
        setPickups([{ id: 'pickup-1', location: '', scu: '', commodity: initialCommodity }]);
      }

      if (firstPayload?.destinations && firstPayload.destinations.length > 0) {
        setDestinations(
          firstPayload.destinations.map((d) => ({
            id: d.id,
            location: d.location,
            scu: d.scu,
            commodity: d.commodity || initialCommodity,
          }))
        );
      } else if (firstPayload?.destination) {
        setDestinations([{ id: 'd-1', location: firstPayload.destination, scu: firstPayload.qtySCU, commodity: initialCommodity }]);
      } else {
        setDestinations([{ id: 'dest-1', location: '', scu: '', commodity: initialCommodity }]);
      }

      // Check if any slot has a differing commodity
      const allSlots = [
        ...(firstPayload?.pickups || []),
        ...(firstPayload?.destinations || []),
      ];
      const hasDifferent = allSlots.some(
        (s) => s.commodity && s.commodity !== initialCommodity
      );
      setSameCommodityForAll(!hasDifferent);
      setActiveGameLogDraft(null);
      setFusionSummary(null);
      setMatchedTelemetryId(contractToEdit.telemetryContractId);
      setFusedGiverName(contractToEdit.giverName);
      setFusedEndsAtUnixMs(contractToEdit.endsAtUnixMs ?? undefined);
    } else {
      lastOcrParsedRef.current = null;
      applyLiveFusionToForm(false);
    }
    setOcrLog(null);
    setOcrConfidence(null);
    setOcrWarnings([]);
    setOcrRawText(null);
    setShowRawOcr(false);
    setIsDragActive(false);
    setIsCommodityDropdownOpen(false);
    setActiveCommodityDropdown(null);
    setActiveLocationDropdown(null);
    // Intentionally exclude live telemetryContract/availableGameLogDrafts/bridgeSystem so 1-2Hz ticks never overwrite user edits
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, contractToEdit?.id, gameLogDraft?.missionId]);

  // Always-fresh ref so Ctrl+V paste and async Tesseract completion never read stale closures
  const handleImageProcessRef = useRef<((imageSource: File | string, sampleVariant?: 'multi-pickup' | 'multi-dropoff') => Promise<void>) | null>(null);
  const liveCtxRef = useRef({
    telemetryContract,
    activeGameLogDraft,
    gameLogDraft,
    availableGameLogDrafts,
    name,
    payout,
    payoutSource,
    commodity,
    totalSCUInput,
    pickups,
    destinations,
    existingContracts,
    contractToEditId: contractToEdit?.id,
  });
  liveCtxRef.current = {
    telemetryContract,
    activeGameLogDraft,
    gameLogDraft,
    availableGameLogDrafts,
    name,
    payout,
    payoutSource,
    commodity,
    totalSCUInput,
    pickups,
    destinations,
    existingContracts,
    contractToEditId: contractToEdit?.id,
  };

  // Global paste handler (Ctrl+V) when modal is open — always calls latest handler via ref
  useEffect(() => {
    if (!isOpen) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const blob = items[i].getAsFile();
          if (blob) {
            void handleImageProcessRef.current?.(blob);
            break;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen]);

  // Client-Side OCR Execution using in-browser local Tesseract.js Worker
  const handleImageProcess = async (imageSource: File | string, sampleVariant?: 'multi-pickup' | 'multi-dropoff') => {
    setIsScanning(true);
    setOcrProgress(5);
    setOcrConfidence(null);
    setOcrWarnings([]);
    setOcrRawText(null);
    setShowRawOcr(false);
    setOcrLog('Preprocessing mobiGlas image & initializing local OCR worker...');

    try {
      didRunOcrRef.current = true;
      const { runClientSideOCR } = await import('../utils/tesseractOcr');
      const parsed = await runClientSideOCR(imageSource, (progress, status) => {
        setOcrProgress(progress);
        setOcrLog(status);
      });
      lastOcrParsedRef.current = parsed;

      // Read FRESH live state AFTER async OCR finishes so nothing is ever stale
      const ctx = liveCtxRef.current;
      const draftsPool = ctx.availableGameLogDrafts || [];
      const liveBridge = ctx.telemetryContract;
      const matchedDraft =
        ctx.activeGameLogDraft ||
        ctx.gameLogDraft ||
        matchBridgeToGameLogDraft(liveBridge, draftsPool) ||
        (draftsPool.length > 0 ? findMatchingGameLogDraft(parsed, draftsPool) : null);

      const { merged, fusionSummary: nextSummary } = fuseOcrWithSources({
        ocr: parsed,
        bridgeContract: liveBridge,
        gameLogDraft: matchedDraft,
        existingContracts: ctx.existingContracts,
        excludeContractId: ctx.contractToEditId,
      });

      const usedBridge = nextSummary.mode === 'both' || nextSummary.mode === 'bridge';
      const hasBridgeOrLog = Boolean(
        (usedBridge && liveBridge && (liveBridge.title || liveBridge.currentObjectiveText || liveBridge.giverName || liveBridge.contractId)) ||
          matchedDraft
      );

      // Enforce strict priority: active Bridge > Game.log > Existing non-empty form value > OCR
      const hasExistingName = ctx.name.trim().length > 0;
      const finalName =
        (usedBridge && liveBridge?.title && liveBridge.title.trim()) || (matchedDraft?.name && matchedDraft.name.trim())
          ? merged.name
          : hasExistingName
          ? ctx.name
          : merged.name;

      const hasBridgePayout = Boolean(usedBridge && liveBridge?.payout && liveBridge.payout > 0);
      const hasManualPayout = ctx.payoutSource === 'manual' && typeof ctx.payout === 'number' && ctx.payout > 0;
      const finalPayout = hasBridgePayout
        ? liveBridge!.payout!
        : hasManualPayout
        ? (ctx.payout as number)
        : merged.payout;
      const nextPayoutSource: 'bridge' | 'manual' | 'ocr' | null = hasBridgePayout
        ? 'bridge'
        : hasManualPayout
        ? 'manual'
        : finalPayout > 0
        ? 'ocr'
        : null;

      // Preserve existing user-entered total SCU when neither Bridge nor Game.log supplied one
      const finalTotalSCU =
        merged.totalSCU > 0
          ? merged.totalSCU
          : typeof ctx.totalSCUInput === 'number' && ctx.totalSCUInput > 0
          ? ctx.totalSCUInput
          : 0;

      // Update fusion chips if an existing non-empty name was kept over OCR
      const finalSummary =
        !hasBridgeOrLog && hasExistingName
          ? {
              ...nextSummary,
              filledFromOcr: nextSummary.filledFromOcr.filter((item) => item !== 'Title'),
            }
          : nextSummary;

      setActiveGameLogDraft(matchedDraft);
      setFusionSummary(finalSummary);
      if (usedBridge) {
        if (liveBridge?.contractId) setMatchedTelemetryId(liveBridge.contractId);
        if (liveBridge?.giverName) setFusedGiverName(liveBridge.giverName);
        if (liveBridge?.endsAtUnixMs) setFusedEndsAtUnixMs(liveBridge.endsAtUnixMs);
      } else {
        setMatchedTelemetryId(undefined);
        setFusedGiverName(undefined);
        setFusedEndsAtUnixMs(undefined);
      }

      applyScannedContractData({
        ...merged,
        name: finalName,
        payout: finalPayout,
        totalSCU: finalTotalSCU,
      });
      setPayoutSource(nextPayoutSource);

      const scuLabel = finalTotalSCU > 0 ? `${finalTotalSCU} SCU` : 'SCU unverified';
      const payoutLabel = finalPayout > 0 ? `${finalPayout.toLocaleString()} aUEC` : 'payout unverified';
      const modeLabel =
        finalSummary.mode === 'both'
          ? 'Bridge + Game.log + OCR'
          : finalSummary.mode === 'bridge'
          ? 'Bridge + OCR'
          : finalSummary.mode === 'gamelog'
          ? 'Game.log + OCR'
          : 'Local OCR Complete';
      setOcrLog(`${modeLabel}: ${finalName} (${scuLabel} · ${payoutLabel})`);

      setIsScanning(false);
      setOcrProgress(100);
      setOcrConfidence(parsed.confidence);
      setOcrWarnings(parsed.warnings || []);
      setOcrRawText(parsed.rawText || null);
    } catch (err: any) {
      console.warn('Client-side OCR error:', err);
      if (sampleVariant) {
        runFallbackOcr(sampleVariant);
      } else {
        setIsScanning(false);
        setOcrProgress(0);
        setOcrConfidence(null);
        setOcrWarnings([
          'Failed to scan image. Try cropping closer to the mobiGlas contract window or paste a sharper screenshot.',
        ]);
        setOcrLog('Scan failed — existing form fields kept intact.');
      }
    }
  };
  handleImageProcessRef.current = handleImageProcess;

  const handleUseScreenshotContract = () => {
    const parsed = lastOcrParsedRef.current;
    if (!parsed) return;
    setActiveGameLogDraft(null);
    setMatchedTelemetryId(undefined);
    setFusedGiverName(undefined);
    setFusedEndsAtUnixMs(undefined);
    setFusionSummary({
      mode: 'ocr',
      keptFromBridge: [],
      keptFromGameLog: [],
      filledFromOcr: [
        parsed.name ? 'Title' : '',
        parsed.payout > 0 ? 'Payout' : '',
        parsed.commodity ? 'Commodity' : '',
        parsed.totalSCU > 0 ? 'Total SCU' : '',
        parsed.pickups.length > 0 ? 'Pickups' : '',
        parsed.destinations.length > 0 ? 'Dropoffs' : '',
      ].filter(Boolean),
    });
    applyScannedContractData(parsed);
    setPayoutSource(parsed.payout > 0 ? 'ocr' : null);
    setOcrLog(
      `Switched to Screenshot Contract: ${parsed.name} (${parsed.totalSCU > 0 ? `${parsed.totalSCU} SCU` : 'SCU unverified'} · ${parsed.payout > 0 ? `${parsed.payout.toLocaleString()} aUEC` : 'payout unverified'})`
    );
  };

  const runFallbackOcr = (sampleVariant?: 'multi-pickup' | 'multi-dropoff') => {
    setOcrProgress(40);
    setTimeout(() => {
      setOcrProgress(80);
      setOcrLog('Partitioning sections, extracting manifests, and reading waypoints...');
    }, 300);

    setTimeout(() => {
      setIsScanning(false);
      setOcrProgress(100);
      setOcrConfidence(98);
      setOcrWarnings([]);

      if (sampleVariant === 'multi-dropoff') {
        // Screenshot 2: Multi-destination distribution from Ruin Station (112 SCU Waste)
        applyScannedContractData({
          name: 'Member | Stellar Medium Haul | from Ruin Station',
          payout: 745250,
          maxBox: 8,
          commodity: 'Waste',
          totalSCU: 112,
          system: 'Pyro',
          pickups: [
            { location: 'Ruin Station', scu: 112, commodity: 'Waste' },
          ],
          destinations: [
            { location: 'Gaslight', scu: 19, commodity: 'Waste' },
            { location: "Rod's Fuel 'N Supplies", scu: 44, commodity: 'Waste' },
            { location: 'Dudley & Daughters', scu: 49, commodity: 'Waste' },
          ],
        });
        setOcrLog('Sample Loaded: Member | Stellar Medium Haul | from Ruin Station (112 SCU · 3 Dropoffs)');
      } else {
        // Screenshot 1: Multi-pickup collection to Ruin Station (281 SCU Carbon)
        applyScannedContractData({
          name: 'Member | Stellar Medium Haul | to Ruin Station',
          payout: 745250,
          maxBox: 8,
          commodity: 'Carbon',
          totalSCU: 281,
          system: 'Pyro',
          pickups: [
            { location: 'Starlight Service Station', scu: 94, commodity: 'Carbon' },
            { location: 'Gaslight', scu: 94, commodity: 'Carbon' },
            { location: 'Orbituary', scu: 93, commodity: 'Carbon' },
          ],
          destinations: [
            { location: 'Ruin Station', scu: 281, commodity: 'Carbon' },
          ],
        });
        setOcrLog('Sample Loaded: Member | Stellar Medium Haul | to Ruin Station (281 SCU · 3 Pickups)');
      }
    }, 600);
  };

  const applyScannedContractData = (data: {
    name: string;
    payout: number;
    maxBox: number;
    commodity: string;
    totalSCU: number;
    system?: string;
    pickups: { location: string; scu: number; commodity?: string }[];
    destinations: { location: string; scu: number; commodity?: string }[];
  }) => {
    setName(data.name || 'Hauling Contract');
    setPayout(data.payout > 0 ? data.payout : '');
    setMaxBox(data.maxBox || 8);
    setCommodity(data.commodity || 'Carbon');
    setTotalSCUInput(data.totalSCU > 0 ? data.totalSCU : '');

    // Check if all commodities across pickups and destinations are identical
    const allCommodities = [
      ...data.pickups.map((p) => p.commodity || data.commodity || 'Carbon'),
      ...data.destinations.map((d) => d.commodity || data.commodity || 'Carbon'),
    ];
    const allSame =
      allCommodities.length === 0 ||
      allCommodities.every((c) => c.toLowerCase() === allCommodities[0].toLowerCase());
    setSameCommodityForAll(allSame);

    // Sequential loop mapping for Pickups
    if (data.pickups && data.pickups.length > 0) {
      setPickups(
        data.pickups.map((p, idx) => ({
          id: `pickup-${idx}-${Date.now()}`,
          location: p.location,
          scu: p.scu > 0 ? p.scu : '',
          commodity: p.commodity || data.commodity || 'Carbon',
        }))
      );
    } else {
      setPickups([
        { id: `pickup-1-${Date.now()}`, location: '', scu: '', commodity: data.commodity || 'Carbon' },
      ]);
    }

    // Sequential loop mapping for Destinations
    if (data.destinations && data.destinations.length > 0) {
      setDestinations(
        data.destinations.map((d, idx) => ({
          id: `dest-${idx}-${Date.now()}`,
          location: d.location,
          scu: d.scu > 0 ? d.scu : '',
          commodity: d.commodity || data.commodity || 'Carbon',
        }))
      );
    } else {
      setDestinations([
        { id: `dest-1-${Date.now()}`, location: '', scu: '', commodity: data.commodity || 'Carbon' },
      ]);
    }
  };

  // When Total SCU Input changes, automatically divide across multiple pickups and deliveries
  const handleTotalSCUChange = (val: number | '') => {
    setTotalSCUInput(val);
    if (typeof val === 'number' && val > 0) {
      setPickups((prev) => (prev.length === 1 ? [{ ...prev[0], scu: val }] : distributeSCU(val, prev)));
      setDestinations((prev) => (prev.length === 1 ? [{ ...prev[0], scu: val }] : distributeSCU(val, prev)));
    }
  };

  // Auto-Divide Action
  const handleAutoDivide = () => {
    const total = typeof totalSCUInput === 'number' ? totalSCUInput : 0;
    if (total > 0) {
      setPickups((prev) => distributeSCU(total, prev));
      setDestinations((prev) => distributeSCU(total, prev));
    }
  };

  // Main commodity change handler: updates all slots if sameCommodityForAll is true
  const handleMainCommodityChange = (newVal: string) => {
    setCommodity(newVal);
    if (sameCommodityForAll) {
      setPickups((prev) => prev.map((p) => ({ ...p, commodity: newVal })));
      setDestinations((prev) => prev.map((d) => ({ ...d, commodity: newVal })));
    }
  };

  // Add Pickup Location slot
  const handleAddPickup = () => {
    setPickups((prev) => {
      const newSlot: TempLocationSlot = {
        id: `pickup-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        location: '',
        scu: '',
        commodity: sameCommodityForAll ? commodity : 'Carbon',
      };
      const updated: TempLocationSlot[] = [...prev, newSlot];
      if (typeof totalSCUInput === 'number' && totalSCUInput > 0) {
        return distributeSCU(totalSCUInput, updated);
      }
      return updated;
    });
  };

  const handleRemovePickup = (id: string) => {
    if (pickups.length <= 1) return;
    setPickups((prev) => {
      const updated = prev.filter((p) => p.id !== id);
      const sum = updated.reduce((s, p) => s + (Number(p.scu) || 0), 0);
      if (sum > 0) {
        setTotalSCUInput(sum);
        setDestinations((prevDests) => (prevDests.length === 1 ? [{ ...prevDests[0], scu: sum }] : prevDests));
      }
      return updated;
    });
  };

  const handlePickupChange = (id: string, field: 'location' | 'scu' | 'commodity', value: any) => {
    setPickups((prev) => {
      const updated = prev.map((p) => (p.id === id ? { ...p, [field]: value } : p));
      if (field === 'scu') {
        const sum = updated.reduce((s, p) => s + (Number(p.scu) || 0), 0);
        if (sum > 0) {
          setTotalSCUInput(sum);
          // If there is a single pickup and multiple destinations, divide sum across destinations!
          if (updated.length === 1) {
            setDestinations((prevDests) =>
              prevDests.length === 1 ? [{ ...prevDests[0], scu: sum }] : distributeSCU(sum, prevDests)
            );
          } else {
            // Multiple pickups: if there is a single destination, automatically sync its SCU to the sum of pickups!
            setDestinations((prevDests) => {
              if (prevDests.length === 1) {
                return [{ ...prevDests[0], scu: sum }];
              }
              return prevDests;
            });
          }
        }
      }
      return updated;
    });
  };

  // Add Destination slot
  const handleAddDestination = () => {
    setDestinations((prev) => {
      const newSlot: TempLocationSlot = {
        id: `dest-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        location: '',
        scu: '',
        commodity: sameCommodityForAll ? commodity : 'Carbon',
      };
      const updated: TempLocationSlot[] = [...prev, newSlot];
      if (typeof totalSCUInput === 'number' && totalSCUInput > 0) {
        return distributeSCU(totalSCUInput, updated);
      }
      return updated;
    });
  };

  const handleRemoveDestination = (id: string) => {
    if (destinations.length <= 1) return;
    setDestinations((prev) => {
      const updated = prev.filter((d) => d.id !== id);
      const sum = updated.reduce((s, d) => s + (Number(d.scu) || 0), 0);
      if (sum > 0) {
        setTotalSCUInput(sum);
        setPickups((prevPicks) => (prevPicks.length === 1 ? [{ ...prevPicks[0], scu: sum }] : prevPicks));
      }
      return updated;
    });
  };

  const handleDestinationChange = (id: string, field: 'location' | 'scu' | 'commodity', value: any) => {
    setDestinations((prev) => {
      const updated = prev.map((d) => (d.id === id ? { ...d, [field]: value } : d));
      if (field === 'scu') {
        const sum = updated.reduce((s, d) => s + (Number(d.scu) || 0), 0);
        if (sum > 0) {
          setTotalSCUInput(sum);
          // If there is a single destination and multiple pickups, divide sum across pickups!
          if (updated.length === 1) {
            setPickups((prevPicks) =>
              prevPicks.length === 1 ? [{ ...prevPicks[0], scu: sum }] : distributeSCU(sum, prevPicks)
            );
          } else {
            // Multiple destinations: if there is a single pickup, automatically sync its SCU to the sum of destinations!
            setPickups((prevPicks) => {
              if (prevPicks.length === 1) {
                return [{ ...prevPicks[0], scu: sum }];
              }
              return prevPicks;
            });
          }
        }
      }
      return updated;
    });
  };

  // Compute effective total SCU
  const sumPickupSCU = pickups.reduce((sum, p) => sum + (Number(p.scu) || 0), 0);
  const sumDestSCU = destinations.reduce((sum, d) => sum + (Number(d.scu) || 0), 0);
  const effectiveTotalSCU =
    typeof totalSCUInput === 'number' && totalSCUInput > 0
      ? totalSCUInput
      : sumPickupSCU > 0
      ? sumPickupSCU
      : sumDestSCU > 0
      ? sumDestSCU
      : 1;

  // Cargo Grid calculations against selected ship (memoized across form keystrokes)
  const otherContractsSCU = useMemo(
    () =>
      (existingContracts || [])
        .filter((c) => c.status !== 'completed' && c.id !== contractToEdit?.id)
        .reduce((sum, c) => sum + c.payloads.reduce((pSum, p) => pSum + p.qtySCU, 0), 0),
    [existingContracts, contractToEdit?.id]
  );
  const haulableShipCapacity = selectedShip ? getShipHaulingCapacity(selectedShip) : 0;
  const secureVaultCapacity = selectedShip ? getShipVaultCapacity(selectedShip) : 0;
  const manualOnlyCapacity = selectedShip ? getShipManualOnlyCapacity(selectedShip) : 0;
  const totalCargoWithThisContract = otherContractsSCU + effectiveTotalSCU;
  const isExceedingGridLimit = selectedShip ? totalCargoWithThisContract > haulableShipCapacity : false;
  const capacityPercent = selectedShip && haulableShipCapacity > 0
    ? Math.round((totalCargoWithThisContract / haulableShipCapacity) * 100)
    : 0;

  useEffect(() => {
    if (!isExceedingGridLimit) {
      setShowOverloadWarning(false);
      setHasConfirmedOverload(false);
    }
  }, [effectiveTotalSCU, isExceedingGridLimit]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // User requested: "Also when adding contracts if total SCU of all contracts exceeds the cargo capacity of selected ship on map create a warning after clicking Save Contract."
    if (isExceedingGridLimit && !hasConfirmedOverload) {
      setShowOverloadWarning(true);
      setHasConfirmedOverload(true);
      return;
    }

    const finalPayout = typeof payout === 'number' ? payout : 0;
    const finalTotalSCU = effectiveTotalSCU;
    const generatedContainers = calculateContainerBreakdown(finalTotalSCU, maxBox);

    const formattedPickups: LocationStop[] = pickups.map((p) => ({
      id: p.id,
      location: p.location.trim() || 'Unknown Origin',
      scu: Number(p.scu) || Math.round(finalTotalSCU / pickups.length),
      completed: false,
      commodity: sameCommodityForAll ? commodity : (p.commodity || commodity || 'Carbon'),
    }));

    const formattedDestinations: LocationStop[] = destinations.map((d) => ({
      id: d.id,
      location: d.location.trim() || 'Unknown Destination',
      scu: Number(d.scu) || Math.round(finalTotalSCU / destinations.length),
      completed: false,
      commodity: sameCommodityForAll ? commodity : (d.commodity || commodity || 'Carbon'),
    }));

    const primaryOrigin = formattedPickups.map((p) => p.location).join(' + ');
    const primaryDestination = formattedDestinations.map((d) => d.location).join(' + ');

    // Primary commodity label
    const primaryCommodityLabel = sameCommodityForAll
      ? commodity.trim() || 'Carbon'
      : Array.from(new Set([...formattedPickups.map((p) => p.commodity), ...formattedDestinations.map((d) => d.commodity)])).join(', ') || 'Mixed Cargo';

    const payload: CargoPayload = {
      id: `payload-${Date.now()}`,
      commodity: primaryCommodityLabel,
      qtySCU: finalTotalSCU,
      pickups: formattedPickups,
      destinations: formattedDestinations,
      origin: primaryOrigin,
      destination: primaryDestination,
    };

    const newContract: HaulingContract = {
      id: contractToEdit ? contractToEdit.id : `contract-${Date.now()}`,
      name: name.trim() || 'Hauling Contract',
      payout: finalPayout,
      maxBox: Number(maxBox) || 8,
      status: contractToEdit ? contractToEdit.status : 'ready',
      payloads: [payload],
      containers:
        contractToEdit && contractToEdit.containers.length === generatedContainers.length
          ? contractToEdit.containers
          : generatedContainers,
      inTruck: contractToEdit ? contractToEdit.inTruck : false,
      system: (() => {
        const votes: Record<SystemName, number> = { Pyro: 0, Stanton: 0, Nyx: 0 };
        for (const stop of [...formattedPickups, ...formattedDestinations]) {
          const entry = findLocationEntry(stop.location);
          if (entry?.system) votes[entry.system] += 1;
        }
        if (votes.Stanton > votes.Pyro && votes.Stanton >= votes.Nyx) return 'Stanton';
        if (votes.Nyx > votes.Pyro && votes.Nyx > votes.Stanton) return 'Nyx';
        if (votes.Pyro > 0) return 'Pyro';
        const combined = (primaryOrigin + primaryDestination).toLowerCase();
        if (combined.includes('nyx') || combined.includes('levski')) return 'Nyx';
        if (combined.includes('stanton') || combined.includes('crusader') || combined.includes('hurston')) return 'Stanton';
        return 'Pyro';
      })(),
      createdAt: contractToEdit ? contractToEdit.createdAt : new Date().toISOString(),
      gameLogMissionId: contractToEdit?.gameLogMissionId || activeGameLogDraft?.missionId,
      gameLogContractKey: contractToEdit?.gameLogContractKey || activeGameLogDraft?.contractKey,
      telemetryContractId: contractToEdit?.telemetryContractId || matchedTelemetryId || telemetryContract?.contractId,
      giverName: contractToEdit?.giverName || fusedGiverName || telemetryContract?.giverName,
      endsAtUnixMs: contractToEdit?.endsAtUnixMs ?? fusedEndsAtUnixMs ?? telemetryContract?.endsAtUnixMs ?? undefined,
    };

    onSubmit(newContract);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div
        ref={modalContentRef}
        className="relative w-full max-w-2xl bg-[#191f26] border border-[#2c3540] rounded-2xl shadow-2xl p-6 text-slate-200 my-8"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#2c3540]">
          <div>
            <h2 className="font-scifi text-xl font-bold tracking-wider text-[#d98a2b] flex items-center gap-2">
              {contractToEdit ? 'EDIT CONTRACT' : 'ADD CONTRACT'}
            </h2>
            <p className="text-[11px] font-mono text-slate-400 mt-0.5">
              STAR CITIZEN HAULING MISSION MANAGER · ALPHA 3.24 / 4.0
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#212831] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4 mt-4">
          {/* Unified Bridge / Game.log / OCR Fusion Banner */}
          {(activeGameLogDraft || telemetryContract || (fusionSummary && fusionSummary.mode !== 'ocr')) && (
            <div className={`p-3 rounded-xl border text-xs font-mono space-y-1.5 ${
              fusionSummary?.mode === 'both'
                ? 'bg-cyan-950/30 border-cyan-500/45'
                : fusionSummary?.mode === 'bridge'
                ? 'bg-teal-950/30 border-teal-500/40'
                : 'bg-emerald-950/30 border-emerald-500/40'
            }`}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className={`font-bold flex items-center gap-1.5 ${
                  fusionSummary?.mode === 'both'
                    ? 'text-cyan-300'
                    : fusionSummary?.mode === 'bridge'
                    ? 'text-teal-300'
                    : 'text-emerald-300'
                }`}>
                  {fusionSummary?.mode === 'bridge' ? (
                    <PlugZap className="w-3.5 h-3.5 text-teal-400" />
                  ) : (
                    <Radio className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span>
                    {fusionSummary?.mode === 'both'
                      ? 'BRIDGE + GAME.LOG FUSED (BRIDGE > LOG > OCR)'
                      : fusionSummary?.mode === 'bridge'
                      ? 'PRE-FILLED FROM BRIDGE TELEMETRY'
                      : fusionSummary?.mode === 'gamelog'
                      ? 'PRE-FILLED FROM GAME.LOG'
                      : 'LIVE BRIDGE TELEMETRY AVAILABLE'}
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  {(bridgeSystem || activeGameLogDraft?.system) && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[#191f26] border border-cyan-500/30 text-amber-300">
                      {bridgeSystem || activeGameLogDraft?.system}
                    </span>
                  )}
                  {!contractToEdit && (
                    <button
                      type="button"
                      onClick={() => applyLiveFusionToForm(payoutSource === 'manual')}
                      title="Pull latest Bridge telemetry & Game.log details without losing manual payout"
                      className="text-[10px] px-2 py-0.5 rounded bg-[#191f26] hover:bg-[#2c3540] border border-teal-500/40 text-teal-200 flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      <span>Re-sync Live</span>
                    </button>
                  )}
                </div>
              </div>

              {telemetryContract && (telemetryContract.title || telemetryContract.giverName || telemetryContract.currentObjectiveText || telemetryContract.objectivesTotal) && (
                <div className="text-[10px] text-slate-300 bg-[#151a20]/70 border border-teal-500/25 rounded-lg px-2.5 py-1.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-teal-300 font-semibold truncate">
                      {telemetryContract.giverName || 'Tracked Contract'}
                    </span>
                    <span className="flex items-center gap-2 text-slate-400">
                      {typeof telemetryContract.objectivesTotal === 'number' && telemetryContract.objectivesTotal > 0 && (
                        <span>
                          Obj {telemetryContract.objectivesCompleted ?? 0}/{telemetryContract.objectivesTotal}
                        </span>
                      )}
                      {telemetryContract.endsAtUnixMs && telemetryContract.endsAtUnixMs > Date.now() && (
                        <span className="text-amber-300">
                          {Math.max(1, Math.round((telemetryContract.endsAtUnixMs - Date.now()) / 60000))}m left
                        </span>
                      )}
                    </span>
                  </div>
                  {telemetryContract.title && (
                    <div className="text-slate-200 truncate" title={cleanBridgeTitle(telemetryContract.title)}>
                      Tracked: {cleanBridgeTitle(telemetryContract.title)}
                      {telemetryContract.contractId && (
                        <span className="ml-1.5 text-[9px] text-teal-300/90 bg-[#212831] border border-teal-500/30 px-1 py-0.2 rounded">
                          #{getContractShortId(telemetryContract.contractId)}
                        </span>
                      )}
                    </div>
                  )}
                  {telemetryContract.currentObjectiveText ? (
                    <div className="text-slate-400 truncate" title={telemetryContract.currentObjectiveText}>
                      {telemetryContract.currentObjectiveText}
                    </div>
                  ) : (
                    <div className="text-slate-500 italic">
                      No active HUD objective text sent by game yet (current_objective unset)
                    </div>
                  )}
                </div>
              )}

              {fusionSummary?.bridgeIgnoredReason && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[10px] bg-amber-950/45 border border-amber-500/50 rounded-lg px-2.5 py-2 text-amber-200">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      {fusionSummary.bridgeIgnoredReason === 'already_saved' ? (
                        <>
                          Bridge is tracking an already-saved contract{' '}
                          <strong className="text-white">
                            {fusionSummary.ignoredSavedContractName || fusionSummary.ignoredBridgeTitle || 'in manifest'}
                          </strong>
                          . Ignored to avoid duplicating it.
                        </>
                      ) : (
                        <>
                          Bridge is tracking a different contract{' '}
                          <strong className="text-white">
                            {fusionSummary.ignoredBridgeTitle || fusionSummary.ignoredBridgeDestination}
                          </strong>
                          . Ignored so it won&apos;t mix destinations with this Game.log contract.
                        </>
                      )}
                    </span>
                  </div>
                  {!contractToEdit && telemetryContract && (
                    <button
                      type="button"
                      onClick={() => applyLiveFusionToForm(payoutSource === 'manual', true)}
                      className="shrink-0 px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-[#261d12] font-bold cursor-pointer transition-colors"
                    >
                      Use Bridge Anyway
                    </button>
                  )}
                </div>
              )}

              {fusionSummary?.bridgeMismatch && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[10px] bg-amber-950/45 border border-amber-500/50 rounded-lg px-2.5 py-2 text-amber-200">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      Contract mismatch: Bridge is tracking{' '}
                      <strong className="text-white">{fusionSummary.bridgeMismatch.bridgeDestination}</strong>
                      , but screenshot is{' '}
                      <strong className="text-amber-300">{fusionSummary.bridgeMismatch.ocrDestinations.join(', ')}</strong>.
                      Track the matching contract in-game or switch to the screenshot.
                    </span>
                  </div>
                  {lastOcrParsedRef.current && (
                    <button
                      type="button"
                      onClick={handleUseScreenshotContract}
                      className="shrink-0 px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-[#261d12] font-bold cursor-pointer transition-colors"
                    >
                      Use Screenshot Contract
                    </button>
                  )}
                </div>
              )}

              {fusionSummary && (fusionSummary.keptFromBridge.length > 0 || fusionSummary.keptFromGameLog.length > 0 || fusionSummary.filledFromOcr.length > 0) ? (
                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  {fusionSummary.keptFromBridge.length > 0 && (
                    <span className="px-2 py-0.5 rounded bg-teal-950/70 border border-teal-500/40 text-teal-200">
                      <strong className="text-teal-300">Bridge:</strong> {fusionSummary.keptFromBridge.join(' · ')}
                    </span>
                  )}
                  {fusionSummary.keptFromGameLog.length > 0 && (
                    <span className="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/40 text-emerald-200">
                      <strong className="text-emerald-300">Game.log:</strong> {fusionSummary.keptFromGameLog.join(' · ')}
                    </span>
                  )}
                  {fusionSummary.filledFromOcr.length > 0 && (
                    <span className="px-2 py-0.5 rounded bg-sky-950/70 border border-sky-500/40 text-sky-200">
                      <strong className="text-sky-300">OCR:</strong> {fusionSummary.filledFromOcr.join(' · ')}
                    </span>
                  )}
                </div>
              ) : (
                <div className="text-[11px] text-slate-400">
                  Tip: Live ticks won&apos;t overwrite your edits while this modal is open. Use <strong className="text-teal-300">Re-sync Live</strong> or scan a screenshot for missing payout/splits.
                </div>
              )}
            </div>
          )}

          {/* Top row: Name, Payout, Max Box */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-mono tracking-wider text-teal-400/90 uppercase mb-1.5 flex items-center gap-1">
                <span className="w-1 h-2.5 bg-teal-400 inline-block rounded-xs"></span>
                Contract Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#151a20] border border-[#2c3540] focus:border-teal-400 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:ring-1 focus:ring-teal-400/40"
                placeholder="e.g. Member | Stellar Medium Haul | to Ruin Station"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-mono tracking-wider text-teal-400/90 uppercase flex items-center gap-1">
                  <span className="w-1 h-2.5 bg-teal-400 inline-block rounded-xs"></span>
                  Payout (aUEC)
                </label>
                {payoutSource && (
                  <span
                    className={`text-[9px] font-mono px-1.5 py-0.2 rounded border uppercase ${
                      payoutSource === 'bridge'
                        ? 'text-teal-300 bg-teal-950/60 border-teal-500/40'
                        : payoutSource === 'ocr'
                        ? 'text-sky-300 bg-sky-950/60 border-sky-500/40'
                        : 'text-emerald-300 bg-emerald-950/60 border-emerald-500/40'
                    }`}
                  >
                    {payoutSource === 'bridge' ? 'Bridge' : payoutSource === 'ocr' ? 'OCR' : 'Manual'}
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={payout}
                  onChange={(e) => {
                    const v = e.target.value;
                    setPayout(v === '' ? '' : Number(v));
                    setPayoutSource(v === '' ? null : 'manual');
                  }}
                  className="w-full bg-[#151a20] border border-[#2c3540] focus:border-teal-400 rounded-lg pl-3 pr-8 py-2 text-sm text-[#d98a2b] placeholder:text-slate-600 placeholder:font-normal font-mono font-bold focus:outline-none focus:ring-1 focus:ring-teal-400/40"
                  placeholder="Enter payout..."
                />
                {payout !== '' && (
                  <button
                    type="button"
                    onClick={() => {
                      setPayout('');
                      setPayoutSource(null);
                    }}
                    title="Clear payout"
                    className="absolute right-2 top-2 p-0.5 rounded text-slate-500 hover:text-white hover:bg-[#2c3540] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {payout === '' && (
                <span className="text-[9px] text-slate-500 font-mono block mt-1 leading-tight">
                  Optional · Not in SC 5.0 telemetry or Game.log (type or scan OCR)
                </span>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-mono tracking-wider text-teal-400/90 uppercase mb-1.5 flex items-center gap-1">
                <span className="w-1 h-2.5 bg-teal-400 inline-block rounded-xs"></span>
                Max SCU Crate
              </label>
              <select
                value={maxBox}
                onChange={(e) => setMaxBox(Number(e.target.value))}
                className="w-full bg-[#151a20] border border-[#2c3540] focus:border-teal-400 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:ring-1 focus:ring-teal-400/40"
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

          {/* OCR Scanner Section (Client-Side Tesseract.js v2 Pipeline) */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isScanning) setIsDragActive(true);
            }}
            onDragLeave={() => setIsDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragActive(false);
              if (isScanning) return;
              const droppedFile = e.dataTransfer.files?.[0];
              if (droppedFile && droppedFile.type.startsWith('image/')) {
                handleImageProcess(droppedFile);
              }
            }}
            className={`rounded-xl p-3.5 text-xs border border-dashed transition-colors ${
              isDragActive
                ? 'bg-teal-950/30 border-teal-400'
                : 'bg-[#191f26]/90 border-teal-500/30'
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
              <div className="flex items-center gap-2 text-teal-300 font-mono font-bold uppercase tracking-wider">
                <Camera className="w-4 h-4 text-teal-400" />
                <span>SCAN SCREENSHOT (LOCAL TESSERACT.JS OCR)</span>
              </div>
              <div className="flex items-center gap-1.5">
                {ocrConfidence !== null && !isScanning && (
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                      ocrConfidence >= 80
                        ? 'text-emerald-300 bg-emerald-950/60 border-emerald-700/50'
                        : ocrConfidence >= 60
                        ? 'text-amber-300 bg-amber-950/60 border-amber-700/50'
                        : 'text-red-300 bg-red-950/60 border-red-700/50'
                    }`}
                  >
                    {ocrConfidence}% CONFIDENCE
                  </span>
                )}
                <span className="text-[10px] font-mono text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/40">
                  100% Free · In-Browser
                </span>
              </div>
            </div>
            <p className="text-slate-400 font-mono leading-relaxed mb-2.5 text-[11px]">
              Capture your <strong className="text-teal-300">mobiGlas contract screen</strong> and <strong className="text-white">Ctrl+V</strong> paste, drag &amp; drop, or upload. Uses adaptive contrast inversion, 2-column layout splitting, Pass-2 numeric verification, and fuzzy VerseGuide station matching locally in your browser.
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleImageProcess(e.target.files[0]);
                    e.target.value = '';
                  }
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isScanning}
                className="px-3 py-1.5 rounded-lg bg-[#212831] hover:bg-[#2c3540] border border-teal-500/40 text-teal-300 font-mono font-semibold flex items-center gap-1.5 transition-colors cursor-pointer text-xs disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>UPLOAD IMAGE</span>
              </button>

              {/* Instant Test Buttons for both Star Citizen manifest variants */}
              <button
                type="button"
                onClick={() => handleImageProcess('./samples/multi-pickup.webp', 'multi-pickup')}
                disabled={isScanning}
                className="px-3 py-1.5 rounded-lg bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/40 text-teal-300 font-mono font-semibold flex items-center gap-1.5 transition-colors cursor-pointer text-xs disabled:opacity-50"
                title="Test Multi-Pickup Collection manifest (To Ruin Station · 281 SCU Carbon)"
              >
                <FileText className="w-3.5 h-3.5 text-teal-400" />
                <span>Multi-Pickup (To Ruin Station)</span>
              </button>

              <button
                type="button"
                onClick={() => handleImageProcess('./samples/multi-dropoff.webp', 'multi-dropoff')}
                disabled={isScanning}
                className="px-3 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/40 text-indigo-300 font-mono font-semibold flex items-center gap-1.5 transition-colors cursor-pointer text-xs disabled:opacity-50"
                title="Test Multi-Dropoff Distribution manifest (From Ruin Station · 112 SCU Waste across 3 Destinations)"
              >
                <FileText className="w-3.5 h-3.5 text-indigo-400" />
                <span>Multi-Dropoff (From Ruin Station)</span>
              </button>
            </div>

            {/* OCR Live Status feedback with Progress Bar */}
            {isScanning && (
              <div className="mt-2.5 p-3 rounded-lg bg-[#151a20] border border-teal-500/40 space-y-1.5 font-mono text-[11px]">
                <div className="flex items-center justify-between text-teal-300">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-teal-400 animate-spin" />
                    <span>{ocrLog || 'Processing local machine OCR...'}</span>
                  </span>
                  <span className="font-bold text-teal-200">{ocrProgress}%</span>
                </div>
                <div className="w-full bg-[#212831] rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-[#5b9bd5] h-1.5 rounded-full transition-all duration-300"
                    style={{ width: `${Math.max(5, ocrProgress)}%` }}
                  />
                </div>
              </div>
            )}
            {!isScanning && ocrLog && (
              <div className="mt-2.5 space-y-2">
                <div className="p-2 rounded-lg bg-teal-500/10 border border-teal-500/30 font-mono text-teal-300 text-[11px] flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Check className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                    <span className="truncate">{ocrLog}</span>
                  </span>
                  {ocrRawText && (
                    <button
                      type="button"
                      onClick={() => setShowRawOcr((v) => !v)}
                      className="text-[10px] px-2 py-0.5 rounded bg-[#191f26] border border-[#3b4654] text-slate-300 hover:text-white flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <span>{showRawOcr ? 'Hide Raw' : 'Raw Text'}</span>
                      {showRawOcr ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  )}
                </div>

                {ocrWarnings.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-amber-950/35 border border-amber-500/40 font-mono text-[11px] text-amber-200 space-y-1">
                    {ocrWarnings.map((w, i) => (
                      <div key={i} className="flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                {showRawOcr && ocrRawText && (
                  <pre className="p-2.5 rounded-lg bg-[#151a20] border border-[#2c3540] text-[10px] font-mono text-slate-400 max-h-36 overflow-y-auto whitespace-pre-wrap leading-relaxed">
                    {ocrRawText}
                  </pre>
                )}
              </div>
            )}
          </div>

          {/* Commodity and Total Volume Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Commodity with Checkbox & Autocomplete */}
            <div className="relative" data-dropdown="true">
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-mono tracking-wider text-teal-400/90 uppercase flex items-center gap-1">
                  <span className="w-1 h-2 bg-teal-400 inline-block rounded-xs"></span>
                  Primary Commodity
                </label>

                {/* User Requested: Checkbox for all locations sharing same commodities */}
                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sameCommodityForAll}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setSameCommodityForAll(checked);
                      if (checked) {
                        setPickups((prev) => prev.map((p) => ({ ...p, commodity })));
                        setDestinations((prev) => prev.map((d) => ({ ...d, commodity })));
                      }
                    }}
                    className="w-3.5 h-3.5 rounded border-[#2c3540] bg-[#151a20] text-teal-400 focus:ring-0 cursor-pointer"
                  />
                  <span className="text-[10px] font-mono text-slate-300 flex items-center gap-1">
                    {sameCommodityForAll ? <Lock className="w-2.5 h-2.5 text-teal-400" /> : <Unlock className="w-2.5 h-2.5 text-amber-400" />}
                    <span>Same for all locations</span>
                  </span>
                </label>
              </div>

              {/* Main Commodity Input */}
              <div className="relative" data-dropdown-trigger="true">
                <input
                  type="text"
                  value={commodity}
                  disabled={!sameCommodityForAll}
                  onFocus={() => {
                    if (sameCommodityForAll) {
                      setIsCommodityDropdownOpen(true);
                      setCommodityFilter(commodity);
                    }
                  }}
                  onChange={(e) => {
                    handleMainCommodityChange(e.target.value);
                    setCommodityFilter(e.target.value);
                    setIsCommodityDropdownOpen(true);
                  }}
                  className={`w-full border rounded-lg pl-8 pr-3 py-2 text-sm font-mono focus:outline-none transition-colors ${
                    sameCommodityForAll
                      ? 'bg-[#151a20] border-[#2c3540] focus:border-teal-400 text-white'
                      : 'bg-[#151a20] border-[#212831] text-slate-500 cursor-not-allowed opacity-80'
                  }`}
                  placeholder={sameCommodityForAll ? 'Select commodity...' : '(Per-location commodities enabled below)'}
                  required={sameCommodityForAll}
                />
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-3 pointer-events-none" />
              </div>

              {/* Autocomplete Dropdown for Main Commodity */}
              {isCommodityDropdownOpen && sameCommodityForAll && (
                <div
                  data-dropdown="true"
                  className="absolute top-full left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-[#151a20] border border-teal-500/40 rounded-lg shadow-2xl z-40 divide-y divide-[#212831]"
                >
                  <div className="p-2 border-b border-[#212831]">
                    <input
                      type="text"
                      value={commodityFilter}
                      onChange={(e) => setCommodityFilter(e.target.value)}
                      placeholder="filter commodities..."
                      className="w-full bg-[#191f26] px-2 py-1 text-xs text-teal-300 font-mono rounded border border-[#2c3540] focus:outline-none"
                      autoFocus
                    />
                  </div>
                  {COMMODITIES_LIST.filter((c) =>
                    c.toLowerCase().includes(commodityFilter.toLowerCase())
                  ).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        handleMainCommodityChange(c);
                        setIsCommodityDropdownOpen(false);
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs font-mono text-slate-200 hover:bg-[#212831] hover:text-teal-300 transition-colors cursor-pointer"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Total Volume (SCU) with Auto-Divide */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-mono tracking-wider text-teal-400/90 uppercase flex items-center gap-1">
                  <span className="w-1 h-2 bg-teal-400 inline-block rounded-xs"></span>
                  Total Volume (SCU)
                </label>
                {(pickups.length > 1 || destinations.length > 1) && (
                  <button
                    type="button"
                    onClick={handleAutoDivide}
                    className="text-[10px] font-mono text-teal-300 hover:text-white flex items-center gap-1 bg-teal-500/10 px-1.5 py-0.5 rounded border border-teal-500/30 transition-colors cursor-pointer"
                    title="Divide total SCU evenly across multiple pickup and destination slots"
                  >
                    <Divide className="w-3 h-3" />
                    <span>Auto-divide</span>
                  </button>
                )}
              </div>
              <input
                type="number"
                value={totalSCUInput}
                onChange={(e) =>
                  handleTotalSCUChange(e.target.value === '' ? '' : Number(e.target.value))
                }
                placeholder="Enter total SCU..."
                className="w-full bg-[#151a20] border border-[#2c3540] focus:border-teal-400 rounded-lg px-3 py-2 text-sm text-teal-300 placeholder:text-slate-600 placeholder:font-normal font-mono font-bold focus:outline-none"
                required
              />
              <span className="text-[10px] text-slate-500 font-mono block mt-0.5">
                Automatically divides across multiple locations below
              </span>
            </div>
          </div>

          {/* PICKUP LOCATIONS SECTION */}
          <div className="bg-[#151a20] border border-[#2c3540] rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-mono tracking-wider text-teal-400 font-bold uppercase flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-teal-400" />
                <span>Pickup Locations ({pickups.length})</span>
              </label>
              {sumPickupSCU > 0 && (
                <span className="text-[11px] font-mono text-teal-300 font-bold">
                  Allocated: {sumPickupSCU} SCU
                </span>
              )}
            </div>

            <div className="space-y-3">
              {pickups.map((pickup, idx) => (
                <div key={pickup.id} className="p-2.5 rounded-lg bg-[#191f26] border border-[#2c3540] space-y-2">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                    {/* Location selector (col-span-5) */}
                    <div className="md:col-span-5 relative" data-dropdown="true">
                      <label className="block text-[10px] font-mono text-slate-400 uppercase mb-0.5">
                        Pickup Location {pickups.length > 1 ? `#${idx + 1}` : ''}
                      </label>
                      <div className="relative" data-dropdown-trigger="true">
                        <input
                          type="text"
                          value={pickup.location}
                          onFocus={() => {
                            setActiveLocationDropdown({ type: 'pickup', id: pickup.id });
                            setLocationFilter(pickup.location);
                          }}
                          onChange={(e) => {
                            handlePickupChange(pickup.id, 'location', e.target.value);
                            setLocationFilter(e.target.value);
                            setActiveLocationDropdown({ type: 'pickup', id: pickup.id });
                          }}
                          className="w-full bg-[#151a20] border border-[#2c3540] focus:border-teal-400 rounded-lg pl-7 pr-3 py-1.5 text-xs text-white font-mono focus:outline-none"
                          placeholder="Select pickup station..."
                          required
                        />
                        <Search className="w-3 h-3 text-slate-500 absolute left-2 top-2.5 pointer-events-none" />
                      </div>

                      {/* Location Autocomplete Dropdown */}
                      {activeLocationDropdown?.type === 'pickup' && activeLocationDropdown.id === pickup.id && (
                        <div
                          data-dropdown="true"
                          className="absolute top-full left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-[#151a20] border border-teal-500/40 rounded-lg shadow-2xl z-40 divide-y divide-[#212831]"
                        >
                          {LOCATIONS_LIST.filter((l) =>
                            l.name.toLowerCase().includes(locationFilter.toLowerCase()) ||
                            (l.planet && l.planet.toLowerCase().includes(locationFilter.toLowerCase())) ||
                            l.system.toLowerCase().includes(locationFilter.toLowerCase())
                          ).map((loc) => (
                            <button
                              key={loc.name}
                              type="button"
                              onClick={() => {
                                handlePickupChange(pickup.id, 'location', loc.name);
                                setActiveLocationDropdown(null);
                              }}
                              className="w-full text-left px-3 py-2 text-xs font-mono text-slate-200 hover:bg-[#212831] hover:text-teal-300 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-white truncate flex items-center gap-1.5">
                                  <span>{loc.name}</span>
                                  {(() => {
                                    const elType = loc.cargoElevator || getCargoElevatorType(loc.name);
                                    return (
                                      <span
                                        title={getCargoElevatorTooltip(elType)}
                                        className={`text-[8px] px-1.5 py-0.2 rounded font-mono font-bold tracking-tight uppercase whitespace-nowrap shrink-0 ${
                                          elType === 'external'
                                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                            : 'bg-amber-950/60 text-amber-300 border border-amber-700/50'
                                        }`}
                                      >
                                        {getCargoElevatorLabel(elType, 'compact')}
                                      </span>
                                    );
                                  })()}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {loc.planet ? `${loc.planet} · ` : ''}{loc.system} · <span className="capitalize">{loc.type}</span>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                {loc.distanceGm !== undefined && (
                                  <div className="text-[10px] text-amber-300 font-bold">
                                    {loc.distanceGm} GM
                                  </div>
                                )}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Commodity field: editable or inherited (col-span-4) */}
                    <div className="md:col-span-4 relative" data-dropdown="true">
                      <label className="block text-[10px] font-mono text-slate-400 uppercase mb-0.5 flex items-center justify-between">
                        <span>Commodity</span>
                        {sameCommodityForAll && (
                          <span className="text-[9px] text-teal-400">Inherited</span>
                        )}
                      </label>
                      {sameCommodityForAll ? (
                        <input
                          type="text"
                          readOnly
                          value={commodity || 'Carbon'}
                          className="w-full bg-[#151a20]/60 border border-[#212831] text-slate-400 rounded-lg px-2.5 py-1.5 text-xs font-mono cursor-not-allowed opacity-80"
                        />
                      ) : (
                        <div className="relative" data-dropdown-trigger="true">
                          <input
                            type="text"
                            value={pickup.commodity || ''}
                            onFocus={() => {
                              setActiveCommodityDropdown({ type: 'pickup', id: pickup.id });
                              setSlotCommodityFilter(pickup.commodity || '');
                            }}
                            onChange={(e) => {
                              handlePickupChange(pickup.id, 'commodity', e.target.value);
                              setSlotCommodityFilter(e.target.value);
                              setActiveCommodityDropdown({ type: 'pickup', id: pickup.id });
                            }}
                            className="w-full bg-[#151a20] border border-[#2c3540] focus:border-teal-400 rounded-lg px-2.5 py-1.5 text-xs text-teal-300 font-mono focus:outline-none"
                            placeholder="Slot commodity..."
                            required
                          />

                          {/* Autocomplete for this slot */}
                          {activeCommodityDropdown?.type === 'pickup' && activeCommodityDropdown.id === pickup.id && (
                            <div
                              data-dropdown="true"
                              className="absolute top-full left-0 right-0 mt-1 max-h-40 overflow-y-auto bg-[#151a20] border border-teal-500/40 rounded-lg shadow-2xl z-40 divide-y divide-[#212831]"
                            >
                              {COMMODITIES_LIST.filter((c) =>
                                c.toLowerCase().includes(slotCommodityFilter.toLowerCase())
                              ).map((c) => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() => {
                                    handlePickupChange(pickup.id, 'commodity', c);
                                    setActiveCommodityDropdown(null);
                                  }}
                                  className="w-full text-left px-3 py-1.5 text-xs font-mono text-slate-200 hover:bg-[#212831] hover:text-teal-300 transition-colors cursor-pointer"
                                >
                                  {c}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Allocated SCU + Remove (col-span-3) */}
                    <div className="md:col-span-3 flex items-center gap-1.5">
                      <div className="flex-1">
                        <label className="block text-[10px] font-mono text-slate-400 uppercase mb-0.5">
                          SCU
                        </label>
                        <input
                          type="number"
                          value={pickup.scu}
                          onChange={(e) =>
                            handlePickupChange(
                              pickup.id,
                              'scu',
                              e.target.value === '' ? '' : Number(e.target.value)
                            )
                          }
                          className="w-full bg-[#151a20] border border-[#2c3540] focus:border-teal-400 rounded-lg px-2.5 py-1.5 text-xs text-teal-300 font-mono font-bold focus:outline-none"
                          placeholder="SCU..."
                          required
                        />
                      </div>

                      {pickups.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemovePickup(pickup.id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors mt-4 cursor-pointer"
                          title="Remove pickup location slot"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* "Add Pickup Location" button */}
            <button
              type="button"
              onClick={handleAddPickup}
              className="w-full py-1.5 rounded-lg border border-[#2c3540] hover:border-teal-500/50 bg-[#191f26] hover:bg-[#212831] text-xs font-mono text-teal-400 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Pickup Location</span>
            </button>
          </div>

          {/* DESTINATIONS SECTION */}
          <div className="bg-[#151a20] border border-[#2c3540] rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-mono tracking-wider text-purple-400 font-bold uppercase flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-purple-400" />
                <span>Destinations ({destinations.length})</span>
              </label>
              {sumDestSCU > 0 && (
                <span className="text-[11px] font-mono text-purple-300 font-bold">
                  Allocated: {sumDestSCU} SCU
                </span>
              )}
            </div>

            <div className="space-y-3">
              {destinations.map((dest, idx) => (
                <div key={dest.id} className="p-2.5 rounded-lg bg-[#191f26] border border-[#2c3540] space-y-2">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                    {/* Location selector (col-span-5) */}
                    <div className="md:col-span-5 relative" data-dropdown="true">
                      <label className="block text-[10px] font-mono text-slate-400 uppercase mb-0.5">
                        Destination {destinations.length > 1 ? `#${idx + 1}` : ''}
                      </label>
                      <div className="relative" data-dropdown-trigger="true">
                        <input
                          type="text"
                          value={dest.location}
                          onFocus={() => {
                            setActiveLocationDropdown({ type: 'destination', id: dest.id });
                            setLocationFilter(dest.location);
                          }}
                          onChange={(e) => {
                            handleDestinationChange(dest.id, 'location', e.target.value);
                            setLocationFilter(e.target.value);
                            setActiveLocationDropdown({ type: 'destination', id: dest.id });
                          }}
                          className="w-full bg-[#151a20] border border-[#2c3540] focus:border-teal-400 rounded-lg pl-7 pr-3 py-1.5 text-xs text-white font-mono focus:outline-none"
                          placeholder="Select destination station..."
                          required
                        />
                        <Search className="w-3 h-3 text-slate-500 absolute left-2 top-2.5 pointer-events-none" />
                      </div>

                      {/* Location Autocomplete Dropdown */}
                      {activeLocationDropdown?.type === 'destination' && activeLocationDropdown.id === dest.id && (
                        <div
                          data-dropdown="true"
                          className="absolute top-full left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-[#151a20] border border-teal-500/40 rounded-lg shadow-2xl z-40 divide-y divide-[#212831]"
                        >
                          {LOCATIONS_LIST.filter((l) =>
                            l.name.toLowerCase().includes(locationFilter.toLowerCase()) ||
                            (l.planet && l.planet.toLowerCase().includes(locationFilter.toLowerCase())) ||
                            l.system.toLowerCase().includes(locationFilter.toLowerCase())
                          ).map((loc) => (
                            <button
                              key={loc.name}
                              type="button"
                              onClick={() => {
                                handleDestinationChange(dest.id, 'location', loc.name);
                                setActiveLocationDropdown(null);
                              }}
                              className="w-full text-left px-3 py-2 text-xs font-mono text-slate-200 hover:bg-[#212831] hover:text-purple-300 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-white truncate flex items-center gap-1.5">
                                  <span>{loc.name}</span>
                                  {(() => {
                                    const elType = loc.cargoElevator || getCargoElevatorType(loc.name);
                                    return (
                                      <span
                                        title={getCargoElevatorTooltip(elType)}
                                        className={`text-[8px] px-1.5 py-0.2 rounded font-mono font-bold tracking-tight uppercase whitespace-nowrap shrink-0 ${
                                          elType === 'external'
                                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                            : 'bg-amber-950/60 text-amber-300 border border-amber-700/50'
                                        }`}
                                      >
                                        {getCargoElevatorLabel(elType, 'compact')}
                                      </span>
                                    );
                                  })()}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {loc.planet ? `${loc.planet} · ` : ''}{loc.system} · <span className="capitalize">{loc.type}</span>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                {loc.distanceGm !== undefined && (
                                  <div className="text-[10px] text-amber-300 font-bold">
                                    {loc.distanceGm} GM
                                  </div>
                                )}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Commodity field: editable or inherited (col-span-4) */}
                    <div className="md:col-span-4 relative" data-dropdown="true">
                      <label className="block text-[10px] font-mono text-slate-400 uppercase mb-0.5 flex items-center justify-between">
                        <span>Commodity</span>
                        {sameCommodityForAll && (
                          <span className="text-[9px] text-purple-400">Inherited</span>
                        )}
                      </label>
                      {sameCommodityForAll ? (
                        <input
                          type="text"
                          readOnly
                          value={commodity || 'Carbon'}
                          className="w-full bg-[#151a20]/60 border border-[#212831] text-slate-400 rounded-lg px-2.5 py-1.5 text-xs font-mono cursor-not-allowed opacity-80"
                        />
                      ) : (
                        <div className="relative" data-dropdown-trigger="true">
                          <input
                            type="text"
                            value={dest.commodity || ''}
                            onFocus={() => {
                              setActiveCommodityDropdown({ type: 'destination', id: dest.id });
                              setSlotCommodityFilter(dest.commodity || '');
                            }}
                            onChange={(e) => {
                              handleDestinationChange(dest.id, 'commodity', e.target.value);
                              setSlotCommodityFilter(e.target.value);
                              setActiveCommodityDropdown({ type: 'destination', id: dest.id });
                            }}
                            className="w-full bg-[#151a20] border border-[#2c3540] focus:border-teal-400 rounded-lg px-2.5 py-1.5 text-xs text-purple-300 font-mono focus:outline-none"
                            placeholder="Slot commodity..."
                            required
                          />

                          {/* Autocomplete for this slot */}
                          {activeCommodityDropdown?.type === 'destination' && activeCommodityDropdown.id === dest.id && (
                            <div
                              data-dropdown="true"
                              className="absolute top-full left-0 right-0 mt-1 max-h-40 overflow-y-auto bg-[#151a20] border border-teal-500/40 rounded-lg shadow-2xl z-40 divide-y divide-[#212831]"
                            >
                              {COMMODITIES_LIST.filter((c) =>
                                c.toLowerCase().includes(slotCommodityFilter.toLowerCase())
                              ).map((c) => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() => {
                                    handleDestinationChange(dest.id, 'commodity', c);
                                    setActiveCommodityDropdown(null);
                                  }}
                                  className="w-full text-left px-3 py-1.5 text-xs font-mono text-slate-200 hover:bg-[#212831] hover:text-purple-300 transition-colors cursor-pointer"
                                >
                                  {c}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Allocated SCU + Remove (col-span-3) */}
                    <div className="md:col-span-3 flex items-center gap-1.5">
                      <div className="flex-1">
                        <label className="block text-[10px] font-mono text-slate-400 uppercase mb-0.5">
                          SCU
                        </label>
                        <input
                          type="number"
                          value={dest.scu}
                          onChange={(e) =>
                            handleDestinationChange(
                              dest.id,
                              'scu',
                              e.target.value === '' ? '' : Number(e.target.value)
                            )
                          }
                          className="w-full bg-[#151a20] border border-[#2c3540] focus:border-teal-400 rounded-lg px-2.5 py-1.5 text-xs text-purple-300 font-mono font-bold focus:outline-none"
                          placeholder="SCU..."
                          required
                        />
                      </div>

                      {destinations.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveDestination(dest.id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors mt-4 cursor-pointer"
                          title="Remove destination slot"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* "Add Destination" button */}
            <button
              type="button"
              onClick={handleAddDestination}
              className="w-full py-1.5 rounded-lg border border-[#2c3540] hover:border-purple-500/50 bg-[#191f26] hover:bg-[#212831] text-xs font-mono text-purple-400 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Destination</span>
            </button>
          </div>

          {/* Capacity Overload Warning Banner matching Star Citizen / RSI Screenshot */}
          {(showOverloadWarning || isExceedingGridLimit) && selectedShip && (
            <div className="p-3.5 rounded-xl bg-[#2a1a16] border border-red-500/40 text-xs font-mono space-y-2.5">
              <div className="flex items-center justify-between text-slate-300">
                <span>
                  Haulable Grid: <strong className="text-white font-bold">{totalCargoWithThisContract}</strong> / {haulableShipCapacity} SCU
                  {(secureVaultCapacity > 0 || manualOnlyCapacity > 0) && (
                    <span className="text-[10px] text-amber-400/80 ml-1.5">
                      (
                      {manualOnlyCapacity > 0 ? `+${manualOnlyCapacity} SCU Manual-Only Elevators` : ''}
                      {manualOnlyCapacity > 0 && secureVaultCapacity > 0 ? ' · ' : ''}
                      {secureVaultCapacity > 0 ? `+${secureVaultCapacity} SCU Secure Vault` : ''}{' '}
                      excluded)
                    </span>
                  )}
                </span>
                <span className="text-red-400 font-bold font-mono">
                  {Math.max(100, capacityPercent)}% capacity
                </span>
              </div>

              {/* Solid Red Progress Bar */}
              <div className="w-full h-2 rounded-full bg-red-950/80 border border-red-500/30 overflow-hidden">
                <div
                  className="h-full bg-red-500 rounded-full"
                  style={{ width: '100%' }}
                />
              </div>

              {/* Warning Text with Icon */}
              <div className="flex items-center gap-2 text-red-400 text-xs font-mono leading-tight">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                <span>
                  Warning: Total cargo ({totalCargoWithThisContract} SCU) exceeds {selectedShip.name} haulable grid limit ({haulableShipCapacity} SCU)!
                </span>
              </div>
            </div>
          )}

          {/* Submit Action */}
          <div className="pt-2">
            <button
              type="submit"
              className={`w-full py-3 rounded-xl font-mono font-bold tracking-wider uppercase transition-all flex items-center justify-center gap-2 cursor-pointer ${
                showOverloadWarning && isExceedingGridLimit
                  ? 'bg-[#e06d32] hover:bg-[#ec7c42] text-[#12161b]'
                  : 'bg-[#d98a2b] hover:bg-[#e59a3e] text-[#12161b]'
              }`}
            >
              {showOverloadWarning && isExceedingGridLimit ? (
                <>
                  <AlertTriangle className="w-4 h-4" />
                  <span>CONFIRM & SAVE ANYWAY ({totalCargoWithThisContract} SCU)</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{contractToEdit ? 'UPDATE CONTRACT' : 'SAVE CONTRACT TO MANIFEST'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
