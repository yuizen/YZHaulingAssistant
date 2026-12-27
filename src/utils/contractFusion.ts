import {
  ContractFusionSummary,
  GameLogDraft,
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
}): FusedInitialForm {
  const { bridgeContract, bridgeSystem, availableGameLogDrafts = [] } = params;
  const matchedDraft =
    params.gameLogDraft || matchBridgeToGameLogDraft(bridgeContract, availableGameLogDrafts);

  const hasBridge = Boolean(
    bridgeContract &&
      (bridgeContract.title ||
        bridgeContract.currentObjectiveText ||
        bridgeContract.giverName ||
        bridgeContract.contractId)
  );
  const hasLog = Boolean(matchedDraft);

  if (!hasBridge && !hasLog) {
    return {
      name: '',
      payout: '',
      commodity: 'Carbon',
      totalSCU: '',
      system: bridgeSystem,
      pickups: [{ location: '', scu: '', commodity: 'Carbon' }],
      destinations: [{ location: '', scu: '', commodity: 'Carbon' }],
      matchedGameLogDraft: null,
      fusionSummary: null,
    };
  }

  const keptFromBridge: string[] = [];
  const keptFromGameLog: string[] = [];
  const obj = parseBridgeObjective(bridgeContract?.currentObjectiveText);
  const titleStops = parseBridgeTitleStops(bridgeContract?.title);
  const cleanedBridgeTitle = cleanBridgeTitle(bridgeContract?.title);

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
  if (bridgeContract?.payout && bridgeContract.payout > 0) {
    payout = bridgeContract.payout;
    keptFromBridge.push(`Payout (${bridgeContract.payout.toLocaleString()} aUEC)`);
  }

  // Giver name from Bridge
  if (bridgeContract?.giverName) {
    keptFromBridge.push(`Giver (${bridgeContract.giverName})`);
  }

  // System from Bridge location or title stop
  const resolvedSystem = bridgeSystem || titleStops.system || matchedDraft?.system;
  if (bridgeSystem || titleStops.system) {
    keptFromBridge.push(`System (${bridgeSystem || titleStops.system})`);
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
  if (typeof bridgeContract?.objectivesTotal === 'number' && bridgeContract.objectivesTotal > 0) {
    keptFromBridge.push(`Obj ${bridgeContract.objectivesCompleted ?? 0}/${bridgeContract.objectivesTotal}`);
  }
  if (bridgeContract?.contractId) {
    keptFromBridge.push('ID');
  }
  if (bridgeContract?.endsAtUnixMs) {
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
      } else {
        destinations.push({
          location: bridgeDest,
          scu: typeof totalSCU === 'number' ? totalSCU : '',
          commodity,
        });
      }
      keptFromBridge.push(`Destination (${bridgeDest})`);
    } else if (bridgeDest) {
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
    giverName: bridgeContract?.giverName,
    pickups,
    destinations,
    matchedGameLogDraft: matchedDraft,
    endsAtUnixMs: bridgeContract?.endsAtUnixMs ?? undefined,
    telemetryContractId: bridgeContract?.contractId,
    fusionSummary: {
      mode,
      keptFromBridge: Array.from(new Set(keptFromBridge)),
      keptFromGameLog: Array.from(new Set(keptFromGameLog)),
      filledFromOcr: [],
      matchedMissionId: matchedDraft?.missionId,
      matchedTelemetryId: bridgeContract?.contractId,
    },
  };
}

/**
 * 3-way OCR merge preserving priority: Bridge Telemetry > Game.log > OCR.
 */
export function fuseOcrWithSources(params: {
  ocr: ParsedContractOCR;
  bridgeContract?: TelemetryTrackedContract | null;
  gameLogDraft?: GameLogDraft | null;
}): { merged: ParsedContractOCR; fusionSummary: ContractFusionSummary } {
  const { ocr, bridgeContract, gameLogDraft } = params;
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

  // Layer authoritative Bridge fields on top (only when bridgeContract is present)
  if (bridgeContract) {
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

  return {
    merged: working,
    fusionSummary: {
      mode: gameLogDraft ? 'gamelog' : 'ocr',
      keptFromBridge: [],
      keptFromGameLog,
      filledFromOcr,
      matchedMissionId: gameLogDraft?.missionId,
    },
  };
}
