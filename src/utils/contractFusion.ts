import {
  ContractFusionSummary,
  GameLogDraft,
  HaulingContract,
  SystemName,
  TelemetryTrackedContract,
} from '../types';
import { ParsedContractOCR } from './tesseractOcr';
import { COMMODITIES_LIST, findLocationEntry } from '../data/commoditiesData';
import { mergeOcrWithGameLog } from './gameLogParser';

export interface ParsedBridgeObjective {
  commodity?: string;
  destination?: string;
  deliveredScu?: number;
  totalScu?: number;
}

const SORTED_COMMODITIES = [...COMMODITIES_LIST].sort((a, b) => b.length - a.length);

function normalizeTitle(val?: string): string {
  return (val || '')
    .toLowerCase()
    .replace(/[‘’`]/g, "'")
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Removes noisy Star Citizen reputation tier tags such as "[200/250/500/1000/2000/4000 Rep]"
 * and normalizes curly apostrophes.
 */
export function cleanBridgeTitle(val?: string): string {
  if (!val) return '';
  return val
    .replace(/[‘’`]/g, "'")
    .replace(/\s*\[[^\]]*\brep\b[^\]]*\]\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts origin ("from <Location>") or destination ("to <Location>") from a contract title
 * when `current_objective` is unset on the telemetry frame.
 */
export function parseBridgeTitleStops(title?: string): {
  origin?: string;
  destination?: string;
  system?: SystemName;
} {
  const cleaned = cleanBridgeTitle(title);
  if (!cleaned) return {};
  const out: { origin?: string; destination?: string; system?: SystemName } = {};

  const toMatch = cleaned.match(/\bto\s+([A-Za-z0-9'& .-]+?)(?=\s*(?:\||\[|$))/i);
  if (toMatch) {
    const candidate = toMatch[1].replace(/[.,:;]+$/, '').trim();
    const known = findLocationEntry(candidate);
    if (known) {
      out.destination = known.name;
      out.system = known.system;
    } else if (candidate.length >= 3) {
      out.destination = candidate;
    }
  }

  const fromMatch = cleaned.match(/\bfrom\s+([A-Za-z0-9'& .-]+?)(?=\s*(?:\||\[|$))/i);
  if (fromMatch) {
    const candidate = fromMatch[1].replace(/[.,:;]+$/, '').trim();
    const known = findLocationEntry(candidate);
    if (known) {
      out.origin = known.name;
      out.system = out.system || known.system;
    } else if (candidate.length >= 3) {
      out.origin = candidate;
    }
  }

  return out;
}

/**
 * Extracts commodity, destination, delivered SCU, and total SCU from a Star Citizen 5.0
 * `tracked_contract.current_objective.text` line. Supports both 4.10+ and legacy phrasing:
 *  - "Deliver Carbon to Ruin Station above Pyro VI: 230/460 SCU"
 *  - "Deliver 230/460 SCU of Carbon to Ruin Station above Pyro VI"
 *  - "Collect Potassium from Orbituary"
 */
export function parseBridgeObjective(text?: string): ParsedBridgeObjective {
  if (!text || !text.trim()) return {};
  const cleaned = text.replace(/[‘’`]/g, "'").replace(/\s+/g, ' ').trim();
  const out: ParsedBridgeObjective = {};

  // SCU progress counter (e.g. "230/460 SCU" or "Deliver 0/419 of Carbon")
  const scuMatch = cleaned.match(/\b(\d+)\s*\/\s*(\d+)\s*(?:SCU)?\b/i);
  if (scuMatch && (/\bscu\b/i.test(cleaned) || /\b(?:deliver|collect|pick\s*up|drop\s*off|haul)\b/i.test(cleaned))) {
    const cur = parseInt(scuMatch[1], 10);
    const tot = parseInt(scuMatch[2], 10);
    if (Number.isFinite(cur) && Number.isFinite(tot) && tot > 0 && cur <= tot) {
      out.deliveredScu = cur;
      out.totalScu = tot;
    }
  }

  // Known commodity match (longest first so "Processed Food" beats "Food")
  const lower = cleaned.toLowerCase();
  const matchedCommodity = SORTED_COMMODITIES.find((c) => {
    const cLower = c.toLowerCase();
    return lower.includes(cLower);
  });
  if (matchedCommodity) {
    out.commodity = matchedCommodity;
  }

  // Destination extraction ("to <Location> [above/at/in/near <Body>][: ...]")
  const destMatch =
    cleaned.match(/\bto\s+([A-Za-z0-9'& .-]+?)(?=\s+(?:above|at|in|near)\s+|[:;]|\s+\d+\/\d+|$)/i) ||
    cleaned.match(/\bto\s+([A-Za-z0-9'& .-]+)/i);
  if (destMatch) {
    const candidate = destMatch[1].replace(/[.,:;]+$/, '').trim();
    const known = findLocationEntry(candidate);
    out.destination = known ? known.name : candidate;
  }

  return out;
}

/**
 * Matches a live Bridge `trackedContract` against available `Game.log` drafts so we never
 * accidentally fuse two different hauling contracts together.
 */
export function matchBridgeToGameLogDraft(
  bridgeContract: TelemetryTrackedContract | null | undefined,
  drafts: GameLogDraft[]
): GameLogDraft | null {
  if (!bridgeContract || drafts.length === 0) return null;

  const bTitle = normalizeTitle(bridgeContract.title);
  const bId = normalizeTitle(bridgeContract.contractId);
  const parsedObj = parseBridgeObjective(bridgeContract.currentObjectiveText);
  const titleStops = parseBridgeTitleStops(bridgeContract.title);
  const bDest = normalizeTitle(parsedObj.destination || titleStops.destination);
  const bComm = normalizeTitle(parsedObj.commodity);

  let best: GameLogDraft | null = null;
  let bestScore = 0;

  for (const d of drafts) {
    let score = 0;
    const dTitle = normalizeTitle(d.name);
    const dKey = normalizeTitle(d.contractKey);

    if (bId && dKey && (dKey === bId || dKey.includes(bId) || bId.includes(dKey))) {
      score += 100;
    }
    if (bTitle && dTitle) {
      if (dTitle === bTitle) score += 80;
      else if (dTitle.includes(bTitle) || bTitle.includes(dTitle)) score += 45;
    }
    if (bDest && d.destinations.some((stop) => normalizeTitle(stop.location) === bDest)) {
      score += 25;
    }
    if (bComm && d.commodity && normalizeTitle(d.commodity) === bComm) {
      score += 15;
    }
    if (
      parsedObj.totalScu &&
      d.totalSCU &&
      parsedObj.totalScu === d.totalSCU
    ) {
      score += 20;
    }

    if (score > bestScore && score >= 25) {
      bestScore = score;
      best = d;
    }
  }

  return best;
}

/**
 * Generates a short 4-character uppercase identifier badge (e.g. "4F2A") for distinguishing
 * multiple contracts with the same name/destination without mutating the Star Citizen title.
 */
export function getContractShortId(
  contractOrId?: Pick<HaulingContract, 'id' | 'telemetryContractId' | 'gameLogMissionId'> | string | null
): string {
  const raw =
    typeof contractOrId === 'string'
      ? contractOrId
      : contractOrId?.telemetryContractId || contractOrId?.gameLogMissionId || contractOrId?.id || '';
  const compact = raw.replace(/[^a-z0-9]/gi, '').toUpperCase();
  if (!compact) return '0000';
  return compact.slice(-4).padStart(4, '0');
}

export interface SavedBridgeMatch {
  contract: HaulingContract;
  matchedBy: 'id' | 'deadline' | 'title_time' | 'title_destination';
}

function getContractDestinations(c: HaulingContract): string[] {
  const out: string[] = [];
  for (const p of c.payloads || []) {
    if (p.destinations && p.destinations.length > 0) {
      for (const d of p.destinations) {
        if (d.location && d.location.trim()) out.push(d.location.trim());
      }
    } else if (p.destination && p.destination.trim()) {
      out.push(p.destination.trim());
    }
  }
  return out;
}

/**
 * Cross-checks an incoming Bridge `trackedContract` against already-saved active contracts
 * using (1) exact telemetryContractId, (2) deadline timestamp window (±60s),
 * (3) title + destination + creation time window (≤30m), and (4) title + destination fallback.
 * Never falsely matches a saved contract that carries a DIFFERENT explicit telemetryContractId.
 */
export function findSavedContractForBridge(
  bridgeContract: TelemetryTrackedContract | null | undefined,
  existingContracts: HaulingContract[] = [],
  excludeContractId?: string,
  nowMs: number = Date.now()
): SavedBridgeMatch | null {
  if (!bridgeContract || existingContracts.length === 0) return null;

  const active = existingContracts.filter(
    (c) => c.status !== 'completed' && (!excludeContractId || c.id !== excludeContractId)
  );
  if (active.length === 0) return null;

  const bId = (bridgeContract.contractId || '').trim();
  const bTitle = normalizeTitle(cleanBridgeTitle(bridgeContract.title));
  const bObj = parseBridgeObjective(bridgeContract.currentObjectiveText);
  const bTitleStops = parseBridgeTitleStops(bridgeContract.title);
  const bDest = normalizeTitle(bObj.destination || bTitleStops.destination);
  const bEnds = typeof bridgeContract.endsAtUnixMs === 'number' && bridgeContract.endsAtUnixMs > 0
    ? bridgeContract.endsAtUnixMs
    : null;

  // 1. Exact unique telemetry contract ID
  if (bId) {
    const byId = active.find((c) => c.telemetryContractId && c.telemetryContractId.trim() === bId);
    if (byId) return { contract: byId, matchedBy: 'id' };
  }

  // 2. Exact contract deadline match (±60s) when telemetry IDs do not explicitly conflict
  if (bEnds !== null) {
    const byDeadline = active.find((c) => {
      if (bId && c.telemetryContractId && c.telemetryContractId.trim() !== bId) return false;
      return (
        typeof c.endsAtUnixMs === 'number' &&
        c.endsAtUnixMs > 0 &&
        Math.abs(c.endsAtUnixMs - bEnds) <= 60_000
      );
    });
    if (byDeadline) return { contract: byDeadline, matchedBy: 'deadline' };
  }

  if (!bTitle) return null;

  // 3. Matching title + destination added recently (≤30m) for contracts lacking telemetryContractId
  const RECENT_WINDOW_MS = 30 * 60_000;
  let fallbackTitleDest: HaulingContract | null = null;

  for (const c of active) {
    // If both have explicit distinct IDs, these are two separate contracts (e.g. 2 Ruin Station hauls)
    if (bId && c.telemetryContractId && c.telemetryContractId.trim() !== bId) continue;

    const cTitle = normalizeTitle(cleanBridgeTitle(c.name));
    if (!cTitle || cTitle !== bTitle) continue;

    const cDests = getContractDestinations(c).map(normalizeTitle).filter(Boolean);
    const destMatches = !bDest || cDests.length === 0 || cDests.includes(bDest);
    if (!destMatches) continue;

    const createdMs = c.createdAt ? new Date(c.createdAt).getTime() : NaN;
    if (Number.isFinite(createdMs) && Math.abs(nowMs - createdMs) <= RECENT_WINDOW_MS) {
      return { contract: c, matchedBy: 'title_time' };
    }
    if (!c.telemetryContractId && !fallbackTitleDest) {
      fallbackTitleDest = c;
    }
  }

  // 4. Fallback: saved contract without telemetryContractId matching exact title + destination
  if (fallbackTitleDest) {
    return { contract: fallbackTitleDest, matchedBy: 'title_destination' };
  }

  return null;
}

/**
 * Checks whether a live Bridge `trackedContract` represents the same contract as a `Game.log` draft.
 * Prevents an unrelated/stale Bridge contract (e.g. Ruin Station) from overwriting or duplicating
 * destinations on a newly accepted Game.log contract (e.g. Rat's Nest).
 */
export function doesBridgeMatchGameLogDraft(
  bridgeContract: TelemetryTrackedContract | null | undefined,
  draft: GameLogDraft | null | undefined
): {
  matches: boolean;
  reason?: 'id' | 'destination' | 'title';
  bridgeDestination?: string;
  draftDestinations?: string[];
} {
  if (!bridgeContract || !draft) return { matches: true };

  const bId = normalizeTitle(bridgeContract.contractId);
  const dKey = normalizeTitle(draft.contractKey);
  if (bId && dKey && (dKey === bId || dKey.includes(bId) || bId.includes(dKey))) {
    return { matches: true };
  }

  const parsedObj = parseBridgeObjective(bridgeContract.currentObjectiveText);
  const titleStops = parseBridgeTitleStops(bridgeContract.title);
  const bDestRaw = parsedObj.destination || titleStops.destination;
  const bDest = normalizeTitle(bDestRaw);
  const draftDestList = draft.destinations
    .map((d) => d.location.trim())
    .filter(Boolean);
  const draftDestNorms = draftDestList.map(normalizeTitle).filter(Boolean);

  if (bDest && draftDestNorms.length > 0 && !draftDestNorms.includes(bDest)) {
    return {
      matches: false,
      reason: 'destination',
      bridgeDestination: bDestRaw,
      draftDestinations: draftDestList,
    };
  }

  const bTitle = normalizeTitle(cleanBridgeTitle(bridgeContract.title));
  const dHasRealTitle = Boolean(draft.name && draft.name.includes('|'));
  const dTitle = normalizeTitle(cleanBridgeTitle(draft.name));
  if (bTitle && dHasRealTitle && dTitle && bTitle !== dTitle) {
    return {
      matches: false,
      reason: 'title',
      bridgeDestination: bDestRaw,
      draftDestinations: draftDestList,
    };
  }

  return { matches: true };
}

export interface FusedInitialForm {
  name: string;
  payout: number | '';
  commodity: string;
  totalSCU: number | '';
  system?: SystemName;
  giverName?: string;
  pickups: Array<{ location: string; scu: number | ''; commodity: string }>;
  destinations: Array<{ location: string; scu: number | ''; commodity: string }>;
  matchedGameLogDraft: GameLogDraft | null;
  fusionSummary: ContractFusionSummary | null;
  endsAtUnixMs?: number;
  telemetryContractId?: string;
}

/**
 * Builds the initial Add Contract form state when opening with Bridge only, Game.log only,
 * both active (fused), or neither (empty manual form).
 */
export function fuseInitialContractForm(params: {
  bridgeContract?: TelemetryTrackedContract | null;
  bridgeSystem?: SystemName;
  gameLogDraft?: GameLogDraft | null;
  availableGameLogDrafts?: GameLogDraft[];
  existingContracts?: HaulingContract[];
  excludeContractId?: string;
  forceUseBridge?: boolean;
}): FusedInitialForm {
  const {
    bridgeContract,
    bridgeSystem,
    availableGameLogDrafts = [],
    existingContracts = [],
    excludeContractId,
    forceUseBridge = false,
  } = params;

  const savedMatch =
    !forceUseBridge && bridgeContract
      ? findSavedContractForBridge(bridgeContract, existingContracts, excludeContractId)
      : null;

  const candidateDraft =
    params.gameLogDraft ||
    (!savedMatch ? matchBridgeToGameLogDraft(bridgeContract, availableGameLogDrafts) : null);

  const draftCompat =
    !forceUseBridge && bridgeContract && candidateDraft && !savedMatch
      ? doesBridgeMatchGameLogDraft(bridgeContract, candidateDraft)
      : { matches: true };

  const shouldIgnoreBridge = Boolean(bridgeContract && (savedMatch || !draftCompat.matches));
  const effectiveBridge = shouldIgnoreBridge ? null : bridgeContract;
  const matchedDraft = candidateDraft;

  const ignoredTitle = shouldIgnoreBridge ? cleanBridgeTitle(bridgeContract?.title) || undefined : undefined;
  const ignoredDest = shouldIgnoreBridge
    ? parseBridgeObjective(bridgeContract?.currentObjectiveText).destination ||
      parseBridgeTitleStops(bridgeContract?.title).destination
    : undefined;
  const bridgeIgnoredReason: ContractFusionSummary['bridgeIgnoredReason'] = savedMatch
    ? 'already_saved'
    : !draftCompat.matches
    ? 'mismatch'
    : undefined;

  const hasBridge = Boolean(
    effectiveBridge &&
      (effectiveBridge.title ||
        effectiveBridge.currentObjectiveText ||
        effectiveBridge.giverName ||
        effectiveBridge.contractId)
  );
  const hasLog = Boolean(matchedDraft);

  if (!hasBridge && !hasLog) {
    return {
      name: '',
      payout: '',
      commodity: 'Carbon',
      totalSCU: '',
      system: undefined,
      pickups: [{ location: '', scu: '', commodity: 'Carbon' }],
      destinations: [{ location: '', scu: '', commodity: 'Carbon' }],
      matchedGameLogDraft: null,
      fusionSummary: bridgeIgnoredReason
        ? {
            mode: 'ocr',
            keptFromBridge: [],
            keptFromGameLog: [],
            filledFromOcr: [],
            bridgeIgnoredReason,
            ignoredSavedContractName: savedMatch?.contract.name,
            ignoredBridgeTitle: ignoredTitle,
            ignoredBridgeDestination: ignoredDest,
          }
        : null,
    };
  }

  const keptFromBridge: string[] = [];
  const keptFromGameLog: string[] = [];
  const obj = parseBridgeObjective(effectiveBridge?.currentObjectiveText);
  const titleStops = parseBridgeTitleStops(effectiveBridge?.title);
  const cleanedBridgeTitle = cleanBridgeTitle(effectiveBridge?.title);

  // Title: Bridge (cleaned of [Rep] tags) > Game.log
  let name = '';
  if (cleanedBridgeTitle) {
    name = cleanedBridgeTitle;
    keptFromBridge.push('Title');
  } else if (matchedDraft?.name) {
    name = cleanBridgeTitle(matchedDraft.name);
    keptFromGameLog.push('Title');
  }

  // Optional future Bridge payout (SC 5.0 types.proto does not send upfront reward today)
  let payout: number | '' = '';
  if (effectiveBridge?.payout && effectiveBridge.payout > 0) {
    payout = effectiveBridge.payout;
    keptFromBridge.push(`Payout (${effectiveBridge.payout.toLocaleString()} aUEC)`);
  }

  // Giver name from Bridge
  if (effectiveBridge?.giverName) {
    keptFromBridge.push(`Giver (${effectiveBridge.giverName})`);
  }

  // System from Bridge location or title stop
  const resolvedSystem = (hasBridge ? bridgeSystem : undefined) || titleStops.system || matchedDraft?.system;
  if ((hasBridge && bridgeSystem) || titleStops.system) {
    keptFromBridge.push(`System (${(hasBridge ? bridgeSystem : undefined) || titleStops.system})`);
  } else if (matchedDraft?.system) {
    keptFromGameLog.push(`System (${matchedDraft.system})`);
  }

  // Commodity: Bridge > Game.log > Carbon fallback
  let commodity = 'Carbon';
  if (obj.commodity) {
    commodity = obj.commodity;
    keptFromBridge.push(`Commodity (${obj.commodity})`);
  } else if (matchedDraft?.commodity) {
    commodity = matchedDraft.commodity;
    keptFromGameLog.push(`Commodity (${matchedDraft.commodity})`);
  }

  // Total SCU: Bridge > Game.log
  let totalSCU: number | '' = '';
  if (obj.totalScu && obj.totalScu > 0) {
    totalSCU = obj.totalScu;
    keptFromBridge.push(`${obj.totalScu} SCU`);
  } else if (matchedDraft?.totalSCU && matchedDraft.totalSCU > 0) {
    totalSCU = matchedDraft.totalSCU;
    keptFromGameLog.push(`${matchedDraft.totalSCU} SCU`);
  }

  // Objective progress counter & contract ID & deadline from Bridge
  if (typeof effectiveBridge?.objectivesTotal === 'number' && effectiveBridge.objectivesTotal > 0) {
    keptFromBridge.push(`Obj ${effectiveBridge.objectivesCompleted ?? 0}/${effectiveBridge.objectivesTotal}`);
  }
  if (effectiveBridge?.contractId) {
    keptFromBridge.push('ID');
  }
  if (effectiveBridge?.endsAtUnixMs) {
    keptFromBridge.push('Deadline');
  }

  // Pickups: Game.log carries full multi-stop list, enrich with Bridge title origin if empty
  let pickups: Array<{ location: string; scu: number | ''; commodity: string }> =
    matchedDraft?.pickups && matchedDraft.pickups.length > 0
      ? matchedDraft.pickups.map((p) => ({
          location: p.location || '',
          scu: p.scu && p.scu > 0 ? p.scu : ('' as const),
          commodity: p.commodity || commodity,
        }))
      : [];

  if (pickups.length > 0) {
    keptFromGameLog.push(`${matchedDraft!.pickups.length} Pickup${matchedDraft!.pickups.length > 1 ? 's' : ''}`);
  }
  if (titleStops.origin && !pickups.some((p) => normalizeTitle(p.location) === normalizeTitle(titleStops.origin))) {
    const emptyIdx = pickups.findIndex((p) => !p.location.trim());
    if (emptyIdx >= 0) {
      pickups[emptyIdx] = { ...pickups[emptyIdx], location: titleStops.origin };
    } else {
      pickups.push({ location: titleStops.origin, scu: typeof totalSCU === 'number' ? totalSCU : '', commodity });
    }
    keptFromBridge.push(`Origin (${titleStops.origin})`);
  }
  if (pickups.length === 0) {
    pickups = [{ location: '', scu: '', commodity }];
  }

  // Destinations: Game.log list enriched with Bridge objective or title destination
  let destinations: Array<{ location: string; scu: number | ''; commodity: string }> = [];
  if (matchedDraft?.destinations && matchedDraft.destinations.length > 0) {
    destinations = matchedDraft.destinations.map((d) => ({
      location: d.location || '',
      scu: d.scu && d.scu > 0 ? d.scu : ('' as const),
      commodity: d.commodity || commodity,
    }));
    keptFromGameLog.push(`${matchedDraft.destinations.length} Dropoff${matchedDraft.destinations.length > 1 ? 's' : ''}`);
  }
  const bridgeDest = obj.destination || titleStops.destination;
  if (bridgeDest) {
    const alreadyPresent = destinations.some(
      (d) => normalizeTitle(d.location) === normalizeTitle(bridgeDest)
    );
    if (!alreadyPresent) {
      const emptyIdx = destinations.findIndex((d) => !d.location.trim());
      if (emptyIdx >= 0) {
        destinations[emptyIdx] = { ...destinations[emptyIdx], location: bridgeDest };
        keptFromBridge.push(`Destination (${bridgeDest})`);
      } else if (destinations.length === 0) {
        destinations.push({
          location: bridgeDest,
          scu: typeof totalSCU === 'number' ? totalSCU : '',
          commodity,
        });
        keptFromBridge.push(`Destination (${bridgeDest})`);
      }
      // Never append a conflicting Bridge destination onto an already-named Game.log stop list
    } else {
      keptFromBridge.push(`Destination (${bridgeDest})`);
    }
  }
  if (destinations.length === 0) {
    destinations = [{ location: '', scu: '', commodity }];
  }

  const mode: ContractFusionSummary['mode'] =
    hasBridge && hasLog ? 'both' : hasBridge ? 'bridge' : 'gamelog';

  return {
    name,
    payout,
    commodity,
    totalSCU,
    system: resolvedSystem,
    giverName: effectiveBridge?.giverName,
    pickups,
    destinations,
    matchedGameLogDraft: matchedDraft,
    endsAtUnixMs: effectiveBridge?.endsAtUnixMs ?? undefined,
    telemetryContractId: effectiveBridge?.contractId,
    fusionSummary: {
      mode,
      keptFromBridge: Array.from(new Set(keptFromBridge)),
      keptFromGameLog: Array.from(new Set(keptFromGameLog)),
      filledFromOcr: [],
      matchedMissionId: matchedDraft?.missionId,
      matchedTelemetryId: effectiveBridge?.contractId,
      bridgeIgnoredReason,
      ignoredSavedContractName: savedMatch?.contract.name,
      ignoredBridgeTitle: ignoredTitle,
      ignoredBridgeDestination: ignoredDest,
    },
  };
}

/**
 * 3-way OCR merge preserving priority: Bridge Telemetry > Game.log > OCR,
 * skipping Bridge when it matches an already-saved contract or conflicts with the Game.log draft.
 */
export function fuseOcrWithSources(params: {
  ocr: ParsedContractOCR;
  bridgeContract?: TelemetryTrackedContract | null;
  gameLogDraft?: GameLogDraft | null;
  existingContracts?: HaulingContract[];
  excludeContractId?: string;
  forceUseBridge?: boolean;
}): { merged: ParsedContractOCR; fusionSummary: ContractFusionSummary } {
  const {
    ocr,
    bridgeContract,
    gameLogDraft,
    existingContracts = [],
    excludeContractId,
    forceUseBridge = false,
  } = params;
  const keptFromBridge: string[] = [];
  const keptFromGameLog: string[] = [];
  const filledFromOcr: string[] = [];

  // First merge Game.log + OCR using existing cross-check logic when Game.log is present
  let working: ParsedContractOCR = ocr;
  if (gameLogDraft) {
    const logMerged = mergeOcrWithGameLog(ocr, gameLogDraft);
    working = {
      ...ocr,
      ...logMerged,
      pickups: logMerged.pickups.map((p) => ({
        ...p,
        commodity: p.commodity || logMerged.commodity || ocr.commodity,
      })),
      destinations: logMerged.destinations.map((d) => ({
        ...d,
        commodity: d.commodity || logMerged.commodity || ocr.commodity,
      })),
    };
    if (logMerged.mergeSummary) {
      keptFromGameLog.push(...logMerged.mergeSummary.keptFromGameLog);
      filledFromOcr.push(...logMerged.mergeSummary.filledFromOcr);
    }
  }

  const savedMatch =
    !forceUseBridge && bridgeContract
      ? findSavedContractForBridge(bridgeContract, existingContracts, excludeContractId)
      : null;
  const draftCompat =
    !forceUseBridge && bridgeContract && gameLogDraft && !savedMatch
      ? doesBridgeMatchGameLogDraft(bridgeContract, gameLogDraft)
      : { matches: true };

  // Layer authoritative Bridge fields on top only when bridgeContract is valid & compatible
  if (bridgeContract && !savedMatch && draftCompat.matches) {
    const obj = parseBridgeObjective(bridgeContract.currentObjectiveText);
    const titleStops = parseBridgeTitleStops(bridgeContract.title);
    const cleanedTitle = cleanBridgeTitle(bridgeContract.title);
    const out: ParsedContractOCR = {
      ...working,
      pickups: working.pickups.map((p) => ({ ...p })),
      destinations: working.destinations.map((d) => ({ ...d })),
    };

    if (cleanedTitle) {
      out.name = cleanedTitle;
      keptFromBridge.push('Title');
    } else if (!gameLogDraft && ocr.name) {
      filledFromOcr.push('Title');
    }

    if (bridgeContract.payout && bridgeContract.payout > 0) {
      out.payout = bridgeContract.payout;
      keptFromBridge.push(`Payout (${bridgeContract.payout.toLocaleString()} aUEC)`);
    } else if (!gameLogDraft && ocr.payout > 0) {
      filledFromOcr.push('Payout');
    }

    if (bridgeContract.giverName) {
      keptFromBridge.push(`Giver (${bridgeContract.giverName})`);
    }

    if (obj.commodity) {
      out.commodity = obj.commodity;
      keptFromBridge.push(`Commodity (${obj.commodity})`);
    } else if (!gameLogDraft && ocr.commodity) {
      filledFromOcr.push('Commodity');
    }

    if (obj.totalScu && obj.totalScu > 0) {
      out.totalSCU = obj.totalScu;
      keptFromBridge.push(`${obj.totalScu} SCU`);
    } else if (!gameLogDraft && ocr.totalSCU > 0) {
      filledFromOcr.push('Total SCU');
    }

    const bridgeDest = obj.destination || titleStops.destination;
    const ocrNamedDests = ocr.destinations.filter((d) => d.location.trim().length > 0);
    const ocrHasBridgeDest = bridgeDest
      ? ocrNamedDests.some((d) => normalizeTitle(d.location) === normalizeTitle(bridgeDest))
      : false;
    let bridgeMismatch: ContractFusionSummary['bridgeMismatch'];

    if (bridgeDest) {
      const hasDest = out.destinations.some(
        (d) => normalizeTitle(d.location) === normalizeTitle(bridgeDest)
      );
      if (ocrHasBridgeDest && !hasDest) {
        // Both Bridge and OCR agree on the destination (overrides a stale Game.log destination)
        out.destinations = ocrNamedDests.map((d) => ({
          location: d.location,
          scu: d.scu || out.totalSCU || (ocr.totalSCU > 0 ? ocr.totalSCU : 0),
          commodity: d.commodity || out.commodity,
        }));
        keptFromBridge.push(`Destination (${bridgeDest})`);
      } else if (!hasDest && out.destinations.length === 0) {
        out.destinations = [
          {
            location: bridgeDest,
            scu: out.totalSCU || (ocr.totalSCU > 0 ? ocr.totalSCU : 0),
            commodity: out.commodity,
          },
        ];
        keptFromBridge.push(`Destination (${bridgeDest})`);
      } else if (!hasDest && out.destinations.length === 1 && !out.destinations[0].location.trim()) {
        out.destinations = [
          {
            location: bridgeDest,
            scu: out.destinations[0].scu || out.totalSCU || (ocr.totalSCU > 0 ? ocr.totalSCU : 0),
            commodity: out.commodity,
          },
        ];
        keptFromBridge.push(`Destination (${bridgeDest})`);
      } else if (hasDest) {
        keptFromBridge.push(`Destination (${bridgeDest})`);
      }

      if (ocrNamedDests.length > 0 && !ocrHasBridgeDest) {
        bridgeMismatch = {
          bridgeDestination: bridgeDest,
          ocrDestinations: Array.from(new Set(ocrNamedDests.map((d) => d.location))),
          bridgeTitle: cleanedTitle || undefined,
        };
      }
    } else if (!gameLogDraft && ocr.destinations.length > 0) {
      filledFromOcr.push('Dropoffs');
    }

    if (!gameLogDraft) {
      if (ocr.pickups.length > 0) filledFromOcr.push('Pickups');
      if (ocr.maxBox > 0) filledFromOcr.push(`Max ${ocr.maxBox} SCU`);
    }

    if (typeof bridgeContract.objectivesTotal === 'number' && bridgeContract.objectivesTotal > 0) {
      keptFromBridge.push(`Obj ${bridgeContract.objectivesCompleted ?? 0}/${bridgeContract.objectivesTotal}`);
    }
    if (bridgeContract.contractId) {
      keptFromBridge.push('ID');
    }
    if (bridgeContract.endsAtUnixMs) {
      keptFromBridge.push('Deadline');
    }

    // Deduplicate labels cleanly
    const dedup = (arr: string[]) => Array.from(new Set(arr));
    return {
      merged: out,
      fusionSummary: {
        mode: gameLogDraft ? 'both' : 'bridge',
        keptFromBridge: dedup(keptFromBridge),
        keptFromGameLog: dedup(keptFromGameLog.filter((item) => !keptFromBridge.includes(item))),
        filledFromOcr: dedup(filledFromOcr.filter((item) => !keptFromBridge.includes(item))),
        matchedMissionId: gameLogDraft?.missionId,
        matchedTelemetryId: bridgeContract.contractId,
        bridgeMismatch,
      },
    };
  }

  const ignoredReason: ContractFusionSummary['bridgeIgnoredReason'] = savedMatch
    ? 'already_saved'
    : bridgeContract && !draftCompat.matches
    ? 'mismatch'
    : undefined;
  const ignoredTitle = ignoredReason ? cleanBridgeTitle(bridgeContract?.title) || undefined : undefined;
  const ignoredDest = ignoredReason
    ? parseBridgeObjective(bridgeContract?.currentObjectiveText).destination ||
      parseBridgeTitleStops(bridgeContract?.title).destination
    : undefined;

  return {
    merged: working,
    fusionSummary: {
      mode: gameLogDraft ? 'gamelog' : 'ocr',
      keptFromBridge: [],
      keptFromGameLog,
      filledFromOcr,
      matchedMissionId: gameLogDraft?.missionId,
      bridgeIgnoredReason: ignoredReason,
      ignoredSavedContractName: savedMatch?.contract.name,
      ignoredBridgeTitle: ignoredTitle,
      ignoredBridgeDestination: ignoredDest,
    },
  };
}
