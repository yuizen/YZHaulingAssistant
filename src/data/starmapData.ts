import { MapNode, SystemName, Vector3M } from '../types';
import bodiesData from './bodies.json';

type LagrangePoint = 'L1' | 'L2' | 'L3' | 'L4' | 'L5';

type BodiesSystemKey = 'STANTON' | 'PYRO' | 'NYX';

/**
 * Exact system-relative coordinates (meters) pulled directly from:
 * - VerseGuide live desktop/bodies.json (2026-11-14T06:50:55.679Z) — planets & moons
 *   Copyright (c) 2026 LordSkippy and the VerseGuide contributors (https://verseguide.com)
 *   PolyForm Noncommercial License 1.0.0
 * - Valalol/Star-Citizen-Navigation Database.json — Stanton L1–L5 exact meter vectors
 *   (captures real in-game anomalies like ARC-L3 at -160° and ARC-L* z = +8,077 m)
 * - TheBanjolorian/7hills-link places.json (LIVE dump 2026-11) — Pyro L1–L5 stations,
 *   Stanton/Pyro/Nyx jump gateways, Nyx II & Nyx III (0.001 Gm / 1,000 km precision)
 */
const EXACT_COORDS_M: Record<string, Vector3M> = {
  // Stanton Lagrange stations (exact meters)
  hur_l1: { x: 11565411328, y: 0, z: 0 },
  hur_l2: { x: 14135502848, y: 0, z: 0 },
  hur_l3: { x: -12850457600, y: -1123, z: 0 },
  hur_l4: { x: 6425228288, y: 11128823808, z: 0 },
  hur_l5: { x: 6425227776, y: -11128823808, z: 0 },
  cru_l1: { x: -17065957376, y: -2398464000, z: 0 },
  cru_l4: { x: -7173168640, y: -17754204160, z: 0 },
  cru_l5: { x: -11789008988, y: 15089246107, z: 0 },
  arc_l1: { x: 16729134637, y: -19937006925, z: 8077 },
  arc_l2: { x: 20446718503, y: -24367450991, z: 8077 },
  arc_l3: { x: -25043446884, y: 14458841788, z: 8077 }, // real SC angle: -160° (not -180°)
  arc_l4: { x: 28478354916, y: 5021502483, z: 8077 },
  arc_l5: { x: -9890422516, y: -27173732225, z: 8077 },
  mic_l1: { x: 20215824238, y: 33467065008, z: 0 },
  mic_l2: { x: 24708827153, y: 40905202459, z: 0 },
  mic_l3: { x: -22457170266, y: -37187612396, z: 0 },
  mic_l4: { x: -20971933230, y: 38045504032, z: 0 },
  mic_l5: { x: 43435204288, y: -851406956, z: 0 },

  // Pyro Lagrange stations (LIVE dump 2026-11, captures Checkmate at +50° rather than +60°)
  checkmate: { x: 10577000000, y: -968000000, z: 0 },
  starlight_bloom: { x: -14611000000, y: 6575000000, z: 0 },
  patch_city: { x: 14542000000, y: -10269000000, z: 0 },
  gaslight: { x: -4305000000, y: -47034000000, z: 0 },
  rods_v: { x: 41429000000, y: -11279000000, z: 0 },
  rats_nest_v: { x: -42315000000, y: -7286000000, z: 0 },
  endgame: { x: 52161000000, y: -44126000000, z: 0 },
  dudley_daughters: { x: -62036000000, y: -28626000000, z: 0 },
  megumi: { x: 29122000000, y: 61805000000, z: 0 },

  // Stanton jump gateways (LIVE dump 2026-11)
  pyro_gateway_stanton: { x: 3310000000, y: -27979000000, z: 0 },
  terra_gateway_stanton: { x: 51118000000, y: -5270000000, z: 0 },
  magnus_gateway_stanton: { x: -62284000000, y: 23468000000, z: 0 },

  // Pyro jump gateways (Stanton exact meters; Nyx LIVE dump 2026-11)
  stanton_gateway_pyro: { x: 34178594702, y: 40592016063, z: 5999 },
  nyx_gateway_pyro: { x: -35276000000, y: -36052000000, z: 0 },

  // Nyx planets & jump gateways (LIVE dump 2026-11; Nyx I uses VerseGuide bodies.json)
  nyx_ii: { x: -3591000000, y: 9867000000, z: 0 },
  nyx_iii: { x: -29110000000, y: -24426000000, z: 0 },
  pyro_gateway_nyx: { x: -12000000000, y: 20785000000, z: 0 },
  castra_gateway_nyx: { x: -13500000000, y: -23383000000, z: 0 },
};

function getVerseGuideBodyCoords(systemKey: BodiesSystemKey, bodyKey: string): Vector3M | undefined {
  const sys = (bodiesData.systems as Record<string, Record<string, { bx: number; by: number; bz: number }>>)[systemKey];
  const entry = sys?.[bodyKey];
  if (!entry) return undefined;
  return { x: Math.round(entry.bx), y: Math.round(entry.by), z: Math.round(entry.bz) };
}

/**
 * Derives a top-level Lagrange station MapNode, preferring exact game-file coordsM
 * from EXACT_COORDS_M and falling back to orbital L1–L5 geometry only if absent.
 */
function makeLagrangeNode(
  parent: MapNode,
  point: LagrangePoint,
  opts: {
    id: string;
    name: string;
    faction: string;
    security: MapNode['security'];
    cargoElevator: 'external' | 'internal';
    description: string;
    l1l2Fraction?: number;
  }
): MapNode {
  const px = parent.coordsM ? parent.coordsM.x : parent.realGm * 1e9 * Math.cos(parent.angle);
  const py = parent.coordsM ? parent.coordsM.y : parent.realGm * 1e9 * Math.sin(parent.angle);
  const pz = parent.coordsM ? parent.coordsM.z : 0;

  const rM = Math.hypot(px, py);
  const baseAngle = Math.atan2(py, px);
  const frac = opts.l1l2Fraction ?? 0.10;

  let r2 = rM;
  let angle2 = baseAngle;
  let orbitRadius2 = parent.orbitRadius;

  if (point === 'L1') {
    r2 = rM * (1 - frac);
    orbitRadius2 = Math.round(parent.orbitRadius * (1 - frac));
  } else if (point === 'L2') {
    r2 = rM * (1 + frac);
    orbitRadius2 = Math.round(parent.orbitRadius * (1 + frac));
  } else if (point === 'L3') {
    angle2 = baseAngle + Math.PI;
  } else if (point === 'L4') {
    angle2 = baseAngle + Math.PI / 3;
  } else if (point === 'L5') {
    angle2 = baseAngle - Math.PI / 3;
  }

  const exact = EXACT_COORDS_M[opts.id];
  const finalCoords: Vector3M = exact ?? {
    x: Math.round(r2 * Math.cos(angle2)),
    y: Math.round(r2 * Math.sin(angle2)),
    z: pz,
  };
  const finalR = Math.hypot(finalCoords.x, finalCoords.y);
  const finalAngle = Math.atan2(finalCoords.y, finalCoords.x);
  const parentR = Math.max(rM, 1);
  const finalOrbitRadius = Math.round(parent.orbitRadius * (finalR / parentR));

  const realGm = Math.round((finalR / 1e9) * 100) / 100;
  const realAU = Math.round((realGm / 149.6) * 100) / 100;

  return {
    id: opts.id,
    name: opts.name,
    system: parent.system,
    type: 'station',
    parentPlanet: parent.name,
    orbitRadius: finalOrbitRadius,
    realGm,
    realAU,
    angle: Number(finalAngle.toFixed(4)),
    coordsM: finalCoords,
    color: opts.cargoElevator === 'external' ? '#d98a2b' : '#94a0ac',
    size: opts.cargoElevator === 'external' ? 6 : 5,
    security: opts.security,
    faction: opts.faction,
    cargoElevator: opts.cargoElevator,
    description: opts.description,
  };
}

function appendLagrangeNodes(
  system: SystemName,
  baseNodes: MapNode[],
  specs: Array<{
    parentId: string;
    point: LagrangePoint;
    id: string;
    name: string;
    faction: string;
    security: MapNode['security'];
    cargoElevator: 'external' | 'internal';
    description: string;
    l1l2Fraction?: number;
  }>
): MapNode[] {
  const byId = new Map(baseNodes.map((n) => [n.id, n]));
  const extra: MapNode[] = [];
  for (const spec of specs) {
    const parent = byId.get(spec.parentId);
    if (!parent) {
      throw new Error(`Missing parent planet "${spec.parentId}" in ${system} starmap`);
    }
    extra.push(makeLagrangeNode(parent, spec.point, spec));
  }
  return [...baseNodes, ...extra];
}

const RAW_STARMAP_SYSTEMS: Record<SystemName, { name: string; starColor: string; description: string; nodes: MapNode[] }> = {
  Stanton: {
    name: 'Stanton',
    starColor: '#f59e0b',
    description: 'Corporate-owned star system with 4 colonized planetary realms, orbital stations, and trade hubs.',
    nodes: [
      {
        id: 'hurston',
        name: 'Hurston',
        system: 'Stanton',
        type: 'planet',
        orbitRadius: 110,
        realGm: 12.85,
        realAU: 0.09,
        angle: 0.0,
        coordsM: { x: 12850457093, y: 0, z: 0 },
        color: '#94a3b8',
        size: 14,
        security: 'Medium',
        faction: 'Hurston Dynamics',
        description: 'Industrial megaworld owned by Hurston Dynamics. Orbit: 12.85 Gm (0.09 AU).',
        subStations: [
          { id: 'everus', name: 'Everus Harbor', type: 'station', faction: 'Hurston Dynamics', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'external', description: 'Primary orbital cargo transfer station with External & Internal Cargo Elevators.' },
          { id: 'lorville_cbd', name: 'Lorville - CBD Freight Elevator', type: 'city', faction: 'Hurston Dynamics', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'internal', description: 'Central Business District high-security cargo elevator.' },
          { id: 'lorville_teasa', name: 'Lorville - Teasa Spaceport', type: 'city', faction: 'Hurston Dynamics', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'internal', description: 'Main interstellar hangars and freight reception.' },
          { id: 'edmond', name: 'HDMS-Edmond', type: 'outpost', faction: 'Hurston Dynamics', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'internal', description: 'Surface mining outpost on Ita moon.' },
          { id: 'woodruff', name: 'HDMS-Woodruff', type: 'outpost', faction: 'Hurston Dynamics', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'internal', description: 'Surface logistics outpost on Ita moon.' },
          { id: 'perlman', name: 'HDMS-Perlman', type: 'outpost', faction: 'Hurston Dynamics', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'internal', description: 'Deep-bore extraction facility on Magda.' },
          { id: 'hahn', name: 'HDMS-Hahn', type: 'outpost', faction: 'Hurston Dynamics', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'internal', description: 'Survey and logistics base on Magda.' },
          { id: 'bezdek', name: 'HDMS-Bezdek', type: 'outpost', faction: 'Hurston Dynamics', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'internal', description: 'Laranite extraction outpost on Arial.' },
          { id: 'lathan', name: 'HDMS-Lathan', type: 'outpost', faction: 'Hurston Dynamics', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'internal', description: 'Heavy mineral quarry on Arial.' },
          { id: 'anderson', name: 'HDMS-Anderson', type: 'outpost', faction: 'Hurston Dynamics', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'internal', description: 'Heavy mining outpost on Aberdeen.' },
          { id: 'norgaard', name: 'HDMS-Norgaard', type: 'outpost', faction: 'Hurston Dynamics', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'internal', description: 'Southern extraction base on Aberdeen.' },
          { id: 'stanhope', name: 'HDMS-Stanhope', type: 'outpost', faction: 'Hurston Dynamics', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'internal', description: 'Planetary surface scrap processing yard.' },
          { id: 'thedus', name: 'HDMS-Thedus', type: 'outpost', faction: 'Hurston Dynamics', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'internal', description: 'Savannah agricultural research outpost.' },
          { id: 'orinth', name: 'Reclamation & Disposal Orinth', type: 'settlement', faction: 'Independent', distanceGm: 12.85, distanceAU: 0.09, cargoElevator: 'internal', description: 'Independent wasteland scrap yard.' },
        ],
      },
      {
        id: 'crusader',
        name: 'Crusader',
        system: 'Stanton',
        type: 'planet',
        orbitRadius: 180,
        realGm: 19.15,
        realAU: 0.13,
        angle: -3.002,
        coordsM: { x: -18962176000, y: -2664960000, z: 0 },
        color: '#e2e8f0',
        size: 17,
        security: 'Medium',
        faction: 'Crusader Industries',
        description: 'Breathtaking gas giant with floating cloud platforms and planetary shipyard. Orbit: 19.15 Gm (0.13 AU).',
        subStations: [
          { id: 'seraphim', name: 'Seraphim Station', type: 'station', faction: 'Crusader Industries', distanceGm: 19.15, distanceAU: 0.13, cargoElevator: 'external', description: 'High orbital transfer station equipped with External & Internal Cargo Elevators.' },
          { id: 'orison_cloudview', name: 'Orison - Cloudview Freight Center', type: 'city', faction: 'Crusader Industries', distanceGm: 19.15, distanceAU: 0.13, cargoElevator: 'internal', description: 'Cloud platform commercial cargo center.' },
          { id: 'orison_spaceport', name: 'Orison - August Dunlow Spaceport', type: 'city', faction: 'Crusader Industries', distanceGm: 19.15, distanceAU: 0.13, cargoElevator: 'internal', description: 'August Dunlow commercial spaceport and freight hangars.' },
          { id: 'grimhex', name: 'Grim HEX', type: 'station', faction: 'Independent', distanceGm: 19.15, distanceAU: 0.13, cargoElevator: 'internal', description: 'Hollow asteroid outlaw hub in Yela’s ring — Internal Cargo Elevator ONLY.' },
          { id: 'brios', name: "Brio's Breaker Yard", type: 'settlement', faction: 'Independent', distanceGm: 19.15, distanceAU: 0.13, cargoElevator: 'internal', description: 'Infamous unregulated salvage post on Daymar.' },
          { id: 'arccorp_141', name: 'ArcCorp Mining Area 141', type: 'outpost', faction: 'ArcCorp', distanceGm: 19.15, distanceAU: 0.13, cargoElevator: 'internal', description: 'Daymar mineral extraction outpost.' },
          { id: 'shubin_scd1', name: 'Shubin Mining Facility SCD-1', type: 'outpost', faction: 'Lawful', distanceGm: 19.15, distanceAU: 0.13, cargoElevator: 'internal', description: 'Daymar surface mineral processing station.' },
          { id: 'kudre_ore', name: 'Kudre Ore', type: 'outpost', faction: 'Independent', distanceGm: 19.15, distanceAU: 0.13, cargoElevator: 'internal', description: 'Subterranean ore shaft outpost on Daymar.' },
          { id: 'tram_myers', name: 'Tram & Myers Mining', type: 'outpost', faction: 'Lawful', distanceGm: 19.15, distanceAU: 0.13, cargoElevator: 'internal', description: 'Major mineral processing facility on Cellin.' },
          { id: 'terra_mills', name: 'Terra Mills HydroFarm', type: 'outpost', faction: 'Lawful', distanceGm: 19.15, distanceAU: 0.13, cargoElevator: 'internal', description: 'Hydroponic agricultural facility on Cellin.' },
        ],
      },
      {
        id: 'arccorp',
        name: 'ArcCorp',
        system: 'Stanton',
        type: 'planet',
        orbitRadius: 245,
        realGm: 28.92,
        realAU: 0.19,
        angle: -0.873,
        coordsM: { x: 18587664740, y: -22151916920, z: 0 },
        color: '#cbd5e1',
        size: 13,
        security: 'Medium',
        faction: 'ArcCorp',
        description: 'Complete ecumenopolis planet covered entirely by industrial megalopolises. Orbit: 28.92 Gm (0.19 AU).',
        subStations: [
          { id: 'baijini', name: 'Baijini Point', type: 'station', faction: 'ArcCorp', distanceGm: 28.92, distanceAU: 0.19, cargoElevator: 'external', description: 'Orbital customs & freight gateway with External & Internal Cargo Elevators.' },
          { id: 'area18_ionorth', name: 'Area18 - IO-North Tower', type: 'city', faction: 'ArcCorp', distanceGm: 28.92, distanceAU: 0.19, cargoElevator: 'internal', description: 'Central freight elevator in the Area18 trade sector.' },
          { id: 'area18_riker', name: 'Area18 - Riker Memorial Spaceport', type: 'city', faction: 'ArcCorp', distanceGm: 28.92, distanceAU: 0.19, cargoElevator: 'internal', description: 'Main commercial spaceport of ArcCorp.' },
          { id: 'mining_045', name: 'Mining Area 045', type: 'outpost', faction: 'ArcCorp', distanceGm: 28.92, distanceAU: 0.19, cargoElevator: 'internal', description: 'Mineral quarry on iridescent moon Wala.' },
          { id: 'mining_048', name: 'Mining Area 048', type: 'outpost', faction: 'ArcCorp', distanceGm: 28.92, distanceAU: 0.19, cargoElevator: 'internal', description: 'Logistics and mining station on Wala.' },
          { id: 'mining_056', name: 'Mining Area 056', type: 'outpost', faction: 'ArcCorp', distanceGm: 28.92, distanceAU: 0.19, cargoElevator: 'internal', description: 'Heavy mineral extraction facility on Wala.' },
          { id: 'samson_salvage', name: "Samson & Son's Salvage", type: 'settlement', faction: 'Independent', distanceGm: 28.92, distanceAU: 0.19, cargoElevator: 'internal', description: 'Wala surface salvage yard.' },
          { id: 'shubin_sal2', name: 'Shubin Mining Facility SAL-2', type: 'outpost', faction: 'Lawful', distanceGm: 28.92, distanceAU: 0.19, cargoElevator: 'internal', description: 'Lyria cryo-mining outpost extracting Agricium.' },
          { id: 'shubin_sal5', name: 'Shubin Mining Facility SAL-5', type: 'outpost', faction: 'Lawful', distanceGm: 28.92, distanceAU: 0.19, cargoElevator: 'internal', description: 'Lyria mineral depot and freight staging terminal.' },
        ],
      },
      {
        id: 'microtech',
        name: 'microTech',
        system: 'Stanton',
        type: 'planet',
        orbitRadius: 310,
        realGm: 43.44,
        realAU: 0.29,
        angle: 1.027,
        coordsM: { x: 22462085252, y: 37185744965, z: 0 },
        color: '#93c5fd',
        size: 15,
        security: 'High',
        faction: 'microTech',
        description: 'Frigid tundra and high-tech corporate paradise. Orbit: 43.44 Gm (0.29 AU).',
        subStations: [
          { id: 'tressler', name: 'Port Tressler', type: 'station', faction: 'microTech', distanceGm: 43.44, distanceAU: 0.29, cargoElevator: 'external', description: 'Primary orbital cargo terminal with External & Internal Cargo Elevators.' },
          { id: 'newbabbage_commons', name: 'New Babbage - Commons Freight Deck', type: 'city', faction: 'microTech', distanceGm: 43.44, distanceAU: 0.29, cargoElevator: 'internal', description: 'Subterranean luxury cargo distribution deck.' },
          { id: 'newbabbage_spaceport', name: 'New Babbage - Interstellar Spaceport', type: 'city', faction: 'microTech', distanceGm: 43.44, distanceAU: 0.29, cargoElevator: 'internal', description: 'Main interstellar spaceport and hangar bays.' },
          { id: 'rayari_cantwell', name: 'Rayari Cantwell Research', type: 'outpost', faction: 'microTech', distanceGm: 43.44, distanceAU: 0.29, cargoElevator: 'internal', description: 'Bio-scientific laboratory outpost on Clio.' },
          { id: 'rayari_mcgrath', name: 'Rayari McGrath Research', type: 'outpost', faction: 'microTech', distanceGm: 43.44, distanceAU: 0.29, cargoElevator: 'internal', description: 'Cryo-botany research post on Clio.' },
          { id: 'rayari_anvik', name: 'Rayari Anvik Research', type: 'outpost', faction: 'microTech', distanceGm: 43.44, distanceAU: 0.29, cargoElevator: 'internal', description: 'Sub-zero surface laboratory on Calliope.' },
          { id: 'rayari_kaltag', name: 'Rayari Kaltag Research', type: 'outpost', faction: 'microTech', distanceGm: 43.44, distanceAU: 0.29, cargoElevator: 'internal', description: 'Cryogenic storage depot on Calliope.' },
          { id: 'shubin_spmc1', name: 'Shubin Processing Facility SPMC-1', type: 'outpost', faction: 'Lawful', distanceGm: 43.44, distanceAU: 0.29, cargoElevator: 'internal', description: 'Heavy mineral processing on Calliope.' },
          { id: 'buds_growery', name: "Bud's Growery", type: 'outpost', faction: 'Independent', distanceGm: 43.44, distanceAU: 0.29, cargoElevator: 'internal', description: 'Agricultural dome outpost on Euterpe.' },
          { id: 'shubin_sm010', name: 'Shubin Mining Facility SM0-10', type: 'outpost', faction: 'Lawful', distanceGm: 43.44, distanceAU: 0.29, cargoElevator: 'internal', description: 'Mountain mineral extraction outpost on microTech.' },
          { id: 'shubin_sm013', name: 'Shubin Mining Facility SM0-13', type: 'outpost', faction: 'Lawful', distanceGm: 43.44, distanceAU: 0.29, cargoElevator: 'internal', description: 'Glacial valley mining depot on microTech.' },
          { id: 'ghost_hollow', name: 'Ghost Hollow', type: 'settlement', faction: 'Independent', distanceGm: 43.44, distanceAU: 0.29, cargoElevator: 'internal', description: 'Derelict Reclaimer settlement in the forest.' },
        ],
      },
      {
        id: 'pyro_gateway_stanton',
        name: 'Pyro Gateway',
        system: 'Stanton',
        type: 'gateway',
        orbitRadius: 235,
        realGm: 28.17,
        realAU: 0.19,
        angle: -1.453,
        coordsM: EXACT_COORDS_M.pyro_gateway_stanton,
        color: '#a855f7',
        size: 9,
        security: 'Low',
        faction: 'Inter-System Authority',
        cargoElevator: 'external',
        description: 'Stanton jump point station linking directly into the Pyro star system (0.19 AU / 28.17 Gm, LIVE dump 2026-11), equipped with External & Internal Cargo Elevators.',
      },
      {
        id: 'nyx_gateway_stanton',
        name: 'Nyx Gateway',
        system: 'Stanton',
        type: 'gateway',
        orbitRadius: 290,
        realGm: 39.2,
        realAU: 0.26,
        angle: 3.45,
        color: '#a855f7',
        size: 9,
        security: 'Low',
        faction: 'Inter-System Authority',
        cargoElevator: 'external',
        description: 'Stanton jump point station navigating directly into the Nyx system (0.26 AU / 39.2 Gm est.), equipped with External & Internal Cargo Elevators.',
      },
      {
        id: 'terra_gateway_stanton',
        name: 'Terra Gateway',
        system: 'Stanton',
        type: 'gateway',
        orbitRadius: 325,
        realGm: 51.39,
        realAU: 0.34,
        angle: -0.1027,
        coordsM: EXACT_COORDS_M.terra_gateway_stanton,
        color: '#38bdf8',
        size: 8,
        security: 'High',
        faction: 'Inter-System Authority',
        cargoElevator: 'external',
        description: 'High-security jump gate linking the Stanton commercial sector to Terra (0.34 AU / 51.39 Gm, LIVE dump 2026-11), equipped with External & Internal Cargo Elevators.',
      },
      {
        id: 'magnus_gateway_stanton',
        name: 'Magnus Gateway',
        system: 'Stanton',
        type: 'gateway',
        orbitRadius: 345,
        realGm: 66.56,
        realAU: 0.44,
        angle: 2.7813,
        coordsM: EXACT_COORDS_M.magnus_gateway_stanton,
        color: '#38bdf8',
        size: 8,
        security: 'Medium',
        faction: 'Inter-System Authority',
        cargoElevator: 'external',
        description: 'Industrial transport corridor connecting Stanton to Magnus system (0.44 AU / 66.56 Gm, LIVE dump 2026-11), equipped with External & Internal Cargo Elevators.',
      },
    ],
  },

  // ==========================================
  // PYRO SYSTEM (VerseGuide Database)
  // Source: desktop/bodies.json (2026-11-14, SC 5.0.0)
  // ==========================================
  Pyro: {
    name: 'Pyro',
    starColor: '#f97316',
    description: 'Volatile flare star system (in-game radius ~68.3 Gm to Terminus). Coordinates synced from VerseGuide bodies.json (SC 5.0.0).',
    nodes: [
      {
        id: 'pyro_i',
        name: 'Pyro I',
        system: 'Pyro',
        type: 'planet',
        orbitRadius: 65,
        realGm: 8.27,
        realAU: 0.06,
        angle: -2.849,
        coordsM: { x: -7920920778, y: -2386976521, z: 0 },
        color: '#f87171',
        size: 9,
        security: 'Lawless',
        faction: 'Unclaimed',
        description: 'Scorched, irradiated world closest to the volatile Pyro flare star (0.06 AU / 8.27 Gm).',
        subStations: [
          { id: 'flarewatch', name: 'Flarewatch Depot', type: 'outpost', faction: 'Independent', distanceGm: 8.27, distanceAU: 0.06, cargoElevator: 'internal', description: 'Reinforced bunker monitoring solar flares.' },
          { id: 'scorched_reach', name: 'Scorched Reach', type: 'outpost', faction: 'Independent', distanceGm: 8.27, distanceAU: 0.06, cargoElevator: 'internal', description: 'Subterranean lava tube mining outpost.' },
          { id: 'caliban_gateway', name: 'Caliban Gateway', type: 'gateway', faction: 'Independent', distanceGm: 9.0, distanceAU: 0.06, cargoElevator: 'internal', description: 'Inner corridor jump point to Caliban.' },
        ],
      },
      {
        id: 'monox',
        name: 'Monox (Pyro II)',
        system: 'Pyro',
        type: 'planet',
        orbitRadius: 115,
        realGm: 10.62,
        realAU: 0.07,
        angle: -0.964,
        coordsM: { x: 6057267193, y: -8724931007, z: 0 },
        color: '#fbbf24',
        size: 13,
        security: 'Lawless',
        faction: 'Contested (Headhunters / XenoThreat / CfP)',
        description: 'Arid canyon world in Pyro II orbit (0.07 AU / 10.62 Gm). Checkmate Station sits at its L4 Lagrange point.',
        subStations: [
          { id: 'sunset_mesa', name: 'Sunset Mesa', type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 10.62, distanceAU: 0.07, cargoElevator: 'internal', description: 'CfP agricultural and trading settlement atop red sandstone.' },
          { id: 'arid_reach', name: 'Arid Reach', type: 'settlement', faction: 'Headhunters', distanceGm: 10.62, distanceAU: 0.07, cargoElevator: 'internal', description: 'Headhunters garrison and scrap market.' },
          { id: 'slowburn', name: 'Slowburn Depot', type: 'outpost', faction: 'XenoThreat', distanceGm: 10.62, distanceAU: 0.07, cargoElevator: 'internal', description: 'Underground munitions caching post.' },
          { id: 'yangs_place', name: "Yang's Place", type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 10.62, distanceAU: 0.07, cargoElevator: 'internal', description: 'Homestead trading hydroponic food.' },
          { id: 'ostlers_claim', name: "Ostler's Claim", type: 'outpost', faction: 'Headhunters', distanceGm: 10.62, distanceAU: 0.07, cargoElevator: 'internal', description: 'Scrap processing and salvage yard.' },
          { id: 'last_ditch', name: 'Last Ditch', type: 'settlement', faction: 'XenoThreat', distanceGm: 10.62, distanceAU: 0.07, cargoElevator: 'internal', description: 'Defensive compound guarding western canyons.' },
          { id: 'jacksons_swap', name: "Jackson's Swap", type: 'outpost', faction: 'Citizens for Prosperity', distanceGm: 10.62, distanceAU: 0.07, cargoElevator: 'internal', description: 'Open-air barter exchange.' },
          { id: 'rustville', name: 'Rustville', type: 'settlement', faction: 'Independent', distanceGm: 10.62, distanceAU: 0.07, cargoElevator: 'internal', description: 'Neutral shantytown built around crashed Hull D.' },
          { id: 'sandstone_ridge', name: 'Sandstone Ridge', type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 10.62, distanceAU: 0.07, cargoElevator: 'internal', description: 'Moisture farming and ore depot.' },
        ],
      },
      {
        id: 'akiro_cluster',
        name: 'Akiro Cluster (Belt Alpha)',
        system: 'Pyro',
        type: 'station',
        orbitRadius: 140,
        realGm: 14.5,
        realAU: 0.10,
        angle: 2.1,
        color: '#94a3b8',
        size: 8,
        security: 'Lawless',
        faction: 'Independent Prospectors',
        description: 'Dense asteroid cluster with raw gemstone and laranite deposits (0.10 AU / 14.5 Gm est.).',
        subStations: [
          { id: 'akiro_station', name: 'Akiro Cluster Station', type: 'station', faction: 'Independent', distanceGm: 14.5, distanceAU: 0.10, cargoElevator: 'internal', description: 'Belt Alpha asteroid prospector depot.' },
        ],
      },
      {
        id: 'bloom',
        name: 'Bloom (Pyro III)',
        system: 'Pyro',
        type: 'planet',
        orbitRadius: 165,
        realGm: 17.80,
        realAU: 0.12,
        angle: 2.701,
        coordsM: { x: -16103894524, y: 7587938620, z: 0 },
        color: '#6ee7b7',
        size: 14,
        security: 'Lawless',
        faction: 'Headhunters / CfP',
        description: 'Mineral-rich world orbited by Orbituary, Patch City (L3), and Starlight Service Station (L1) (0.12 AU / 17.80 Gm).',
        subStations: [
          { id: 'orbituary', name: 'Orbituary', type: 'station', faction: 'Independent', distanceGm: 17.80, distanceAU: 0.12, cargoElevator: 'external', description: 'High-orbit waypoint above Bloom (Pyro III) with External & Internal Cargo Elevators.' },
          { id: 'golden_riviera', name: 'The Golden Riviera', type: 'settlement', faction: 'Headhunters', distanceGm: 17.80, distanceAU: 0.12, cargoElevator: 'internal', description: 'Headhunters trade compound.' },
          { id: 'the_yard', name: 'The Yard', type: 'settlement', faction: 'Headhunters', distanceGm: 17.80, distanceAU: 0.12, cargoElevator: 'internal', description: 'Massive chop shop and component market.' },
          { id: 'narenas_rest', name: "Narena's Rest", type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 17.80, distanceAU: 0.12, cargoElevator: 'internal', description: 'Peaceful trading commune.' },
          { id: 'windfall', name: 'Windfall', type: 'settlement', faction: 'Headhunters', distanceGm: 17.80, distanceAU: 0.12, cargoElevator: 'internal', description: 'Fortified base over mineral veins.' },
          { id: 'carvers_ridge', name: "Carver's Ridge", type: 'settlement', faction: 'Headhunters', distanceGm: 17.80, distanceAU: 0.12, cargoElevator: 'internal', description: 'High-elevation watchpost.' },
          { id: 'shadowfall', name: 'Shadowfall', type: 'settlement', faction: 'XenoThreat', distanceGm: 17.80, distanceAU: 0.12, cargoElevator: 'internal', description: 'Concealed raider camp.' },
          { id: 'bueno_ravine', name: 'Bueno Ravine', type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 17.80, distanceAU: 0.12, cargoElevator: 'internal', description: 'CfP agricultural and water depot.' },
          { id: 'prospect_depot', name: 'Prospect Depot', type: 'outpost', faction: 'XenoThreat', distanceGm: 17.80, distanceAU: 0.12, cargoElevator: 'internal', description: 'Automated mineral collection warehouse.' },
          { id: 'frigid_knot', name: 'Frigid Knot', type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 17.80, distanceAU: 0.12, cargoElevator: 'internal', description: 'Alpine outpost with cold storage.' },
          { id: 'shepherds_rest', name: "Shepherd's Rest", type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 17.80, distanceAU: 0.12, cargoElevator: 'internal', description: 'Refugee and pilot respite post.' },
          { id: 'timberline', name: 'Timberline', type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 17.80, distanceAU: 0.12, cargoElevator: 'internal', description: 'Forest-edge construction material depot.' },
          { id: 'mount_vesper', name: 'Mount Vesper', type: 'settlement', faction: 'Independent', distanceGm: 17.80, distanceAU: 0.12, cargoElevator: 'internal', description: 'High-altitude relay tower.' },
        ],
      },
      {
        id: 'pyro_iv',
        name: 'Pyro IV',
        system: 'Pyro',
        type: 'planet',
        orbitRadius: 215,
        realGm: 43.23,
        realAU: 0.29,
        angle: -1.657,
        coordsM: { x: -3704137184, y: -43071659033, z: 0 },
        color: '#cbd5e1',
        size: 11,
        security: 'Lawless',
        faction: 'Independent / Headhunters',
        description: 'Shattered rocky world orbiting near Pyro V (~0.38 Gm separation) (0.29 AU / 43.23 Gm).',
        subStations: [
          { id: 'fallow_field', name: 'Fallow Field', type: 'settlement', faction: 'Headhunters', distanceGm: 43.23, distanceAU: 0.29, cargoElevator: 'internal', description: 'Crater-edge salvage settlement.' },
          { id: 'dingers_depot', name: "Dinger's Depot", type: 'outpost', faction: 'XenoThreat', distanceGm: 43.23, distanceAU: 0.29, cargoElevator: 'internal', description: 'Heavily protected underground bunker.' },
          { id: 'chawlas_beach', name: "Chawla's Beach", type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 43.23, distanceAU: 0.29, cargoElevator: 'internal', description: 'Coastline silt mining and refining station.' },
          { id: 'sacrens_plot', name: "Sacren's Plot", type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 43.23, distanceAU: 0.29, cargoElevator: 'internal', description: 'Small homestead trading in crystals.' },
          { id: 'goners_deal', name: "Goner's Deal", type: 'outpost', faction: 'Headhunters', distanceGm: 43.23, distanceAU: 0.29, cargoElevator: 'internal', description: 'Smugglers’ drop-off point.' },
          { id: 'farro_datacenter_iv', name: 'Farro Data Center IV', type: 'datacenter', faction: 'Independent', distanceGm: 43.23, distanceAU: 0.29, cargoElevator: 'internal', description: 'Sub-surface cryogenic mainframe.' },
          { id: 'jagged_crest', name: 'Jagged Crest', type: 'outpost', faction: 'Independent', distanceGm: 43.23, distanceAU: 0.29, cargoElevator: 'internal', description: 'Rift-side surveyor station.' },
        ],
      },
      {
        id: 'pyro_v',
        name: 'Pyro V (Gas Giant & Moons)',
        system: 'Pyro',
        type: 'planet',
        orbitRadius: 265,
        realGm: 42.94,
        realAU: 0.29,
        angle: -1.662,
        coordsM: { x: -3912426376, y: -42758732323, z: 0 },
        color: '#f97316',
        size: 19,
        security: 'Lawless',
        faction: 'Independent Gas Refineries',
        description: 'Massive gas giant with Gaslight station and 6 moons (Ignis, Vatra, Adir, Fairo, Fuego, Vuur) (0.29 AU / 42.94 Gm).',
        subStations: [
          { id: 'ignis_ashland', name: 'Ashland', type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Volcanic ash filtration on Ignis.' },
          { id: 'ignis_kabir', name: "Kabir's Post", type: 'outpost', faction: 'Headhunters', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Basalt quarry lookout on Ignis.' },
          { id: 'ignis_cinder', name: 'Cinder Flat', type: 'outpost', faction: 'Independent', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Landing field on Ignis.' },
          { id: 'vatra_seers', name: "Seer's Canyon", type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Sulfur-harvesting commune on Vatra.' },
          { id: 'vatra_basin', name: 'Vatra Magma Basin', type: 'outpost', faction: 'Independent', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'High-temperature industrial foundry.' },
          { id: 'vatra_sulfur', name: 'Sulfur Springs', type: 'outpost', faction: 'Independent', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Chemical extraction post.' },
          { id: 'adir_outpost', name: 'Adir Outpost', type: 'outpost', faction: 'Headhunters', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Fortified crater bunker on Adir.' },
          { id: 'adir_iron_ridge', name: 'Iron Ridge', type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Iron and titanium strip-mining compound.' },
          { id: 'adir_crater', name: 'Crater Depot', type: 'outpost', faction: 'Headhunters', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Vehicle repair and ground hangars.' },
          { id: 'fairo_scrap', name: 'Fairo Scrap Yard', type: 'outpost', faction: 'XenoThreat', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Ship dismantling yard on Fairo.' },
          { id: 'fairo_faultline', name: 'Faultline', type: 'outpost', faction: 'XenoThreat', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Trench outpost guarding scrap metal.' },
          { id: 'fuego_refinery', name: 'Fuego Refinery', type: 'outpost', faction: 'Independent', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Geothermal refinery on Fuego.' },
          { id: 'fuego_geyser', name: 'Geyser Flats', type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Steam turbine power settlement.' },
          { id: 'vuur_hub', name: 'Vuur Data Hub', type: 'datacenter', faction: 'Independent', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Cryogenic datacenter on moon Vuur.' },
          { id: 'vuur_frostpoint', name: 'Frostpoint', type: 'outpost', faction: 'Independent', distanceGm: 42.94, distanceAU: 0.29, cargoElevator: 'internal', description: 'Cryogenic liquid gas bottling station.' },
        ],
      },
      {
        id: 'terminus',
        name: 'Terminus (Pyro VI)',
        system: 'Pyro',
        type: 'planet',
        orbitRadius: 315,
        realGm: 68.32,
        realAU: 0.46,
        angle: 2.352,
        coordsM: { x: -48118273977, y: 48503131052, z: 0 },
        color: '#64748b',
        size: 13,
        security: 'Lawless',
        faction: 'XenoThreat / Headhunters',
        description: 'Distant icy world housing Ruin Station, Megumi Refueling (L5), Endgame (L3), and Dudley & Daughters (L4) (0.46 AU / 68.32 Gm).',
        subStations: [
          { id: 'ruin_station', name: 'Ruin Station', type: 'station', faction: 'Pyrotechnic Amalgamated', distanceGm: 68.32, distanceAU: 0.46, cargoElevator: 'external', description: 'Primary trade & mission hub above Terminus (Pyro VI) with External & Internal Cargo Elevators.' },
          { id: 'dudley', name: 'Dudley Outpost', type: 'settlement', faction: 'Independent', distanceGm: 68.32, distanceAU: 0.46, cargoElevator: 'internal', description: 'Remote trading outpost on glaciers.' },
          { id: 'scarpers_turn', name: "Scarper's Turn", type: 'settlement', faction: 'XenoThreat', distanceGm: 68.32, distanceAU: 0.46, cargoElevator: 'internal', description: 'Raider airfield and forward base.' },
          { id: 'rough_landing', name: 'Rough Landing', type: 'settlement', faction: 'Headhunters', distanceGm: 68.32, distanceAU: 0.46, cargoElevator: 'internal', description: 'Frontier settlement with rough landing strips.' },
          { id: 'bullocks_reach', name: "Bullock's Reach", type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 68.32, distanceAU: 0.46, cargoElevator: 'internal', description: 'Ice-mining cooperative and water station.' },
          { id: 'blackrock_exchange', name: 'Blackrock Exchange', type: 'outpost', faction: 'Citizens for Prosperity', distanceGm: 68.32, distanceAU: 0.46, cargoElevator: 'internal', description: 'Ore trading terminal in cliffside.' },
          { id: 'outpost_56l', name: 'Outpost 56L', type: 'outpost', faction: 'Independent', distanceGm: 68.32, distanceAU: 0.46, cargoElevator: 'internal', description: 'Automated weather tracking station.' },
          { id: 'canard_view', name: 'Canard View', type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 68.32, distanceAU: 0.46, cargoElevator: 'internal', description: 'Scenic high-altitude trading post.' },
          { id: 'last_landings', name: 'Last Landings', type: 'settlement', faction: 'Headhunters', distanceGm: 68.32, distanceAU: 0.46, cargoElevator: 'internal', description: 'Perimeter base monitoring jump traffic.' },
          { id: 'watchers_depot', name: "Watcher's Depot", type: 'outpost', faction: 'XenoThreat', distanceGm: 68.32, distanceAU: 0.46, cargoElevator: 'internal', description: 'Sensor installation and weapons cache.' },
          { id: 'stonetree', name: 'Stonetree', type: 'settlement', faction: 'XenoThreat', distanceGm: 68.32, distanceAU: 0.46, cargoElevator: 'internal', description: 'Hardened fortified compound beneath spires.' },
          { id: 'coldfront', name: 'Coldfront Station', type: 'outpost', faction: 'Independent', distanceGm: 68.32, distanceAU: 0.46, cargoElevator: 'internal', description: 'Cryogenic ice drilling camp.' },
          { id: 'glacier_ridge', name: 'Glacier Ridge', type: 'settlement', faction: 'Citizens for Prosperity', distanceGm: 68.32, distanceAU: 0.46, cargoElevator: 'internal', description: 'Long-range survey hub and fuel reserve.' },
        ],
      },
      {
        id: 'stanton_gateway_pyro',
        name: 'Stanton Gateway',
        system: 'Pyro',
        type: 'gateway',
        orbitRadius: 275,
        realGm: 53.06,
        realAU: 0.35,
        angle: 0.871,
        coordsM: { x: 34178594702, y: 40592016063, z: 5999 },
        color: '#a855f7',
        size: 9,
        security: 'Lawless',
        faction: 'Inter-System Jump Point',
        cargoElevator: 'external',
        description: 'Primary quantum jump point corridor connecting Stanton to Pyro (0.35 AU / 53.06 Gm), equipped with External & Internal Cargo Elevators.',
      },
      {
        id: 'nyx_gateway_pyro',
        name: 'Nyx Gateway',
        system: 'Pyro',
        type: 'gateway',
        orbitRadius: 270,
        realGm: 50.44,
        realAU: 0.34,
        angle: -2.3453,
        coordsM: EXACT_COORDS_M.nyx_gateway_pyro,
        color: '#a855f7',
        size: 9,
        security: 'Lawless',
        faction: 'Inter-System Jump Point',
        cargoElevator: 'external',
        description: 'Outer jump point gate linking Pyro to the Nyx asteroid fields (0.34 AU / 50.44 Gm, LIVE dump 2026-11), equipped with External & Internal Cargo Elevators.',
      },
      {
        id: 'hadrian_gateway_pyro',
        name: 'Hadrian Gateway',
        system: 'Pyro',
        type: 'gateway',
        orbitRadius: 275,
        realGm: 49.2,
        realAU: 0.33,
        angle: 4.45,
        color: '#a855f7',
        size: 8,
        security: 'Lawless',
        faction: 'Inter-System Jump Point',
        cargoElevator: 'internal',
        description: 'Corridor jump point connecting Pyro to the Hadrian system (0.33 AU / 49.2 Gm est.) — Internal Cargo Elevator ONLY.',
      },
      {
        id: 'castra_gateway_pyro',
        name: 'Castra Gateway',
        system: 'Pyro',
        type: 'gateway',
        orbitRadius: 305,
        realGm: 62.3,
        realAU: 0.42,
        angle: 1.75,
        color: '#a855f7',
        size: 8,
        security: 'Lawless',
        faction: 'Inter-System Jump Point',
        cargoElevator: 'internal',
        description: 'Frontier militarized jump gate into Castra (0.42 AU / 62.3 Gm est.) — Internal Cargo Elevator ONLY.',
      },
    ],
  },

  // ==========================================
  // NYX SYSTEM (VerseGuide Database)
  // Distance: ~6 AU nebula asteroid system
  // ==========================================
  Nyx: {
    name: 'Nyx',
    starColor: '#38bdf8',
    description: 'Deep fog nebula star system home to Delamar (Levski), automated mining rigs, and smugglers.',
    nodes: [
      {
        id: 'nyx_i',
        name: 'Nyx I',
        system: 'Nyx',
        type: 'planet',
        orbitRadius: 90,
        realGm: 7.50,
        realAU: 0.05,
        angle: -0.530,
        coordsM: { x: 6469339220, y: -3794425469, z: 0 },
        color: '#71717a',
        size: 10,
        security: 'Lawless',
        faction: 'Unclaimed',
        description: 'Heavily irradiated inner world ringed by automated mineral extractors (0.05 AU / 7.50 Gm).',
        subStations: [
          { id: 'minerals_1', name: 'Minerals Extraction Station 1', type: 'station', faction: 'Independent', distanceGm: 7.50, distanceAU: 0.05, cargoElevator: 'internal', description: 'Deep space automated mining refinery platform.' },
          { id: 'smugglers_run', name: "Smuggler's Run Depot", type: 'outpost', faction: 'Independent', distanceGm: 7.50, distanceAU: 0.05, cargoElevator: 'internal', description: 'Concealed asteroid caching post for quantum fuel.' },
        ],
      },
      {
        id: 'delamar',
        name: 'Delamar (Glaciem Ring)',
        system: 'Nyx',
        type: 'planet',
        orbitRadius: 160,
        realGm: 15.4,
        realAU: 0.10,
        angle: 1.2,
        color: '#cbd5e1',
        size: 14,
        security: 'Low',
        faction: "People's Alliance",
        description: 'Massive rogue asteroid in the Glaciem Ring housing the iconic freeport Levski (0.10 AU / 15.4 Gm est.).',
        subStations: [
          { id: 'levski_grandbarter', name: 'Levski - Grand Barter Freight', type: 'city', faction: "People's Alliance", distanceGm: 15.4, distanceAU: 0.10, cargoElevator: 'external', description: 'People’s Alliance freeport with External & Internal Cargo Elevators and grand barter hall.' },
          { id: 'levski_borehole', name: 'Levski - Borehole Mining Deck', type: 'settlement', faction: "People's Alliance", distanceGm: 15.4, distanceAU: 0.10, cargoElevator: 'internal', description: 'Deep crater borehole industrial loading docks.' },
          { id: 'prospectors_claim', name: "Prospector's Claim Outpost", type: 'outpost', faction: 'Independent', distanceGm: 15.4, distanceAU: 0.10, cargoElevator: 'internal', description: 'Independent asteroid surface claim.' },
          { id: 'delamar_mining12', name: 'Delamar Mining Area 12', type: 'outpost', faction: 'Independent', distanceGm: 15.4, distanceAU: 0.10, cargoElevator: 'internal', description: 'High-density mineral quarry.' },
        ],
      },
      {
        id: 'nyx_ii',
        name: 'Nyx II',
        system: 'Nyx',
        type: 'planet',
        orbitRadius: 130,
        realGm: 10.50,
        realAU: 0.07,
        angle: 1.9198,
        coordsM: EXACT_COORDS_M.nyx_ii,
        color: '#38bdf8',
        size: 15,
        security: 'Low',
        faction: 'Independent',
        description: 'Acidic cloud world surrounded by suspended atmospheric gas refineries (0.07 AU / 10.50 Gm, LIVE dump 2026-11).',
        subStations: [
          { id: 'orbital_research_2', name: 'Orbital Research Depot Nyx II', type: 'station', faction: 'Independent', distanceGm: 10.50, distanceAU: 0.07, cargoElevator: 'internal', description: 'High-orbit atmospheric laboratory.' },
          { id: 'acidic_refinery', name: 'Acidic Cloud Refinery Platform', type: 'station', faction: 'Independent', distanceGm: 10.50, distanceAU: 0.07, cargoElevator: 'internal', description: 'Atmospheric gas harvesting platform.' },
        ],
      },
      {
        id: 'nyx_iii',
        name: 'Nyx III',
        system: 'Nyx',
        type: 'planet',
        orbitRadius: 270,
        realGm: 38.00,
        realAU: 0.25,
        angle: -2.4435,
        coordsM: EXACT_COORDS_M.nyx_iii,
        color: '#60a5fa',
        size: 12,
        security: 'Low',
        faction: 'Independent',
        description: 'Distant icy planetoid enveloped by the dense nebula fog (0.25 AU / 38.00 Gm, LIVE dump 2026-11).',
        subStations: [
          { id: 'deep_core_rig', name: 'Deep Core Extraction Platform', type: 'station', faction: 'Independent', distanceGm: 38.00, distanceAU: 0.25, cargoElevator: 'internal', description: 'Automated heavy drilling rig in outer ice field.' },
          { id: 'rim_cold_post', name: 'Rim Cold Research Post', type: 'station', faction: 'Independent', distanceGm: 38.00, distanceAU: 0.25, cargoElevator: 'internal', description: 'Outer nebula observation station.' },
        ],
      },
      {
        id: 'pyro_gateway_nyx',
        name: 'Pyro Gateway',
        system: 'Nyx',
        type: 'gateway',
        orbitRadius: 215,
        realGm: 24.00,
        realAU: 0.16,
        angle: 2.0944,
        coordsM: EXACT_COORDS_M.pyro_gateway_nyx,
        color: '#a855f7',
        size: 9,
        security: 'Lawless',
        faction: 'Inter-System Jump Point',
        cargoElevator: 'external',
        description: 'Inter-system jump point linking Nyx to the volatile Pyro system (0.16 AU / 24.00 Gm, LIVE dump 2026-11), equipped with External & Internal Cargo Elevators.',
      },
      {
        id: 'stanton_gateway_nyx',
        name: 'Stanton Gateway',
        system: 'Nyx',
        type: 'gateway',
        orbitRadius: 260,
        realGm: 31.8,
        realAU: 0.21,
        angle: 3.25,
        color: '#a855f7',
        size: 9,
        security: 'Lawless',
        faction: 'Inter-System Jump Point',
        cargoElevator: 'external',
        description: 'Inter-system jump point station connecting Nyx to Stanton (0.21 AU / 31.8 Gm est.), equipped with External & Internal Cargo Elevators.',
      },
      {
        id: 'bremen_gateway_nyx',
        name: 'Bremen Gateway',
        system: 'Nyx',
        type: 'gateway',
        orbitRadius: 285,
        realGm: 34.5,
        realAU: 0.23,
        angle: 1.15,
        color: '#38bdf8',
        size: 8,
        security: 'Lawless',
        faction: 'Inter-System Jump Point',
        cargoElevator: 'internal',
        description: 'Jump point corridor leading towards the Bremen agricultural hub (0.23 AU / 34.5 Gm est.) — Internal Cargo Elevator ONLY.',
      },
      {
        id: 'castra_gateway_nyx',
        name: 'Castra Gateway',
        system: 'Nyx',
        type: 'gateway',
        orbitRadius: 230,
        realGm: 27.00,
        realAU: 0.18,
        angle: -2.0944,
        coordsM: EXACT_COORDS_M.castra_gateway_nyx,
        color: '#a855f7',
        size: 8,
        security: 'Lawless',
        faction: 'Inter-System Jump Point',
        cargoElevator: 'internal',
        description: 'Outer jump gate linking Nyx with the Castra system (0.18 AU / 27.00 Gm, LIVE dump 2026-11) — Internal Cargo Elevator ONLY.',
      },
    ],
  },
};

export const STARMAP_SYSTEMS: Record<SystemName, { name: string; starColor: string; description: string; nodes: MapNode[] }> = {
  Stanton: {
    ...RAW_STARMAP_SYSTEMS.Stanton,
    nodes: appendLagrangeNodes('Stanton', RAW_STARMAP_SYSTEMS.Stanton.nodes.map((n) => {
      const keyMap: Record<string, string> = { hurston: 'I', crusader: 'II', arccorp: 'III', microtech: 'IV' };
      const vgCoords = keyMap[n.id] ? getVerseGuideBodyCoords('STANTON', keyMap[n.id]) : undefined;
      return vgCoords ? { ...n, coordsM: vgCoords } : n;
    }), [
      // Hurston (Stanton I) Lagrange Stations
      { parentId: 'hurston', point: 'L1', id: 'hur_l1', name: 'HUR-L1 Green Glade', faction: 'Lawful', security: 'Medium', cargoElevator: 'internal', description: 'Hurston Lagrange 1 refinery station — Internal Cargo Elevator ONLY.' },
      { parentId: 'hurston', point: 'L2', id: 'hur_l2', name: 'HUR-L2 Faithful Dream', faction: 'Lawful', security: 'Medium', cargoElevator: 'internal', description: 'Hurston Lagrange 2 rest stop — Internal Cargo Elevator ONLY.' },
      { parentId: 'hurston', point: 'L3', id: 'hur_l3', name: 'HUR-L3 Thundering Express', faction: 'Lawful', security: 'Medium', cargoElevator: 'internal', description: 'Hurston Lagrange 3 trade corridor station — Internal Cargo Elevator ONLY.' },
      { parentId: 'hurston', point: 'L4', id: 'hur_l4', name: 'HUR-L4 Melodic Fields', faction: 'Lawful', security: 'Medium', cargoElevator: 'internal', description: 'Hurston Lagrange 4 asteroid perimeter station — Internal Cargo Elevator ONLY.' },
      { parentId: 'hurston', point: 'L5', id: 'hur_l5', name: 'HUR-L5 High Course', faction: 'Lawful', security: 'Medium', cargoElevator: 'internal', description: 'Hurston Lagrange 5 outer perimeter rest stop — Internal Cargo Elevator ONLY.' },
      // Crusader (Stanton II) Lagrange Stations
      { parentId: 'crusader', point: 'L1', id: 'cru_l1', name: 'CRU-L1 Ambitious Dream', faction: 'Lawful', security: 'Medium', cargoElevator: 'internal', description: 'Crusader Lagrange 1 refinery station — Internal Cargo Elevator ONLY.' },
      { parentId: 'crusader', point: 'L4', id: 'cru_l4', name: 'CRU-L4 Shallow Fields', faction: 'Lawful', security: 'Medium', cargoElevator: 'internal', description: 'Crusader Lagrange 4 asteroid mining station — Internal Cargo Elevator ONLY.' },
      { parentId: 'crusader', point: 'L5', id: 'cru_l5', name: 'CRU-L5 Beautiful Glen', faction: 'Lawful', security: 'Medium', cargoElevator: 'internal', description: 'Crusader Lagrange 5 refueling stop — Internal Cargo Elevator ONLY.' },
      // ArcCorp (Stanton III) Lagrange Stations
      { parentId: 'arccorp', point: 'L1', id: 'arc_l1', name: 'ARC-L1 Wide Forest', faction: 'Lawful', security: 'Medium', cargoElevator: 'internal', description: 'ArcCorp Lagrange 1 heavy refinery — Internal Cargo Elevator ONLY.' },
      { parentId: 'arccorp', point: 'L2', id: 'arc_l2', name: 'ARC-L2 Lively Pathway', faction: 'Lawful', security: 'Medium', cargoElevator: 'internal', description: 'ArcCorp Lagrange 2 rest stop — Internal Cargo Elevator ONLY.' },
      { parentId: 'arccorp', point: 'L3', id: 'arc_l3', name: 'ARC-L3 Modern Express', faction: 'Lawful', security: 'Medium', cargoElevator: 'internal', description: 'ArcCorp Lagrange 3 transit corridor station (-160° exact in-game offset) — Internal Cargo Elevator ONLY.' },
      { parentId: 'arccorp', point: 'L4', id: 'arc_l4', name: 'ARC-L4 Faint Glen', faction: 'Lawful', security: 'Medium', cargoElevator: 'internal', description: 'ArcCorp Lagrange 4 refueling stop — Internal Cargo Elevator ONLY.' },
      { parentId: 'arccorp', point: 'L5', id: 'arc_l5', name: 'ARC-L5 Yellow Core', faction: 'Lawful', security: 'Medium', cargoElevator: 'internal', description: 'ArcCorp Lagrange 5 logistics station — Internal Cargo Elevator ONLY.' },
      // microTech (Stanton IV) Lagrange Stations
      { parentId: 'microtech', point: 'L1', id: 'mic_l1', name: 'MIC-L1 Shallow Frontier', faction: 'Lawful', security: 'High', cargoElevator: 'internal', description: 'microTech Lagrange 1 refinery — Internal Cargo Elevator ONLY.' },
      { parentId: 'microtech', point: 'L2', id: 'mic_l2', name: 'MIC-L2 Long Forest', faction: 'Lawful', security: 'High', cargoElevator: 'internal', description: 'microTech Lagrange 2 rest stop — Internal Cargo Elevator ONLY.' },
      { parentId: 'microtech', point: 'L3', id: 'mic_l3', name: 'MIC-L3 Endless Odyssey', faction: 'Lawful', security: 'High', cargoElevator: 'internal', description: 'microTech Lagrange 3 orbital rest stop — Internal Cargo Elevator ONLY.' },
      { parentId: 'microtech', point: 'L4', id: 'mic_l4', name: 'MIC-L4 Red Crossroads', faction: 'Lawful', security: 'High', cargoElevator: 'internal', description: 'microTech Lagrange 4 refueling platform — Internal Cargo Elevator ONLY.' },
      { parentId: 'microtech', point: 'L5', id: 'mic_l5', name: 'MIC-L5 Modern Icarus', faction: 'Lawful', security: 'High', cargoElevator: 'internal', description: 'microTech Lagrange 5 outer edge station — Internal Cargo Elevator ONLY.' },
    ]),
  },
  Pyro: {
    ...RAW_STARMAP_SYSTEMS.Pyro,
    nodes: appendLagrangeNodes('Pyro', RAW_STARMAP_SYSTEMS.Pyro.nodes.map((n) => {
      const keyMap: Record<string, string> = { pyro_i: 'I', monox: 'II', bloom: 'III', pyro_iv: 'IV', pyro_v: 'V', terminus: 'VI' };
      const vgCoords = keyMap[n.id] ? getVerseGuideBodyCoords('PYRO', keyMap[n.id]) : undefined;
      return vgCoords ? { ...n, coordsM: vgCoords } : n;
    }), [
      // Monox (Pyro II) — Checkmate is at PYR2-L4 (+50° exact in-game offset)
      { parentId: 'monox', point: 'L4', id: 'checkmate', name: 'Checkmate Station', faction: 'Headhunters', security: 'Lawless', cargoElevator: 'external', description: 'Major station at Monox (Pyro II) L4 Lagrange point (+50° exact) with External & Internal Cargo Elevators.' },
      // Bloom (Pyro III) Lagrange Stations
      { parentId: 'bloom', point: 'L1', id: 'starlight_bloom', name: 'Starlight Service Station', faction: 'Independent', security: 'Lawless', cargoElevator: 'internal', description: 'Refueling waypoint at Bloom (Pyro III) L1 (~1.8 Gm from Orbituary).' },
      { parentId: 'bloom', point: 'L3', id: 'patch_city', name: 'Patch City', faction: 'Independent', security: 'Lawless', cargoElevator: 'internal', description: 'Modular freeport at Bloom (Pyro III) L3 (~35.5 Gm opposite Bloom).' },
      // Pyro V Lagrange Stations
      { parentId: 'pyro_v', point: 'L2', id: 'gaslight', name: 'Gaslight', faction: 'Independent', security: 'Lawless', cargoElevator: 'external', description: 'Atmospheric gas refinery at Pyro V L2 with External & Internal Cargo Elevators.' },
      { parentId: 'pyro_v', point: 'L4', id: 'rods_v', name: "Rod's Fuel 'N Supplies", faction: 'Independent', security: 'Lawless', cargoElevator: 'internal', description: 'Refueling waypoint at Pyro V L4.' },
      { parentId: 'pyro_v', point: 'L5', id: 'rats_nest_v', name: "Rat's Nest", faction: 'XenoThreat', security: 'Lawless', cargoElevator: 'internal', description: 'Fortified pirate bastion at Pyro V L5.' },
      // Terminus (Pyro VI) Lagrange Stations
      { parentId: 'terminus', point: 'L3', id: 'endgame', name: 'Endgame', faction: 'Independent', security: 'Lawless', cargoElevator: 'internal', description: 'Remote frontier station at Terminus (Pyro VI) L3 (~136.5 Gm from Ruin Station).' },
      { parentId: 'terminus', point: 'L4', id: 'dudley_daughters', name: 'Dudley & Daughters', faction: 'Independent', security: 'Lawless', cargoElevator: 'internal', description: 'Frontier depot and repair docks at Terminus (Pyro VI) L4 (~78.4 Gm from Ruin Station).' },
      { parentId: 'terminus', point: 'L5', id: 'megumi', name: 'Megumi Refueling', faction: 'Independent', security: 'Lawless', cargoElevator: 'external', description: 'Lagrange refueling outpost at Terminus (Pyro VI) L5 (~78.4 Gm from Ruin Station) with External & Internal Cargo Elevators.' },
    ]),
  },
  Nyx: {
    ...RAW_STARMAP_SYSTEMS.Nyx,
    nodes: RAW_STARMAP_SYSTEMS.Nyx.nodes.map((n) => {
      if (n.id === 'nyx_i') {
        const vgCoords = getVerseGuideBodyCoords('NYX', 'I');
        return vgCoords ? { ...n, coordsM: vgCoords } : n;
      }
      return n;
    }),
  },
};
