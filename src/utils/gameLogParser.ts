import {
  GameLogDraft,
  GameLogOcrMergeSummary,
  GameLogStopHint,
  GameLogTelemetryState,
  SystemName,
} from '../types';
import { COMMODITIES_LIST, LOCATIONS_LIST, findLocationEntry } from '../data/commoditiesData';

export interface OcrContractInput {
  name: string;
  payout: number;
  maxBox: number;
  commodity: string;
  totalSCU: number;
  system: SystemName;
  pickups: { location: string; scu: number; commodity?: string }[];
  destinations: { location: string; scu: number; commodity?: string }[];
}

export interface MergedContractData extends OcrContractInput {
  gameLogMissionId?: string;
  gameLogContractKey?: string;
  mergeSummary?: GameLogOcrMergeSummary;
}

interface InternalMissionAccumulator {
  missionId: string;
  contractKey?: string;
  generatorName?: string;
  name?: string;
  accepted: boolean;
  closed: boolean;
  system?: SystemName;
  commodity?: string;
  totalSCU?: number;
  pickupCountHint?: number;
  dropoffCountHint?: number;
  pickupObjectiveIds: Set<string>;
  dropoffObjectiveIds: Set<string>;
  pickups: GameLogStopHint[];
  destinations: GameLogStopHint[];
  contractKeyOriginHint?: string;
  contractKeyDestinationHint?: string;
  rawObjectives: string[];
  detectedAt: string;
}

export interface GameLogParseContext {
  telemetry: GameLogTelemetryState;
  missions: Map<string, InternalMissionAccumulator>;
}

const SORTED_LOCATIONS_BY_LEN = [...LOCATIONS_LIST].sort(
  (a, b) => b.name.length - a.name.length
);

const SORTED_COMMODITIES_BY_LEN = [...COMMODITIES_LIST].sort(
  (a, b) => b.length - a.length
);

const INTERNAL_LOCATION_CODE_MAP: Record<string, string> = {
  RR_P6_LEO: 'Ruin Station',
  PYRO6_LEO: 'Ruin Station',
  RR_P5_L5: "Rat's Nest",
  PYRO5_L5: "Rat's Nest",
  RATS_NEST: "Rat's Nest",
  STANTON_GATEWAY: 'Stanton Gateway (Pyro Side)',
  STANTON1_LEO: 'Everus Harbor',
  STANTON_1_LEO: 'Everus Harbor',
  STANTON2_LEO: 'Seraphim Station',
  STANTON_2_LEO: 'Seraphim Station',
  STANTON3_LEO: 'Baijini Point',
  STANTON_3_LEO: 'Baijini Point',
  STANTON4_LEO: 'Port Tressler',
  STANTON_4_LEO: 'Port Tressler',
  GRIMHEX: 'Grim HEX',
  GRIM_HEX: 'Grim HEX',
  STANTON_GRIMHEX: 'Grim HEX',
  LORVILLE: 'Lorville',
  AREA18: 'Area18',
  ORISON: 'Orison',
  NEWBABBAGE: 'New Babbage',
  NEW_BABBAGE: 'New Babbage',
  ORBITUARY: 'Orbituary',
  CHECKMATE: 'Checkmate Station',
  STARLIGHT: 'Starlight Service Station',
  GASLIGHT: 'Gaslight',
  MEGUMI: 'Megumi Refueling',
  PATCH_CITY: 'Patch City',
  ENDGAME: 'Endgame',
  LEVSKI: 'Levski',
};

const CONTRACT_LOCATION_HINTS: Array<{ token: string; location: string; system?: SystemName }> = [
  { token: 'toruin', location: 'Ruin Station', system: 'Pyro' },
  { token: 'fromruin', location: 'Ruin Station', system: 'Pyro' },
  { token: 'ruinstation', location: 'Ruin Station', system: 'Pyro' },
  { token: 'ratsnest', location: "Rat's Nest", system: 'Pyro' },
  { token: 'ratnest', location: "Rat's Nest", system: 'Pyro' },
  { token: 'pyro5l5', location: "Rat's Nest", system: 'Pyro' },
  { token: 'stantongateway', location: 'Stanton Gateway (Pyro Side)', system: 'Pyro' },
  { token: 'orbituary', location: 'Orbituary', system: 'Pyro' },
  { token: 'obituary', location: 'Orbituary', system: 'Pyro' },
  { token: 'checkmate', location: 'Checkmate Station', system: 'Pyro' },
  { token: 'starlight', location: 'Starlight Service Station', system: 'Pyro' },
  { token: 'gaslight', location: 'Gaslight', system: 'Pyro' },
  { token: 'megumi', location: 'Megumi Refueling', system: 'Pyro' },
  { token: 'patchcity', location: 'Patch City', system: 'Pyro' },
  { token: 'endgame', location: 'Endgame', system: 'Pyro' },
  { token: 'dudley', location: 'Dudley & Daughters', system: 'Pyro' },
  { token: 'everus', location: 'Everus Harbor', system: 'Stanton' },
  { token: 'baijini', location: 'Baijini Point', system: 'Stanton' },
  { token: 'tressler', location: 'Port Tressler', system: 'Stanton' },
  { token: 'seraphim', location: 'Seraphim Station', system: 'Stanton' },
  { token: 'lorville', location: 'Lorville', system: 'Stanton' },
  { token: 'area18', location: 'Area18', system: 'Stanton' },
  { token: 'orison', location: 'Orison', system: 'Stanton' },
  { token: 'newbabbage', location: 'New Babbage', system: 'Stanton' },
  { token: 'grimhex', location: 'Grim HEX', system: 'Stanton' },
  { token: 'levski', location: 'Levski', system: 'Nyx' },
];

export function createGameLogParseContext(
  initialStatus: GameLogTelemetryState['status'] = 'off'
): GameLogParseContext {
  return {
    telemetry: { status: initialStatus },
    missions: new Map(),
  };
}

/**
 * Splits raw log text into individual timestamped log records even when
 * CryEngine concatenates entries on the same line (as seen in 4.10.x Game.log).
 */
export function splitGameLogRecords(rawChunk: string): string[] {
  if (!rawChunk) return [];
  const lines = rawChunk.split(/\r?\n/);
  const records: string[] = [];

  for (const line of lines) {
    if (!line.trim()) continue;
    const parts = line.split(/(?=(?:\d+:)?<\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z>)/);
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed) records.push(trimmed);
    }
  }

  return records;
}

export function resolveGameLogLocation(rawText: string): string | null {
  if (!rawText) return null;
  const trimmed = rawText.replace(/[‘’`]/g, "'").trim();
  if (!trimmed) return null;

  const upperCode = trimmed.toUpperCase().replace(/\s+/g, '_');
  if (INTERNAL_LOCATION_CODE_MAP[upperCode]) {
    return INTERNAL_LOCATION_CODE_MAP[upperCode];
  }

  // Strip trailing orbital descriptions like "above Pyro VI", "on Hurston", "near MicroTech"
  const stripped = trimmed
    .replace(/\s+(?:above|around|near|on|at|in)\s+[A-Za-z0-9\s\-']+$/i, '')
    .replace(/[:.,;]+$/, '')
    .trim();

  const exactDirect = findLocationEntry(stripped) || findLocationEntry(trimmed);
  if (exactDirect) return exactDirect.name;

  const lowerStripped = stripped.toLowerCase();
  const lowerRaw = trimmed.toLowerCase();

  for (const loc of SORTED_LOCATIONS_BY_LEN) {
    const lName = loc.name.toLowerCase();
    if (lowerStripped === lName || lowerRaw.includes(lName)) {
      return loc.name;
    }
  }

  // Match collapsed internal tokens like RR_Checkmate or Hurston_Lorville
  const collapsed = lowerRaw.replace(/[^a-z0-9]/g, '');
  for (const hint of CONTRACT_LOCATION_HINTS) {
    if (collapsed.includes(hint.token)) {
      return hint.location;
    }
  }

  return stripped || null;
}

export function resolveGameLogCommodity(rawText: string): string | undefined {
  if (!rawText) return undefined;
  const lower = rawText.toLowerCase().trim();
  const collapsed = lower.replace(/[^a-z0-9]/g, '');

  for (const item of SORTED_COMMODITIES_BY_LEN) {
    if (lower === item.toLowerCase()) return item;
  }

  for (const item of SORTED_COMMODITIES_BY_LEN) {
    const itemLower = item.toLowerCase();
    const itemCollapsed = itemLower.replace(/[^a-z0-9]/g, '');
    if (lower.includes(itemLower) || (itemCollapsed.length >= 4 && collapsed.includes(itemCollapsed))) {
      return item;
    }
  }

  return undefined;
}

function detectSystemFromText(text: string): SystemName | undefined {
  const lower = text.toLowerCase();
  if (/\bnyx\b|\blevski\b|\bdelamar\b/.test(lower)) return 'Nyx';
  if (/\bpyro\b|\bruin station\b|\bgaslight\b|\borbituary\b|\bcheckmate\b|\bstarlight\b/.test(lower)) {
    return 'Pyro';
  }
  if (
    /\bstanton\b|\bcrusader\b|\bhurston\b|\barccorp\b|\bmicrotech\b|\borison\b|\blorville\b|\barea18\b|\bnew babbage\b/.test(
      lower
    )
  ) {
    return 'Stanton';
  }
  return undefined;
}

function getOrCreateMission(
  missions: Map<string, InternalMissionAccumulator>,
  missionId: string,
  timestampIso: string
): InternalMissionAccumulator {
  let entry = missions.get(missionId);
  if (!entry) {
    entry = {
      missionId,
      accepted: false,
      closed: false,
      pickupObjectiveIds: new Set(),
      dropoffObjectiveIds: new Set(),
      pickups: [],
      destinations: [],
      rawObjectives: [],
      detectedAt: timestampIso,
    };
    missions.set(missionId, entry);
  }
  return entry;
}

function parseContractKeyMetadata(
  contractKey: string,
  mission: InternalMissionAccumulator
): void {
  mission.contractKey = contractKey;

  const sys = detectSystemFromText(contractKey.replace(/_/g, ' '));
  if (sys && !mission.system) {
    mission.system = sys;
  }

  const tokens = contractKey.split('_');
  for (const token of tokens) {
    if (!mission.commodity) {
      const matchedCommodity = resolveGameLogCommodity(token);
      if (matchedCommodity) {
        mission.commodity = matchedCommodity;
      }
    }
  }

  // Topology hint: Multi2ToSingle, Multi3ToMulti2, SingleToMulti3, SingleToSingle, etc.
  const multiMatch = contractKey.match(/(Single|Multi)(\d*)To(Single|Multi)(\d*)/i);
  if (multiMatch) {
    const pKind = multiMatch[1].toLowerCase();
    const pCount = multiMatch[2] ? Number(multiMatch[2]) : pKind === 'single' ? 1 : 2;
    const dKind = multiMatch[3].toLowerCase();
    const dCount = multiMatch[4] ? Number(multiMatch[4]) : dKind === 'single' ? 1 : 2;
    if (pCount > 0) mission.pickupCountHint = Math.max(mission.pickupCountHint || 0, pCount);
    if (dCount > 0) mission.dropoffCountHint = Math.max(mission.dropoffCountHint || 0, dCount);
  }

  // StationToRuin style hints — stored as low-priority fallback so explicit titles/objectives always win
  const collapsed = contractKey.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (collapsed.includes('toruin') && !mission.contractKeyDestinationHint) {
    mission.contractKeyDestinationHint = 'Ruin Station';
  } else if (collapsed.includes('fromruin') && !mission.contractKeyOriginHint) {
    mission.contractKeyOriginHint = 'Ruin Station';
  }
}

function upsertStopHint(
  list: GameLogStopHint[],
  hint: GameLogStopHint
): GameLogStopHint[] {
  const idxByObjective =
    hint.objectiveId
      ? list.findIndex((item) => item.objectiveId === hint.objectiveId)
      : -1;
  const idxByLocation = list.findIndex(
    (item) => item.location.toLowerCase() === hint.location.toLowerCase()
  );
  const idx = idxByObjective >= 0 ? idxByObjective : idxByLocation;

  if (idx >= 0) {
    const existing = list[idx];
    const next = [...list];
    next[idx] = {
      ...existing,
      ...hint,
      scu: hint.scu && hint.scu > 0 ? hint.scu : existing.scu,
      commodity: hint.commodity || existing.commodity,
      fromGameLog: true,
    };
    return next;
  }

  return [...list, { ...hint, fromGameLog: true }];
}

function isHaulingMission(mission: InternalMissionAccumulator): boolean {
  if (mission.closed) return false;
  const keyAndGen = `${mission.generatorName || ''} ${mission.contractKey || ''} ${mission.name || ''}`.toLowerCase();
  if (
    keyAndGen.includes('hauling') ||
    keyAndGen.includes('haul') ||
    keyAndGen.includes('covalex') ||
    keyAndGen.includes('redwind')
  ) {
    return true;
  }
  if (mission.totalSCU && mission.totalSCU > 0) return true;
  if (mission.rawObjectives.some((o) => /\bscu\b/i.test(o))) return true;
  return false;
}

/**
 * Incrementally feeds raw Game.log chunks into a persistent GameLogParseContext.
 * Returns any newly accepted hauling mission IDs detected in this chunk.
 */
export function ingestGameLogChunk(
  ctx: GameLogParseContext,
  rawChunk: string
): { newlyAcceptedMissionIds: string[] } {
  const records = splitGameLogRecords(rawChunk);
  const newlyAcceptedSet = new Set<string>();

  for (const record of records) {
    const tsMatch = record.match(/<(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)>/);
    const timestampIso = tsMatch ? tsMatch[1] : new Date().toISOString();

    // 1. Build Version
    const buildMatch = record.match(/FileVersion:\s*([0-9.]+)/);
    if (buildMatch) {
      ctx.telemetry.buildVersion = buildMatch[1];
    }

    // 2. Shard ID
    const shardMatch = record.match(/<Update Shard Id>\s*New Shard Id:\s*([^\s.]+)/);
    if (shardMatch) {
      ctx.telemetry.shardId = shardMatch[1];
    }

    // 3. Player Handle
    const nickMatch =
      record.match(/nickname="([^"]+)"/) ||
      record.match(/<AccountLoginCharacterStatus_Character>.*?name\s+([A-Za-z0-9_-]+)/) ||
      record.match(/Player\[([A-Za-z0-9_-]+)\]/);
    if (nickMatch && nickMatch[1]) {
      ctx.telemetry.playerName = nickMatch[1];
    }

    // 4. Star System Load
    const loadSysMatch = record.match(/Loading screen for\s+(Stanton|Pyro|Nyx)\b/i);
    if (loadSysMatch) {
      const s = loadSysMatch[1].toLowerCase();
      ctx.telemetry.currentSystem = s === 'pyro' ? 'Pyro' : s === 'nyx' ? 'Nyx' : 'Stanton';
    }

    // 5. RequestLocationInventory -> active station/location
    const invLocMatch = record.match(
      /<RequestLocationInventory>.*?requested inventory for Location\[([^\]]+)\]/
    );
    if (invLocMatch) {
      const resolved = resolveGameLogLocation(invLocMatch[1]);
      if (resolved) {
        ctx.telemetry.currentLocation = resolved;
        const entry = findLocationEntry(resolved);
        if (entry?.system) {
          ctx.telemetry.currentSystem = entry.system;
        }
      }
    }

    // 6. Freight Elevator State
    const elevatorMatch = record.match(
      /<CSCLoadingPlatformManager::OnLoadingPlatformStateChanged>.*?Platform state changed to\s+([A-Za-z0-9_]+)/
    );
    if (elevatorMatch) {
      ctx.telemetry.lastFreightEvent = `Freight Elevator: ${elevatorMatch[1]}`;
    }

    // 7. Mission Phase Markers
    if (record.includes('<CLocalMissionPhaseMarker::CreateMarker>')) {
      const mId = record.match(/missionId\s*\[([^\]]+)\]/i)?.[1];
      if (mId && mId !== '00000000-0000-0000-0000-000000000000') {
        const mission = getOrCreateMission(ctx.missions, mId, timestampIso);
        const gen = record.match(/generator name\s*\[([^\]]+)\]/i)?.[1];
        const contractKey = record.match(/contract\s*\[([^\]]+)\]/i)?.[1];
        const objId = record.match(/objectiveId\s*\[([^\]]+)\]/i)?.[1];

        if (gen) mission.generatorName = gen;
        if (contractKey) parseContractKeyMetadata(contractKey, mission);

        if (objId) {
          if (objId.toLowerCase().startsWith('pickup_')) {
            mission.pickupObjectiveIds.add(objId);
          } else if (objId.toLowerCase().startsWith('dropoff_')) {
            mission.dropoffObjectiveIds.add(objId);
          }
        }
      }
    }

    // 8. Objective DataBank additions
    if (record.includes('<CObjectiveMarkerComponent::AddToPlayerDataBank>')) {
      const mId = record.match(/missionId\s*\[([^\]]+)\]/i)?.[1];
      const objId = record.match(/objectiveId\s*\[([^\]]+)\]/i)?.[1];
      if (mId && mId !== '00000000-0000-0000-0000-000000000000') {
        const mission = getOrCreateMission(ctx.missions, mId, timestampIso);
        if (objId) {
          if (objId.toLowerCase().startsWith('pickup_')) {
            mission.pickupObjectiveIds.add(objId);
          } else if (objId.toLowerCase().startsWith('dropoff_')) {
            mission.dropoffObjectiveIds.add(objId);
          }
        }
      }
    }

    // 9. HUD Notifications (Jurisdiction, Contract Accepted, Deliver/Collect SCU Objectives, Contract Finished)
    if (record.includes('<SHUDEvent_OnNotification>')) {
      const notifText = (record.match(/Added notification "([^"]+)"/)?.[1] || '').replace(/[‘’`]/g, "'");
      const mId = record.match(/MissionId:\s*\[([^\]]+)\]/i)?.[1];
      const objId = record.match(/ObjectiveId:\s*\[([^\]]*)\]/i)?.[1];

      // Jurisdiction
      const jurMatch = notifText.match(/Entered\s+(.+?)\s+Jurisdiction/i);
      if (jurMatch) {
        ctx.telemetry.jurisdiction = jurMatch[1].trim();
      }

      if (mId && mId !== '00000000-0000-0000-0000-000000000000') {
        const mission = getOrCreateMission(ctx.missions, mId, timestampIso);

        // Contract Accepted
        if (/Contract Accepted:/i.test(notifText)) {
          const cleanedName = notifText
            .replace(/^Contract Accepted:\s*/i, '')
            .replace(/<EM\d+>.*?<\/EM\d+>/gi, '')
            .replace(/[:\s]+$/, '')
            .replace(/\s{2,}/g, ' ')
            .trim();

          if (cleanedName) {
            mission.name = cleanedName;
            const inferredSys = detectSystemFromText(cleanedName);
            if (inferredSys && !mission.system) {
              mission.system = inferredSys;
            }
            const toMatch = cleanedName.match(/\bto\s+([A-Za-z0-9'\s&-]+)$/i);
            if (toMatch) {
              const resolvedDest = resolveGameLogLocation(toMatch[1]);
              if (resolvedDest) {
                mission.destinations = upsertStopHint(mission.destinations, {
                  location: resolvedDest,
                  commodity: mission.commodity,
                });
                const locEntry = findLocationEntry(resolvedDest);
                if (locEntry?.system && !mission.system) {
                  mission.system = locEntry.system;
                }
              }
            }
            const fromMatch = cleanedName.match(/\bfrom\s+([A-Za-z0-9'\s&-]+)$/i);
            if (fromMatch) {
              const resolvedOrigin = resolveGameLogLocation(fromMatch[1]);
              if (resolvedOrigin) {
                mission.pickups = upsertStopHint(mission.pickups, {
                  location: resolvedOrigin,
                  commodity: mission.commodity,
                });
                const locEntry = findLocationEntry(resolvedOrigin);
                if (locEntry?.system && !mission.system) {
                  mission.system = locEntry.system;
                }
              }
            }
          }

          if (!mission.accepted) {
            mission.accepted = true;
            mission.detectedAt = timestampIso;
            newlyAcceptedSet.add(mId);
          }
        }

        // Deliver / Collect / Pick up SCU Objective
        if (/New Objective:|Deliver\s+\d+|Collect\s+\d+|Pick\s*up\s+\d+/i.test(notifText)) {
          const cleanedObj = notifText.replace(/^New Objective:\s*/i, '').replace(/[:\s]+$/, '').trim();
          if (cleanedObj && !mission.rawObjectives.includes(cleanedObj)) {
            mission.rawObjectives.push(cleanedObj);
          }

          const objMatch = cleanedObj.match(
            /(Deliver|Drop\s*off|Collect|Pick\s*up)\s+(?:\d+\s*\/\s*)?(\d+)\s*SCU\s+of\s+(.+?)\s+(to|from|at)\s+(.+)$/i
          );
          if (objMatch) {
            const action = objMatch[1].toLowerCase();
            const scu = Number(objMatch[2]);
            const rawCommodity = objMatch[3].trim();
            const prep = objMatch[4].toLowerCase();
            const rawLocation = objMatch[5].trim();

            const commodity = resolveGameLogCommodity(rawCommodity) || rawCommodity;
            const resolvedLoc = resolveGameLogLocation(rawLocation) || rawLocation;
            const isPickup = action.startsWith('collect') || action.startsWith('pick') || prep === 'from';

            if (!mission.commodity && commodity) {
              mission.commodity = commodity;
            }

            if (isPickup) {
              mission.pickups = upsertStopHint(mission.pickups, {
                location: resolvedLoc,
                scu: scu > 0 ? scu : undefined,
                commodity,
                objectiveId: objId || undefined,
              });
            } else {
              mission.destinations = upsertStopHint(mission.destinations, {
                location: resolvedLoc,
                scu: scu > 0 ? scu : undefined,
                commodity,
                objectiveId: objId || undefined,
              });
            }

            const locEntry = findLocationEntry(resolvedLoc);
            if (locEntry?.system && !mission.system) {
              mission.system = locEntry.system;
            }
          }
        }

        // Contract Complete / Failed / Abandoned
        if (/Contract\s+(Complete|Completed|Failed|Abandoned|Withdrawn)/i.test(notifText)) {
          mission.closed = true;
        }
      }
    }
  }

  ctx.telemetry.lastUpdatedAt = new Date().toISOString();

  // Filter newlyAcceptedMissionIds to only actual hauling missions
  const haulingAcceptedIds = Array.from(newlyAcceptedSet).filter((id) => {
    const m = ctx.missions.get(id);
    return Boolean(m && isHaulingMission(m));
  });

  return { newlyAcceptedMissionIds: haulingAcceptedIds };
}

export function extractHaulingDraftsFromContext(
  ctx: GameLogParseContext,
  missionIds?: string[]
): GameLogDraft[] {
  const drafts: GameLogDraft[] = [];
  const entries = missionIds
    ? missionIds
        .map((id) => ctx.missions.get(id))
        .filter((m): m is InternalMissionAccumulator => Boolean(m))
    : Array.from(ctx.missions.values());

  for (const m of entries) {
    if (!isHaulingMission(m)) continue;
    if (!m.accepted && !m.contractKey) continue;

    const pickupSCU = m.pickups.reduce((sum, p) => sum + (p.scu || 0), 0);
    const dropoffSCU = m.destinations.reduce((sum, d) => sum + (d.scu || 0), 0);
    const totalSCU =
      pickupSCU > 0 && dropoffSCU > 0
        ? Math.max(pickupSCU, dropoffSCU)
        : dropoffSCU > 0
        ? dropoffSCU
        : pickupSCU > 0
        ? pickupSCU
        : undefined;

    const resolvedPickups: GameLogStopHint[] =
      m.pickups.length > 0
        ? [...m.pickups]
        : m.contractKeyOriginHint
        ? [{ location: m.contractKeyOriginHint, commodity: m.commodity, fromGameLog: true }]
        : [];
    const resolvedDestinations: GameLogStopHint[] =
      m.destinations.length > 0
        ? [...m.destinations]
        : m.contractKeyDestinationHint
        ? [{ location: m.contractKeyDestinationHint, commodity: m.commodity, fromGameLog: true }]
        : [];

    const pickupCountHint = Math.max(
      m.pickupCountHint || 0,
      m.pickupObjectiveIds.size,
      resolvedPickups.length
    );
    const dropoffCountHint = Math.max(
      m.dropoffCountHint || 0,
      m.dropoffObjectiveIds.size,
      resolvedDestinations.length
    );

    const paddedPickups: GameLogStopHint[] = [...resolvedPickups];
    while (paddedPickups.length < Math.max(1, pickupCountHint)) {
      paddedPickups.push({
        location: '',
        commodity: m.commodity,
        fromGameLog: false,
      });
    }

    const paddedDestinations: GameLogStopHint[] = [...resolvedDestinations];
    while (paddedDestinations.length < Math.max(1, dropoffCountHint)) {
      paddedDestinations.push({
        location: '',
        commodity: m.commodity,
        fromGameLog: false,
      });
    }

    // If 1 destination has known SCU matching totalSCU and 1 empty pickup, do NOT guess pickup SCU unless 1:1
    if (totalSCU && paddedDestinations.length === 1 && !paddedDestinations[0].scu && paddedDestinations[0].location) {
      paddedDestinations[0] = { ...paddedDestinations[0], scu: totalSCU };
    }
    if (totalSCU && paddedPickups.length === 1 && !paddedPickups[0].scu && paddedPickups[0].location) {
      paddedPickups[0] = { ...paddedPickups[0], scu: totalSCU };
    }

    drafts.push({
      missionId: m.missionId,
      contractKey: m.contractKey,
      generatorName: m.generatorName,
      name:
        m.name ||
        (m.commodity
          ? `${m.system || 'Pyro'} | ${m.commodity} Hauling Contract`
          : 'Game.log Hauling Contract'),
      system: m.system || 'Pyro',
      commodity: m.commodity,
      totalSCU,
      pickupCountHint: pickupCountHint || undefined,
      dropoffCountHint: dropoffCountHint || undefined,
      pickups: paddedPickups,
      destinations: paddedDestinations,
      rawObjectives: m.rawObjectives,
      detectedAt: m.detectedAt,
    });
  }

  return drafts.sort(
    (a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime()
  );
}

/**
 * Finds the closest matching Game.log draft for an OCR scan when the user didn't
 * open Add Contract directly from a Game.log prompt banner.
 */
export function findMatchingGameLogDraft(
  ocr: OcrContractInput,
  drafts: GameLogDraft[]
): GameLogDraft | null {
  if (!drafts.length) return null;
  if (drafts.length === 1) return drafts[0];

  let best: { draft: GameLogDraft; score: number } | null = null;
  const ocrNameLower = (ocr.name || '').toLowerCase();
  const ocrCommodityLower = (ocr.commodity || '').toLowerCase();
  const ocrLocations = new Set(
    [...ocr.pickups, ...ocr.destinations].map((s) => s.location.toLowerCase())
  );

  for (const draft of drafts) {
    let score = 0;
    if (draft.name && ocrNameLower && draft.name.toLowerCase() === ocrNameLower) {
      score += 50;
    }
    if (draft.commodity && ocrCommodityLower && draft.commodity.toLowerCase() === ocrCommodityLower) {
      score += 20;
    }
    if (draft.totalSCU && ocr.totalSCU && draft.totalSCU === ocr.totalSCU) {
      score += 25;
    }
    for (const stop of [...draft.pickups, ...draft.destinations]) {
      if (stop.location && ocrLocations.has(stop.location.toLowerCase())) {
        score += 15;
      }
    }
    if (!best || score > best.score) {
      best = { draft, score };
    }
  }

  return best && best.score >= 20 ? best.draft : null;
}

/**
 * Cross-checks OCR results against authoritative Game.log mission telemetry:
 * - Always KEEPS verified Game.log fields (name, system, commodity, totalSCU, confirmed stops).
 * - Only FILLS fields missing from Game.log using OCR (payout, maxBox, missing station names, per-stop SCU splits).
 */
export function mergeOcrWithGameLog(
  ocr: OcrContractInput,
  draft: GameLogDraft
): MergedContractData {
  const keptFromGameLog: string[] = [];
  const filledFromOcr: string[] = [];

  const finalName = draft.name && draft.name.trim() ? draft.name : ocr.name;
  if (draft.name && draft.name.trim()) keptFromGameLog.push('Name');
  else if (ocr.name) filledFromOcr.push('Name');

  const finalSystem: SystemName = draft.system || ocr.system || 'Pyro';
  if (draft.system) keptFromGameLog.push(`System (${draft.system})`);
  else if (ocr.system) filledFromOcr.push(`System (${ocr.system})`);

  const finalCommodity =
    draft.commodity && draft.commodity.trim() ? draft.commodity : ocr.commodity || 'Carbon';
  if (draft.commodity && draft.commodity.trim()) keptFromGameLog.push(`Commodity (${draft.commodity})`);
  else if (ocr.commodity) filledFromOcr.push(`Commodity (${ocr.commodity})`);

  const finalTotalSCU =
    draft.totalSCU && draft.totalSCU > 0 ? draft.totalSCU : ocr.totalSCU;
  if (draft.totalSCU && draft.totalSCU > 0) keptFromGameLog.push(`Total SCU (${draft.totalSCU})`);
  else if (ocr.totalSCU > 0) filledFromOcr.push(`Total SCU (${ocr.totalSCU})`);

  // Game.log never logs aUEC payout or max crate SCU -> always fill from OCR
  if (ocr.payout > 0) filledFromOcr.push(`Payout (${ocr.payout.toLocaleString()} aUEC)`);
  if (ocr.maxBox > 0) filledFromOcr.push(`Max Crate (${ocr.maxBox} SCU)`);

  // Merge Pickups: keep named Game.log pickups; fill unnamed/unsplit slots from OCR
  const logNamedPickups = draft.pickups.filter((p) => p.location.trim().length > 0);
  let mergedPickups: { location: string; scu: number; commodity?: string }[] = [];

  if (
    logNamedPickups.length > 0 &&
    logNamedPickups.every((p) => (p.scu || 0) > 0) &&
    logNamedPickups.length >= Math.max(1, draft.pickupCountHint || 1)
  ) {
    mergedPickups = logNamedPickups.map((p) => ({
      location: p.location,
      scu: p.scu || finalTotalSCU,
      commodity: p.commodity || finalCommodity,
    }));
    keptFromGameLog.push(`Pickups (${mergedPickups.length})`);
  } else if (ocr.pickups.length > 0) {
    mergedPickups = ocr.pickups.map((ocrStop, idx) => {
      const logMatch =
        logNamedPickups.find(
          (lp) => lp.location.toLowerCase() === ocrStop.location.toLowerCase()
        ) || logNamedPickups[idx];
      return {
        location: logMatch?.location || ocrStop.location,
        scu: (logMatch?.scu && logMatch.scu > 0 ? logMatch.scu : ocrStop.scu) || 0,
        commodity: logMatch?.commodity || ocrStop.commodity || finalCommodity,
      };
    });
    filledFromOcr.push(`Pickup Stops (${mergedPickups.length})`);
  } else if (logNamedPickups.length > 0) {
    mergedPickups = logNamedPickups.map((p) => ({
      location: p.location,
      scu: p.scu || (logNamedPickups.length === 1 ? finalTotalSCU : 0),
      commodity: p.commodity || finalCommodity,
    }));
    keptFromGameLog.push(`Pickups (${mergedPickups.length})`);
  }

  // Merge Destinations: keep verified Game.log destination(s) & SCU, fill missing stops/splits from OCR
  const logNamedDests = draft.destinations.filter((d) => d.location.trim().length > 0);
  let mergedDestinations: { location: string; scu: number; commodity?: string }[] = [];

  if (
    logNamedDests.length > 0 &&
    logNamedDests.length >= Math.max(1, draft.dropoffCountHint || 1)
  ) {
    mergedDestinations = logNamedDests.map((d, idx) => {
      const ocrMatch =
        ocr.destinations.find(
          (od) => od.location.toLowerCase() === d.location.toLowerCase()
        ) || ocr.destinations[idx];
      const fallbackSingleScu = logNamedDests.length === 1 ? finalTotalSCU : 0;
      const resolvedScu =
        d.scu && d.scu > 0 ? d.scu : ocrMatch?.scu || fallbackSingleScu;
      return {
        location: d.location,
        scu: resolvedScu,
        commodity: d.commodity || finalCommodity,
      };
    });
    keptFromGameLog.push(
      `Destination (${mergedDestinations.map((d) => d.location).join(', ')})`
    );
  } else if (ocr.destinations.length > 0) {
    mergedDestinations = ocr.destinations.map((ocrStop, idx) => {
      const logMatch =
        logNamedDests.find(
          (ld) => ld.location.toLowerCase() === ocrStop.location.toLowerCase()
        ) || logNamedDests[idx];
      return {
        location: logMatch?.location || ocrStop.location,
        scu: (logMatch?.scu && logMatch.scu > 0 ? logMatch.scu : ocrStop.scu) || 0,
        commodity: logMatch?.commodity || ocrStop.commodity || finalCommodity,
      };
    });
    filledFromOcr.push(`Destination Stops (${mergedDestinations.length})`);
  }

  return {
    name: finalName,
    payout: ocr.payout,
    maxBox: ocr.maxBox,
    commodity: finalCommodity,
    totalSCU: finalTotalSCU,
    system: finalSystem,
    pickups: mergedPickups,
    destinations: mergedDestinations,
    gameLogMissionId: draft.missionId,
    gameLogContractKey: draft.contractKey,
    mergeSummary: {
      matchedMissionId: draft.missionId,
      keptFromGameLog,
      filledFromOcr,
    },
  };
}
