export const COMMODITIES_LIST: string[] = [
  'AcryliPlex Composite',
  'Agricium',
  'Agricium (Ore)',
  'Agricultural Supplies',
  'Altruciatoxin',
  'Aluminium',
  'Aluminium (Ore)',
  'Astatine',
  'Beryl',
  'Biotec Production',
  'Carbon',
  'Chlorine',
  'CompBoard',
  'Copper',
  'Corundum',
  'Degnous Root',
  'Diamond',
  'Distilled Spirits',
  'Eticite',
  'Fluorine',
  'Gold',
  'Golden Medallion',
  'Hadranite',
  'Helium',
  'Hydrogen',
  'Iodine',
  'Iron',
  'Laranite',
  'Medical Supplies',
  'Neon',
  'Nitrogen',
  'Potassium',
  'Processed Food',
  'Prota',
  'Quartz',
  'Revenant Tree Pollen',
  'Scrap',
  'Slam',
  'Stims',
  'Sunset Berries',
  'Titanium',
  'Tungsten',
  'Waste',
  'WiDoW',
];

import type { LocationEntry } from '../types';

export type { LocationEntry };

const ELEVATOR_TYPE_CACHE = new Map<string, 'external' | 'internal'>();
const EXTERNAL_ELEVATOR_KEYWORDS = [
  'port tressler',
  'everus harbor',
  'baijini point',
  'seraphim',
  'checkmate',
  'orbituary',
  'obituary',
  'ruin station',
  'gaslight',
  'megumi',
  'levski - grand barter',
  'pyro gateway',
  'stanton gateway',
  'nyx gateway',
  'terra gateway',
  'magnus gateway',
] as const;

export function getCargoElevatorType(locationName: string): 'external' | 'internal' {
  if (!locationName) return 'internal';
  const norm = locationName.toLowerCase().trim();
  const cached = ELEVATOR_TYPE_CACHE.get(norm);
  if (cached) return cached;

  // Prefer explicit database record first so sub-locations never false-match parent keywords
  const entry = findLocationEntry(norm);
  const result: 'external' | 'internal' =
    entry?.cargoElevator ??
    (EXTERNAL_ELEVATOR_KEYWORDS.some((kw) => norm.includes(kw)) ? 'external' : 'internal');

  if (ELEVATOR_TYPE_CACHE.size < 500) {
    ELEVATOR_TYPE_CACHE.set(norm, result);
  }
  return result;
}

export function getCargoElevatorLabel(
  type: 'external' | 'internal',
  variant: 'full' | 'compact' = 'full'
): string {
  if (variant === 'compact') {
    return type === 'external' ? 'EXT & INT ELEVATORS' : 'INTERNAL ELEVATOR ONLY';
  }
  return type === 'external'
    ? 'External & Internal Cargo Elevators'
    : 'Internal Cargo Elevator ONLY';
}

export function getCargoElevatorTooltip(type: 'external' | 'internal'): string {
  return type === 'external'
    ? 'External & Internal Cargo Elevators (Open Loading Dock + Hangars)'
    : 'Internal Cargo Elevator ONLY (Hangar / Surface Pad — No External Loading Dock)';
}

export interface StationOperationalInfo {
  category: string;
  hangars: string;
  services: string[];
  medical: string;
  refuelRepair: boolean;
  trading: string;
  security: string;
}

const STATION_INFO_CACHE = new WeakMap<LocationEntry, StationOperationalInfo>();

export function getStationOperationalInfo(loc: LocationEntry): StationOperationalInfo {
  const cached = STATION_INFO_CACHE.get(loc);
  if (cached) return cached;

  const info = computeStationOperationalInfo(loc);
  STATION_INFO_CACHE.set(loc, info);
  return info;
}

function computeStationOperationalInfo(loc: LocationEntry): StationOperationalInfo {
  const isExt = (loc.cargoElevator || getCargoElevatorType(loc.name)) === 'external';
  const name = loc.name.toLowerCase();
  const type = loc.type;

  // Canonical Star Citizen high-profile hubs
  if (name.includes('grim hex')) {
    return {
      category: 'Outlaw Asteroid Haven & Pirate Station',
      hangars: 'Hidden Asteroid Hangars (S1–S5) — Internal Cargo Elevator ONLY',
      services: ['Internal Cargo Elevator ONLY (Hangars)', 'NQA Black Market Kiosk', 'Skutters Weaponry', "Dumper's Depot Components", 'KC Trending Outfitter', 'EZ-Hab Suites'],
      medical: 'Clinch Medical Clinic (Tier 2/3 Regen Beds)',
      refuelRepair: true,
      trading: 'Contraband & Unregulated Commodity Terminals',
      security: 'Lawless / No Armistice Zone'
    };
  }

  if (name.includes('ruin station') || name.includes('checkmate')) {
    return {
      category: 'Pirate Citadel & Deep Space Fortress',
      hangars: 'External Loading Docks & Hangars (S1–S5)',
      services: ['External & Internal Cargo Elevators (Loading Dock + Hangars)', 'Cargo Deck & Refinery Deck', 'Black Market Trade Terminals', 'Rough & Ready Chop-Shop', 'Underground Armory', 'Outlaw Habitation'],
      medical: 'Frontier MedBay (Makeshift Trauma Beds)',
      refuelRepair: true,
      trading: 'Stolen Cargo, Scrap & Contraband Exchange',
      security: 'Lawless / Extreme Threat Level'
    };
  }

  if (name.includes('gaslight') || name.includes('megumi') || name.includes('orbituary') || name.includes('obituary')) {
    return {
      category: 'Frontier Deep-Space Orbital Depot',
      hangars: 'External Loading Docks & Hangars',
      services: ['External & Internal Cargo Elevators (Loading Dock + Hangars)', 'Cargo Deck Services', 'Auxiliary Fueling Depots', 'Frontier Survival Outfitters', 'NQA Trade Kiosks'],
      medical: 'Emergency Aid Station',
      refuelRepair: true,
      trading: 'Frontier Commodities & Hydrogen Refueling',
      security: 'Contested / Outlaw Presence'
    };
  }

  if (name.includes('levski')) {
    return {
      category: 'Independent Mining Colony (Delamar)',
      hangars: isExt ? 'External Loading Docks & Subterranean Hangars' : 'Deep Crater Borehole Hangars — Internal Cargo Elevator ONLY',
      services: [
        isExt ? 'External & Internal Cargo Elevators (Loading Dock + Hangars)' : 'Internal Cargo Elevator ONLY (Hangars)',
        "Teach's Ship Shop",
        'Grand Barter Bazaar',
        'Customs Office',
        'Habitation Units'
      ],
      medical: "People's Alliance Clinic (Full Medical)",
      refuelRepair: true,
      trading: 'Raw Minerals & Admin Commodity Kiosks',
      security: "People's Alliance Independent Guard"
    };
  }

  if (type === 'city') {
    return {
      category: 'Planetary Metropolis & Capital Spaceport',
      hangars: 'Enclosed Planetary Hangars (S1–S6 Capital Capable)',
      services: [
        'Internal Cargo Elevator ONLY (Hangars)',
        'Trade & Development Division (TDD)',
        'Authorized Ship Dealership & Showrooms',
        'Armor & Weapon Mega-Retailers',
        'Ship Components & Upgrade Outlets',
        'Planetary Mass Transit Network'
      ],
      medical: 'Tier-1 Major Medical Center (Full ICU & Regrowth)',
      refuelRepair: true,
      trading: 'Trade & Development Division (TDD Commercial Wholesale)',
      security: 'Maximum Corporate / UEE Planetary Defense'
    };
  }

  if (type === 'station') {
    const isLagrange = name.includes('-l');
    return {
      category: isLagrange ? 'Lagrange Rest Stop & Refueling Station' : 'Orbital Transfer Station & Logistics Hub',
      hangars: isExt
        ? 'External Loading Docks, Hangars (S1–S5) & Docking Collars'
        : 'Orbital Hangars (S1–S5) — Internal Cargo Elevator ONLY',
      services: [
        isExt ? 'External & Internal Cargo Elevators (Loading Dock + Hangars)' : 'Internal Cargo Elevator ONLY (Hangars)',
        'Full Ship Refuel, Repair & Rearm Deck',
        isLagrange ? 'Refinery / Galleria & ASOP Terminals' : 'Cargo Deck & ASOP Terminals',
        'Armor, Weapons & Flight Suit Retailers',
        'Food Court, Bars & EZ-Hab Living Pods'
      ],
      medical: 'MedBay Clinic (Tier 2/3 Regeneration Beds)',
      refuelRepair: true,
      trading: isExt
        ? 'Station Admin Commodity Terminals & Cargo Deck Kiosks'
        : 'Station Admin Commodity & Galleria Terminals',
      security: loc.system === 'Pyro' ? 'Medium-Low Outlaw Threat' : 'Medium-High Corporate / UEE Security'
    };
  }

  if (type === 'outpost') {
    return {
      category: 'Planetary Surface Outpost / Mining Node',
      hangars: 'Surface Landing Pads & Ground Vehicle Bays',
      services: [
        'Internal Cargo Elevator ONLY (Surface Pad)',
        'Platinum Bay Vehicle Spawning Pads',
        'Commodity Trading Terminals',
        'Atmospheric Emergency Shelter',
        'Environmental Habitats'
      ],
      medical: 'First Aid Emergency Locker',
      refuelRepair: false,
      trading: 'Raw Ore, Agricultural Goods & Supply Trade',
      security: loc.system === 'Pyro' ? 'Unregulated' : 'Corporate / Local Authority'
    };
  }

  if (type === 'settlement') {
    return {
      category: 'Frontier Surface Settlement & Scrapper Camp',
      hangars: 'Unmarked Landing Clearings & Open Ground Pads',
      services: [
        'Internal Cargo Elevator ONLY (Surface Pad)',
        'No-Questions-Asked (NQA) Terminals',
        'Contraband & Scrap Trading',
        'Makeshift Ship Parts Refit',
        'Outlaw Habitation & Saloon'
      ],
      medical: 'Makeshift Field Medic / Bandages',
      refuelRepair: false,
      trading: 'Black Market Commodities & Salvaged Freight',
      security: 'Lawless / High Pirate Threat'
    };
  }

  if (type === 'gateway') {
    return {
      category: 'Interstellar Jump Point Gateway Station',
      hangars: isExt
        ? 'External Loading Docks, Hangars & Docking Spines'
        : 'Navigational Buoys & Internal Hangars — Internal Cargo Elevator ONLY',
      services: [
        isExt ? 'External & Internal Cargo Elevators (Loading Dock + Hangars)' : 'Internal Cargo Elevator ONLY (Hangars)',
        'Jump Tunnel Stabilization Rings',
        'Cargo Center & Refinery Deck',
        'Interstellar NAV-Beacon Relay',
        'Border Customs Inspection Scanners'
      ],
      medical: 'Emergency Stabilization Bay',
      refuelRepair: true,
      trading: 'Cargo Center Terminals & Quantum Fuel Resupply',
      security: loc.system === 'Pyro' ? 'Contested Gateway Zone' : 'UEE Navy Border Patrol & Maximum Security'
    };
  }

  return {
    category: 'Stellar Facility',
    hangars: isExt ? 'External Loading Docks & Hangars' : 'Internal Hangars — Internal Cargo Elevator ONLY',
    services: [
      isExt ? 'External & Internal Cargo Elevators' : 'Internal Cargo Elevator ONLY',
      'Commodity Trading Terminals',
      'Navigation Beacon'
    ],
    medical: 'Basic Medical Aid',
    refuelRepair: isExt,
    trading: 'Standard Commodities',
    security: 'Standard'
  };
}

export const LOCATIONS_LIST: LocationEntry[] = [
  // ==========================================
  // STANTON SYSTEM (VerseGuide Database)
  // Distance metric: Gigameters (Gm) & Astronomical Units (AU) from Stanton Star
  // ==========================================

  // HURSTON (12.85 Gm / 0.09 AU)
  {
    name: 'Everus Harbor',
    system: 'Stanton',
    planet: 'Hurston',
    type: 'station',
    faction: 'Hurston Dynamics',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'external',
    description: 'Hurston Dynamics primary high-orbit orbital transfer port equipped with External & Internal Cargo Elevators (Loading Dock + Hangars) and docking collars.',
  },
  {
    name: 'Lorville - CBD Freight Elevator',
    system: 'Stanton',
    planet: 'Hurston',
    type: 'city',
    faction: 'Hurston Dynamics',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Central Business District high-security commercial freight terminal in Lorville megacity - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Lorville - Teasa Spaceport',
    system: 'Stanton',
    planet: 'Hurston',
    type: 'city',
    faction: 'Hurston Dynamics',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Main commercial interstellar hangars and freight logistics center for Lorville - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HDMS-Edmond',
    system: 'Stanton',
    planet: 'Ita',
    type: 'outpost',
    faction: 'Hurston Dynamics',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Hurston Dynamics surface ore extraction and heavy mineral processing facility on Ita moon - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HDMS-Woodruff',
    system: 'Stanton',
    planet: 'Ita',
    type: 'outpost',
    faction: 'Hurston Dynamics',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Ita surface logistics hub providing heavy vehicle storage and commodity trade - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HDMS-Perlman',
    system: 'Stanton',
    planet: 'Magda',
    type: 'outpost',
    faction: 'Hurston Dynamics',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Magda surface deep-bore mining outpost trading raw beryl and precious minerals - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HDMS-Hahn',
    system: 'Stanton',
    planet: 'Magda',
    type: 'outpost',
    faction: 'Hurston Dynamics',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Scientific and surveying outpost overlooking Magda crater valleys - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HDMS-Bezdek',
    system: 'Stanton',
    planet: 'Arial',
    type: 'outpost',
    faction: 'Hurston Dynamics',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'High-yield laranite and titanium extraction facility on superheated Arial - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HDMS-Lathan',
    system: 'Stanton',
    planet: 'Arial',
    type: 'outpost',
    faction: 'Hurston Dynamics',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Arial heavy mineral strip-mining depot and hauler supply stop - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HDMS-Anderson',
    system: 'Stanton',
    planet: 'Aberdeen',
    type: 'outpost',
    faction: 'Hurston Dynamics',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Aberdeen dense atmosphere mining base extracting raw astatine and titanium - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HDMS-Norgaard',
    system: 'Stanton',
    planet: 'Aberdeen',
    type: 'outpost',
    faction: 'Hurston Dynamics',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Southern hemisphere mining installation on toxic Aberdeen - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HDMS-Stanhope',
    system: 'Stanton',
    planet: 'Hurston',
    type: 'outpost',
    faction: 'Hurston Dynamics',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Hurston planetary surface scrap and component processing yard - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HDMS-Thedus',
    system: 'Stanton',
    planet: 'Hurston',
    type: 'outpost',
    faction: 'Hurston Dynamics',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Savannah biome agricultural research and moisture farming station - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Reclamation & Disposal Orinth',
    system: 'Stanton',
    planet: 'Hurston',
    type: 'settlement',
    faction: 'Independent',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Independent salvage and scrap reclamation yard on Hurston’s wasteland - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HUR-L1 Green Glade',
    system: 'Stanton',
    planet: 'Hurston',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Hurston Lagrange 1 heavy ore refinery and fueling station - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HUR-L2 Faithful Dream',
    system: 'Stanton',
    planet: 'Hurston',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Lagrange resting platform and repair facility - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HUR-L3 Thundering Express',
    system: 'Stanton',
    planet: 'Hurston',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Deep-space rest stop along the Stanton trade corridor - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HUR-L4 Melodic Fields',
    system: 'Stanton',
    planet: 'Hurston',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Asteroid perimeter logistics waypoint - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'HUR-L5 High Course',
    system: 'Stanton',
    planet: 'Hurston',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 12.85, distanceAU: 0.09,
    cargoElevator: 'internal',
    description: 'Outer perimeter rest stop and trading plaza - Internal Cargo Elevator ONLY.',
  },

  // CRUSADER (19.15 Gm / 0.13 AU)
  {
    name: 'Seraphim Station',
    system: 'Stanton',
    planet: 'Crusader',
    type: 'station',
    faction: 'Crusader Industries',
    distanceGm: 19.15, distanceAU: 0.13,
    cargoElevator: 'external',
    description: 'Crusader Industries primary orbital gateway featuring External & Internal Cargo Elevators (Loading Dock + Hangars) and super-capital docking collars.',
  },
  {
    name: 'Orison - Cloudview Freight Center',
    system: 'Stanton',
    planet: 'Crusader',
    type: 'city',
    faction: 'Crusader Industries',
    distanceGm: 19.15, distanceAU: 0.13,
    cargoElevator: 'internal',
    description: 'Floating atmospheric city commercial cargo depot and showroom - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Orison - August Dunlow Spaceport',
    system: 'Stanton',
    planet: 'Crusader',
    type: 'city',
    faction: 'Crusader Industries',
    distanceGm: 19.15, distanceAU: 0.13,
    cargoElevator: 'internal',
    description: 'Cloud city main interstellar transit platform and freight reception - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Grim HEX',
    system: 'Stanton',
    planet: 'Yela',
    type: 'station',
    faction: 'Independent',
    distanceGm: 19.15, distanceAU: 0.13,
    cargoElevator: 'internal',
    description: 'Converted asteroid hollow station in Yela’s ring; outlaw freeport - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Brio's Breaker Yard",
    system: 'Stanton',
    planet: 'Daymar',
    type: 'settlement',
    faction: 'Independent',
    distanceGm: 19.15, distanceAU: 0.13,
    cargoElevator: 'internal',
    description: 'Infamous unregulated salvage and illicit commodity exchange on Daymar - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'ArcCorp Mining Area 141',
    system: 'Stanton',
    planet: 'Daymar',
    type: 'outpost',
    faction: 'ArcCorp',
    distanceGm: 19.15, distanceAU: 0.13,
    cargoElevator: 'internal',
    description: 'Daymar canyon mining installation extracting diamonds and corundum - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Shubin Mining Facility SCD-1',
    system: 'Stanton',
    planet: 'Daymar',
    type: 'outpost',
    faction: 'Lawful',
    distanceGm: 19.15, distanceAU: 0.13,
    cargoElevator: 'internal',
    description: 'High-capacity mineral processing station on the Daymar plains - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Kudre Ore',
    system: 'Stanton',
    planet: 'Daymar',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 19.15, distanceAU: 0.13,
    cargoElevator: 'internal',
    description: 'Subterranean ore shaft outpost and commodity staging point - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Tram & Myers Mining',
    system: 'Stanton',
    planet: 'Cellin',
    type: 'outpost',
    faction: 'Lawful',
    distanceGm: 19.15, distanceAU: 0.13,
    cargoElevator: 'internal',
    description: 'Major mineral processing facility on volcanic crater moon Cellin - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Terra Mills HydroFarm',
    system: 'Stanton',
    planet: 'Cellin',
    type: 'outpost',
    faction: 'Lawful',
    distanceGm: 19.15, distanceAU: 0.13,
    cargoElevator: 'internal',
    description: 'Hydroponic agricultural domes producing processed food and sunset berries - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'CRU-L1 Ambitious Dream',
    system: 'Stanton',
    planet: 'Crusader',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 19.15, distanceAU: 0.13,
    cargoElevator: 'internal',
    description: 'Crusader Lagrange 1 major refining and cargo staging station - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'CRU-L4 Shallow Fields',
    system: 'Stanton',
    planet: 'Crusader',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 19.15, distanceAU: 0.13,
    cargoElevator: 'internal',
    description: 'Asteroid mining station near Crusader orbit - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'CRU-L5 Beautiful Glen',
    system: 'Stanton',
    planet: 'Crusader',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 19.15, distanceAU: 0.13,
    cargoElevator: 'internal',
    description: 'Lagrange refueling stop overlooking Crusader gas plumes - Internal Cargo Elevator ONLY.',
  },

  // ARCCORP (28.92 Gm / 0.19 AU)
  {
    name: 'Baijini Point',
    system: 'Stanton',
    planet: 'ArcCorp',
    type: 'station',
    faction: 'ArcCorp',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'external',
    description: 'ArcCorp high-orbit trade customs station with External & Internal Cargo Elevators (Loading Dock + Hangars) and mass transit docks.',
  },
  {
    name: 'Area18 - IO-North Tower',
    system: 'Stanton',
    planet: 'ArcCorp',
    type: 'city',
    faction: 'ArcCorp',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'internal',
    description: 'Ecumenopolis trade tower and central freight distribution center - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Area18 - Riker Memorial Spaceport',
    system: 'Stanton',
    planet: 'ArcCorp',
    type: 'city',
    faction: 'ArcCorp',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'internal',
    description: 'Main commercial spaceport of ArcCorp connecting planetary hangars - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Mining Area 045',
    system: 'Stanton',
    planet: 'Wala',
    type: 'outpost',
    faction: 'ArcCorp',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'internal',
    description: 'Raw mineral quarry on iridescent moon Wala - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Mining Area 048',
    system: 'Stanton',
    planet: 'Wala',
    type: 'outpost',
    faction: 'ArcCorp',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'internal',
    description: 'Wala mineral extraction and logistics staging post - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Mining Area 056',
    system: 'Stanton',
    planet: 'Wala',
    type: 'outpost',
    faction: 'ArcCorp',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'internal',
    description: 'Heavy beryl and copper extraction hub on Wala - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Samson & Son's Salvage",
    system: 'Stanton',
    planet: 'Wala',
    type: 'settlement',
    faction: 'Independent',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'internal',
    description: 'Wala salvage yard and components chop shop - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Shubin Mining Facility SAL-2',
    system: 'Stanton',
    planet: 'Lyria',
    type: 'outpost',
    faction: 'Lawful',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'internal',
    description: 'Lyria cryo-volcanic mining outpost extracting high-grade Agricium - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Shubin Mining Facility SAL-5',
    system: 'Stanton',
    planet: 'Lyria',
    type: 'outpost',
    faction: 'Lawful',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'internal',
    description: 'Lyria mineral depot and freight staging terminal - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'ARC-L1 Wide Forest',
    system: 'Stanton',
    planet: 'ArcCorp',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'internal',
    description: 'ArcCorp Lagrange 1 major industrial refinery - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'ARC-L2 Lively Pathway',
    system: 'Stanton',
    planet: 'ArcCorp',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'internal',
    description: 'Deep-space asteroid waypoint and rest station - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'ARC-L3 Modern Express',
    system: 'Stanton',
    planet: 'ArcCorp',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'internal',
    description: 'Commercial service station along the ArcCorp transit corridor - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'ARC-L4 Faint Glen',
    system: 'Stanton',
    planet: 'ArcCorp',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'internal',
    description: 'Lagrange refueling outpost - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'ARC-L5 Yellow Core',
    system: 'Stanton',
    planet: 'ArcCorp',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 28.92, distanceAU: 0.19,
    cargoElevator: 'internal',
    description: 'Peripheral cargo logistics waypoint - Internal Cargo Elevator ONLY.',
  },

  // MICROTECH (43.44 Gm / 0.29 AU)
  {
    name: 'Port Tressler',
    system: 'Stanton',
    planet: 'microTech',
    type: 'station',
    faction: 'microTech',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'external',
    description: 'microTech primary orbital logistics port equipped with External & Internal Cargo Elevators (Loading Dock + Hangars) and direct planet shuttles.',
  },
  {
    name: 'New Babbage - Commons Freight Deck',
    system: 'Stanton',
    planet: 'microTech',
    type: 'city',
    faction: 'microTech',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'The Commons subterranean high-tech cargo deck and luxury trading center - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'New Babbage - Interstellar Spaceport',
    system: 'Stanton',
    planet: 'microTech',
    type: 'city',
    faction: 'microTech',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'New Babbage main enclosed terminal and hangar facilities - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Rayari Cantwell Research',
    system: 'Stanton',
    planet: 'Clio',
    type: 'outpost',
    faction: 'microTech',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Clio surface bio-scientific laboratory and medical sample depot - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Rayari McGrath Research',
    system: 'Stanton',
    planet: 'Clio',
    type: 'outpost',
    faction: 'microTech',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Cryo-botany research post in Clio snowy tundra - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Rayari Anvik Research',
    system: 'Stanton',
    planet: 'Calliope',
    type: 'outpost',
    faction: 'microTech',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Sub-zero surface laboratory on Calliope studying extremophile organisms - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Rayari Kaltag Research',
    system: 'Stanton',
    planet: 'Calliope',
    type: 'outpost',
    faction: 'microTech',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Atmospheric research and cryogenic storage depot on Calliope - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Shubin Processing Facility SPMC-1',
    system: 'Stanton',
    planet: 'Calliope',
    type: 'outpost',
    faction: 'Lawful',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Heavy mineral separation and packaging plant on Calliope - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Bud's Growery",
    system: 'Stanton',
    planet: 'Euterpe',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Euterpe agricultural dome facility trading rare seeds and botanical harvests - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Shubin Mining Facility SM0-10',
    system: 'Stanton',
    planet: 'microTech',
    type: 'outpost',
    faction: 'Lawful',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'microTech surface mountain range mineral extraction facility - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Shubin Mining Facility SM0-13',
    system: 'Stanton',
    planet: 'microTech',
    type: 'outpost',
    faction: 'Lawful',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Glacial valley mining depot on microTech - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Ghost Hollow',
    system: 'Stanton',
    planet: 'microTech',
    type: 'settlement',
    faction: 'Independent',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Derelict Reclaimer settlement nestled in microTech forest canopy - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'MIC-L1 Shallow Frontier',
    system: 'Stanton',
    planet: 'microTech',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'microTech Lagrange 1 refinery and cargo crossroads station - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'MIC-L2 Long Forest',
    system: 'Stanton',
    planet: 'microTech',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Outer system rest stop and logistics depot - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'MIC-L3 Endless Odyssey',
    system: 'Stanton',
    planet: 'microTech',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Frontier orbital outpost - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'MIC-L4 Red Crossroads',
    system: 'Stanton',
    planet: 'microTech',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Asteroid waypoint and refueling platform - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'MIC-L5 Modern Icarus',
    system: 'Stanton',
    planet: 'microTech',
    type: 'station',
    faction: 'Lawful',
    distanceGm: 43.44, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Outer edge commerce and trade stop - Internal Cargo Elevator ONLY.',
  },

  // STANTON JUMP POINT GATEWAYS
  {
    name: 'Pyro Gateway (Stanton Side)',
    system: 'Stanton',
    type: 'gateway',
    faction: 'Inter-System Authority',
    distanceGm: 35.0, distanceAU: 0.23,
    cargoElevator: 'external',
    description: 'Stanton jump point station linking directly into the Pyro star system, equipped with External & Internal Cargo Elevators (Loading Dock + Hangars).',
  },
  {
    name: 'Nyx Gateway (Stanton Side)',
    system: 'Stanton',
    type: 'gateway',
    faction: 'Inter-System Authority',
    distanceGm: 39.2,
    distanceAU: 0.26,
    cargoElevator: 'external',
    description: 'Stanton jump point station navigating directly into the Nyx nebula system, equipped with External & Internal Cargo Elevators (Loading Dock + Hangars).',
  },
  {
    name: 'Terra Gateway (Stanton Side)',
    system: 'Stanton',
    type: 'gateway',
    faction: 'Inter-System Authority',
    distanceGm: 31.5, distanceAU: 0.21,
    cargoElevator: 'external',
    description: 'High-security jump gate linking the Stanton commercial sector to Terra, equipped with External & Internal Cargo Elevators (Loading Dock + Hangars).',
  },
  {
    name: 'Magnus Gateway (Stanton Side)',
    system: 'Stanton',
    type: 'gateway',
    faction: 'Inter-System Authority',
    distanceGm: 26.2, distanceAU: 0.18,
    cargoElevator: 'external',
    description: 'Industrial transport corridor connecting Stanton to Magnus system, equipped with External & Internal Cargo Elevators (Loading Dock + Hangars).',
  },

  // ==========================================
  // PYRO SYSTEM (VerseGuide Database)
  // Distance metric: Gigameters (Gm) & Astronomical Units (AU) from Pyro Star
  // ==========================================

  // PYRO I (8.27 Gm / 0.06 AU)
  {
    name: 'Flarewatch Depot',
    system: 'Pyro',
    planet: 'Pyro I',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 8.27, distanceAU: 0.06,
    cargoElevator: 'internal',
    description: 'Reinforced bunker monitoring intense solar flares and harvesting heavy slag - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Scorched Reach',
    system: 'Pyro',
    planet: 'Pyro I',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 8.27, distanceAU: 0.06,
    cargoElevator: 'internal',
    description: 'Subterranean lava tube outpost extracting rare pyrolite minerals - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Caliban Gateway (Pyro Side)',
    system: 'Pyro',
    type: 'gateway',
    faction: 'Independent',
    distanceGm: 9.0, distanceAU: 0.06,
    cargoElevator: 'internal',
    description: 'Inner system jump point corridor linking to the Caliban warzone - Internal Cargo Elevator ONLY.',
  },

  // MONOX (PYRO II) (10.62 Gm / 0.07 AU)
  {
    name: 'Ruin Station',
    system: 'Pyro',
    planet: 'Terminus',
    type: 'station',
    faction: 'Pyrotechnic Amalgamated',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'external',
    description: 'Historic derelict orbital station converted into Pyro’s primary trade & mission hub with External & Internal Cargo Elevators (Loading Dock + Hangars).',
  },
  {
    name: 'Checkmate Station',
    system: 'Pyro',
    planet: 'Monox',
    type: 'station',
    faction: 'Headhunters',
    distanceGm: 10.62, distanceAU: 0.07,
    cargoElevator: 'external',
    description: 'Headhunters fortress station (Pyro II L4) equipped with External & Internal Cargo Elevators (Loading Dock + Hangars) and heavy defenses.',
  },
  {
    name: 'Sunset Mesa',
    system: 'Pyro',
    planet: 'Monox',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 10.62, distanceAU: 0.07,
    cargoElevator: 'internal',
    description: 'CfP agricultural and trading settlement atop the red sandstone plateau - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Arid Reach',
    system: 'Pyro',
    planet: 'Monox',
    type: 'settlement',
    faction: 'Headhunters',
    distanceGm: 10.62, distanceAU: 0.07,
    cargoElevator: 'internal',
    description: 'Headhunters garrison and scrap market nestled within the canyon floor - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Slowburn Depot',
    system: 'Pyro',
    planet: 'Monox',
    type: 'outpost',
    faction: 'XenoThreat',
    distanceGm: 10.62, distanceAU: 0.07,
    cargoElevator: 'internal',
    description: 'Underground weapon and munitions caching post - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Yang's Place",
    system: 'Pyro',
    planet: 'Monox',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 10.62, distanceAU: 0.07,
    cargoElevator: 'internal',
    description: 'Independent homestead trading hydroponic food and mechanical parts - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Ostler's Claim",
    system: 'Pyro',
    planet: 'Monox',
    type: 'outpost',
    faction: 'Headhunters',
    distanceGm: 10.62, distanceAU: 0.07,
    cargoElevator: 'internal',
    description: 'Scrap processing and illicit salvage yard - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Last Ditch',
    system: 'Pyro',
    planet: 'Monox',
    type: 'settlement',
    faction: 'XenoThreat',
    distanceGm: 10.62, distanceAU: 0.07,
    cargoElevator: 'internal',
    description: 'Defensive compound guarding the western mineral canyons - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Jackson's Swap",
    system: 'Pyro',
    planet: 'Monox',
    type: 'outpost',
    faction: 'Citizens for Prosperity',
    distanceGm: 10.62, distanceAU: 0.07,
    cargoElevator: 'internal',
    description: 'Open-air barter exchange for copper, tungsten, and ration packs - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Rustville',
    system: 'Pyro',
    planet: 'Monox',
    type: 'settlement',
    faction: 'Independent',
    distanceGm: 10.62, distanceAU: 0.07,
    cargoElevator: 'internal',
    description: 'Neutral shantytown built around a crashed Hull D bulk transport - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Sandstone Ridge',
    system: 'Pyro',
    planet: 'Monox',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 10.62, distanceAU: 0.07,
    cargoElevator: 'internal',
    description: 'CfP moisture farming and ore distribution depot - Internal Cargo Elevator ONLY.',
  },

  // BELT ALPHA / AKIRO CLUSTER (180 Gm / 1.20 AU)
  {
    name: 'Akiro Cluster Station',
    system: 'Pyro',
    planet: 'Akiro Cluster',
    type: 'station',
    faction: 'Independent',
    distanceGm: 14.5, distanceAU: 0.10,
    cargoElevator: 'internal',
    description: 'Dense asteroid cluster waypoint and prospector depot (Belt Alpha) - Internal Cargo Elevator ONLY.',
  },

  // BLOOM (PYRO III) (17.80 Gm / 0.12 AU)
  {
    name: 'Patch City Station',
    system: 'Pyro',
    planet: 'Bloom',
    type: 'station',
    faction: 'Independent',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'Modular freeport station in Bloom orbit (Pyro III L3) - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Starlight Service Station',
    system: 'Pyro',
    planet: 'Bloom',
    type: 'station',
    faction: 'Independent',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'Inner flare perimeter waypoint and refueling depot (Pyro III L1) - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'The Golden Riviera',
    system: 'Pyro',
    planet: 'Bloom',
    type: 'settlement',
    faction: 'Headhunters',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'Headhunters leisure and trade compound with extensive landing pads - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'The Yard',
    system: 'Pyro',
    planet: 'Bloom',
    type: 'settlement',
    faction: 'Headhunters',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'Massive chop shop and ship component black market depot - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Narena's Rest",
    system: 'Pyro',
    planet: 'Bloom',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'Peaceful trading commune with fertile greenhouse domes - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Windfall',
    system: 'Pyro',
    planet: 'Bloom',
    type: 'settlement',
    faction: 'Headhunters',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'Fortified perimeter base overseeing southern mineral veins - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Carver's Ridge",
    system: 'Pyro',
    planet: 'Bloom',
    type: 'settlement',
    faction: 'Headhunters',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'High-elevation watchpost and heavy munitions depot - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Shadowfall',
    system: 'Pyro',
    planet: 'Bloom',
    type: 'settlement',
    faction: 'XenoThreat',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'Concealed raider camp with active freight elevators - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Bueno Ravine',
    system: 'Pyro',
    planet: 'Bloom',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'CfP supply depot supplying clean water and agricultural goods - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Prospect Depot',
    system: 'Pyro',
    planet: 'Bloom',
    type: 'outpost',
    faction: 'XenoThreat',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'Automated mineral collection warehouse - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Frigid Knot',
    system: 'Pyro',
    planet: 'Bloom',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'Alpine outpost specializing in chilled bioculture storage - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Shepherd's Rest",
    system: 'Pyro',
    planet: 'Bloom',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'Refugee and pilot respite waypoint with medical bays - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Timberline',
    system: 'Pyro',
    planet: 'Bloom',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'Forest-edge lumber and construction material depot - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Mount Vesper',
    system: 'Pyro',
    planet: 'Bloom',
    type: 'settlement',
    faction: 'Independent',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'High-altitude relay and communication tower - Internal Cargo Elevator ONLY.',
  },

  // PYRO IV (43.23 Gm / 0.29 AU)
  {
    name: 'Orbituary',
    system: 'Pyro',
    planet: 'Bloom',
    type: 'station',
    faction: 'Independent',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'external',
    description: 'Neutral high-orbit waypoint station (Pyro III) with External & Internal Cargo Elevators (Loading Dock + Hangars).',
  },
  {
    name: 'Fallow Field',
    system: 'Pyro',
    planet: 'Pyro IV',
    type: 'settlement',
    faction: 'Headhunters',
    distanceGm: 43.23, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Crater-edge salvage settlement harvesting decaying planetary crust - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Dinger's Depot",
    system: 'Pyro',
    planet: 'Pyro IV',
    type: 'outpost',
    faction: 'XenoThreat',
    distanceGm: 43.23, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Heavily protected underground bunker - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Chawla's Beach",
    system: 'Pyro',
    planet: 'Pyro IV',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 43.23, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Coastline silt mining and refining station - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Sacren's Plot",
    system: 'Pyro',
    planet: 'Pyro IV',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 43.23, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Small homestead trading in crystal fragments - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Goner's Deal",
    system: 'Pyro',
    planet: 'Pyro IV',
    type: 'outpost',
    faction: 'Headhunters',
    distanceGm: 43.23, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Smugglers’ drop-off point with concealed freight bay - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Farro Data Center IV',
    system: 'Pyro',
    planet: 'Pyro IV',
    type: 'datacenter',
    faction: 'Independent',
    distanceGm: 43.23, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Sub-surface cryogenic mainframe facility - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Jagged Crest',
    system: 'Pyro',
    planet: 'Pyro IV',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 43.23, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Rift-side surveyor station monitoring seismic shifts - Internal Cargo Elevator ONLY.',
  },

  // PYRO V & MOONS (42.94 Gm / 0.29 AU)
  {
    name: 'Gaslight',
    system: 'Pyro',
    planet: 'Pyro V',
    type: 'station',
    faction: 'Independent',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'external',
    description: 'Atmospheric gas refinery and fueling platform (Pyro V L2) with External & Internal Cargo Elevators (Loading Dock + Hangars).',
  },
  {
    name: "Rod's Fuel 'N Supplies",
    system: 'Pyro',
    planet: 'Pyro V',
    type: 'station',
    faction: 'Independent',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Lagrange refueling waypoint (Pyro V L4) - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Rat's Nest",
    system: 'Pyro',
    planet: 'Pyro V',
    type: 'station',
    faction: 'XenoThreat',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Fortified XenoThreat pirate bastion (Pyro V L5) - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Ashland',
    system: 'Pyro',
    planet: 'Ignis',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Volcanic ash filtration and geothermal energy hub on Ignis - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Kabir's Post",
    system: 'Pyro',
    planet: 'Ignis',
    type: 'outpost',
    faction: 'Headhunters',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Armed lookout guarding basalt quarry operations on Ignis - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Cinder Flat',
    system: 'Pyro',
    planet: 'Ignis',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Black-sand surface landing field for bulk ore loaders - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Seer's Canyon",
    system: 'Pyro',
    planet: 'Vatra',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Sheltered sulfur-harvesting commune inside Vatra’s geothermal rift - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Vatra Magma Basin',
    system: 'Pyro',
    planet: 'Vatra',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'High-temperature industrial foundry processing pyrolite ores - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Sulfur Springs',
    system: 'Pyro',
    planet: 'Vatra',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Chemical processing station extracting high-grade industrial sulfur - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Adir Outpost',
    system: 'Pyro',
    planet: 'Adir',
    type: 'outpost',
    faction: 'Headhunters',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Fortified bunker controlling the impact crater on Adir - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Iron Ridge',
    system: 'Pyro',
    planet: 'Adir',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Dense iron and titanium strip-mining compound on Adir - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Crater Depot',
    system: 'Pyro',
    planet: 'Adir',
    type: 'outpost',
    faction: 'Headhunters',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Vehicle repair and ground hangar station on Adir - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Fairo Scrap Yard',
    system: 'Pyro',
    planet: 'Fairo',
    type: 'outpost',
    faction: 'XenoThreat',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Sprawling ship dismantling yard on Fairo’s low-gravity plains - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Faultline',
    system: 'Pyro',
    planet: 'Fairo',
    type: 'outpost',
    faction: 'XenoThreat',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Trench outpost guarding scrap metal transport lines on Fairo - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Fuego Refinery',
    system: 'Pyro',
    planet: 'Fuego',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Geothermal refinery synthesizing rocket propellants and kerosene - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Geyser Flats',
    system: 'Pyro',
    planet: 'Fuego',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Steam turbine settlement generating regional power grids on Fuego - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Vuur Data Hub',
    system: 'Pyro',
    planet: 'Vuur',
    type: 'datacenter',
    faction: 'Independent',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Sub-zero subterranean datacenter on frozen moon Vuur - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Frostpoint',
    system: 'Pyro',
    planet: 'Vuur',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 42.94, distanceAU: 0.29,
    cargoElevator: 'internal',
    description: 'Cryogenic liquid gas bottling station on Vuur - Internal Cargo Elevator ONLY.',
  },

  // TERMINUS (PYRO VI) (68.32 Gm / 0.46 AU)
  {
    name: 'Megumi Refueling',
    system: 'Pyro',
    planet: 'Terminus',
    type: 'station',
    faction: 'Independent',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'external',
    description: 'Lagrange refueling outpost (Pyro VI L5) equipped with External & Internal Cargo Elevators (Loading Dock + Hangars).',
  },
  {
    name: 'Endgame',
    system: 'Pyro',
    planet: 'Terminus',
    type: 'station',
    faction: 'Independent',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'Remote frontier station (Pyro VI L3) in the Terminus cluster - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Dudley & Daughters',
    system: 'Pyro',
    planet: 'Terminus',
    type: 'station',
    faction: 'Independent',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'Frontier depot and repair docks (Pyro VI L4) - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Patch City',
    system: 'Pyro',
    planet: 'Bloom',
    type: 'station',
    faction: 'Independent',
    distanceGm: 17.80, distanceAU: 0.12,
    cargoElevator: 'internal',
    description: 'Modular freeport station in Bloom orbit (Pyro III L3) - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Dudley Outpost',
    system: 'Pyro',
    planet: 'Terminus',
    type: 'settlement',
    faction: 'Independent',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'Remote trading outpost perched on Terminus’s northern glaciers - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Scarper's Turn",
    system: 'Pyro',
    planet: 'Terminus',
    type: 'settlement',
    faction: 'XenoThreat',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'Raider airfield and forward intercept base - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Rough Landing',
    system: 'Pyro',
    planet: 'Terminus',
    type: 'settlement',
    faction: 'Headhunters',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'Rugged frontier settlement with rough landing strips - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Bullock's Reach",
    system: 'Pyro',
    planet: 'Terminus',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'CfP ice-mining cooperative and water extraction station - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Blackrock Exchange',
    system: 'Pyro',
    planet: 'Terminus',
    type: 'outpost',
    faction: 'Citizens for Prosperity',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'Ore trading terminal built directly into the basalt cliffside - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Outpost 56L',
    system: 'Pyro',
    planet: 'Terminus',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'Automated weather tracking and cargo staging point - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Canard View',
    system: 'Pyro',
    planet: 'Terminus',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'Scenic high-altitude trading post on Terminus - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Last Landings',
    system: 'Pyro',
    planet: 'Terminus',
    type: 'settlement',
    faction: 'Headhunters',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'Perimeter base monitoring inbound jump traffic from outer system - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Watcher's Depot",
    system: 'Pyro',
    planet: 'Terminus',
    type: 'outpost',
    faction: 'XenoThreat',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'Early-warning sensor installation and weapons cache - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Stonetree',
    system: 'Pyro',
    planet: 'Terminus',
    type: 'settlement',
    faction: 'XenoThreat',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'Hardened fortified compound buried beneath granite spires - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Coldfront Station',
    system: 'Pyro',
    planet: 'Terminus',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'Cryogenic ice drilling camp on Terminus - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Glacier Ridge',
    system: 'Pyro',
    planet: 'Terminus',
    type: 'settlement',
    faction: 'Citizens for Prosperity',
    distanceGm: 68.32, distanceAU: 0.46,
    cargoElevator: 'internal',
    description: 'Long-range survey hub and fuel reserve - Internal Cargo Elevator ONLY.',
  },

  // PYRO JUMP POINT GATEWAYS
  {
    name: 'Stanton Gateway (Pyro Side)',
    system: 'Pyro',
    type: 'gateway',
    faction: 'Inter-System Jump Point',
    distanceGm: 36.7, distanceAU: 0.25,
    cargoElevator: 'external',
    description: 'Inter-system jump point linking Stanton to Pyro (2.80 AU / 418 Gm), equipped with External & Internal Cargo Elevators (Loading Dock + Hangars).',
  },
  {
    name: 'Nyx Gateway (Pyro Side)',
    system: 'Pyro',
    type: 'gateway',
    faction: 'Inter-System Jump Point',
    distanceGm: 53.8, distanceAU: 0.36,
    cargoElevator: 'external',
    description: 'Inter-system jump point leading into Nyx (4.10 AU / 613 Gm), equipped with External & Internal Cargo Elevators (Loading Dock + Hangars).',
  },
  {
    name: 'Hadrian Gateway (Pyro Side)',
    system: 'Pyro',
    type: 'gateway',
    faction: 'Inter-System Jump Point',
    distanceGm: 49.2, distanceAU: 0.33,
    cargoElevator: 'internal',
    description: 'Deep corridor jump point connecting Pyro to Hadrian - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Castra Gateway (Pyro Side)',
    system: 'Pyro',
    type: 'gateway',
    faction: 'Inter-System Jump Point',
    distanceGm: 62.3, distanceAU: 0.42,
    cargoElevator: 'internal',
    description: 'Frontier militarized jump point linking into the Castra system - Internal Cargo Elevator ONLY.',
  },

  // ==========================================
  // NYX SYSTEM (VerseGuide Database)
  // Distance metric: Gigameters (Gm) & Astronomical Units (AU) from Nyx Star
  // ==========================================

  // NYX I (7.9 Gm / 0.53 AU)
  {
    name: 'Minerals Extraction Station 1',
    system: 'Nyx',
    planet: 'Nyx I',
    type: 'station',
    faction: 'Independent',
    distanceGm: 7.50, distanceAU: 0.05,
    cargoElevator: 'internal',
    description: 'Deep space automated mining refinery platform orbiting close to Nyx I - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Smuggler's Run Depot",
    system: 'Nyx',
    planet: 'Nyx I',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 7.50, distanceAU: 0.05,
    cargoElevator: 'internal',
    description: 'Concealed asteroid crevice caching post for unregulated quantum fuel - Internal Cargo Elevator ONLY.',
  },

  // DELAMAR / GLACIEM RING (15.4 Gm / 1.03 AU)
  {
    name: 'Levski - Grand Barter Freight',
    system: 'Nyx',
    planet: 'Delamar',
    type: 'city',
    faction: "People's Alliance",
    distanceGm: 15.4, distanceAU: 0.10,
    cargoElevator: 'external',
    description: 'People’s Alliance asteroid mining settlement on Delamar; legendary freeport with External & Internal Cargo Elevators (Loading Dock + Hangars).',
  },
  {
    name: 'Levski - Borehole Mining Deck',
    system: 'Nyx',
    planet: 'Delamar',
    type: 'settlement',
    faction: "People's Alliance",
    distanceGm: 15.4, distanceAU: 0.10,
    cargoElevator: 'internal',
    description: 'Deep crater borehole industrial loading docks inside Delamar - Internal Cargo Elevator ONLY.',
  },
  {
    name: "Prospector's Claim Outpost",
    system: 'Nyx',
    planet: 'Delamar',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 15.4, distanceAU: 0.10,
    cargoElevator: 'internal',
    description: 'Independent asteroid surface claim extracting raw gemstone pockets - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Delamar Mining Area 12',
    system: 'Nyx',
    planet: 'Delamar',
    type: 'outpost',
    faction: 'Independent',
    distanceGm: 15.4, distanceAU: 0.10,
    cargoElevator: 'internal',
    description: 'High-density mineral quarry operating along the crater perimeter - Internal Cargo Elevator ONLY.',
  },

  // NYX II (22.1 Gm / 1.48 AU)
  {
    name: 'Orbital Research Depot Nyx II',
    system: 'Nyx',
    planet: 'Nyx II',
    type: 'station',
    faction: 'Independent',
    distanceGm: 22.1, distanceAU: 0.15,
    cargoElevator: 'internal',
    description: 'High-orbit orbital laboratory studying dense atmospheric acid clouds - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Acidic Cloud Refinery Platform',
    system: 'Nyx',
    planet: 'Nyx II',
    type: 'station',
    faction: 'Independent',
    distanceGm: 22.1, distanceAU: 0.15,
    cargoElevator: 'internal',
    description: 'Suspended atmospheric gas harvesting refinery above Nyx II - Internal Cargo Elevator ONLY.',
  },

  // NYX III (38.5 Gm / 2.57 AU)
  {
    name: 'Deep Core Extraction Platform',
    system: 'Nyx',
    planet: 'Nyx III',
    type: 'station',
    faction: 'Independent',
    distanceGm: 38.5, distanceAU: 0.26,
    cargoElevator: 'internal',
    description: 'Automated heavy drilling rig operating in outer ice field orbit - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Rim Cold Research Post',
    system: 'Nyx',
    planet: 'Nyx III',
    type: 'station',
    faction: 'Independent',
    distanceGm: 38.5, distanceAU: 0.26,
    cargoElevator: 'internal',
    description: 'Outer nebula astronomical observation platform - Internal Cargo Elevator ONLY.',
  },

  // NYX JUMP POINT GATEWAYS
  {
    name: 'Pyro Gateway (Nyx Side)',
    system: 'Nyx',
    type: 'gateway',
    faction: 'Inter-System Jump Point',
    distanceGm: 29.0, distanceAU: 0.19,
    cargoElevator: 'external',
    description: 'Inter-system jump point station linking Nyx to Pyro (1.94 AU / 29.0 Gm), equipped with External & Internal Cargo Elevators (Loading Dock + Hangars).',
  },
  {
    name: 'Stanton Gateway (Nyx Side)',
    system: 'Nyx',
    type: 'gateway',
    faction: 'Inter-System Jump Point',
    distanceGm: 31.8,
    distanceAU: 0.21,
    cargoElevator: 'external',
    description: 'Inter-system jump point station connecting Nyx to Stanton, equipped with External & Internal Cargo Elevators (Loading Dock + Hangars).',
  },
  {
    name: 'Bremen Gateway (Nyx Side)',
    system: 'Nyx',
    type: 'gateway',
    faction: 'Inter-System Jump Point',
    distanceGm: 34.5, distanceAU: 0.23,
    cargoElevator: 'internal',
    description: 'Jump point corridor leading towards the Bremen agricultural hub - Internal Cargo Elevator ONLY.',
  },
  {
    name: 'Castra Gateway (Nyx Side)',
    system: 'Nyx',
    type: 'gateway',
    faction: 'Inter-System Jump Point',
    distanceGm: 36.2, distanceAU: 0.24,
    cargoElevator: 'internal',
    description: 'Outer jump gate linking Nyx with the Castra system - Internal Cargo Elevator ONLY.',
  },
];

// Pre-indexed location lookup table for O(1) access in NavMap & HaulingView
const normalizeLocationText = (val: string): string =>
  val.toLowerCase().replace(/[‘’`]/g, "'").trim();

const compactLocationKey = (val: string): string =>
  normalizeLocationText(val).replace(/[^a-z0-9]+/g, '');

const LOCATION_EXACT_INDEX = new Map<string, LocationEntry>();
const LOCATION_COMPACT_INDEX = new Map<string, LocationEntry>();
const LOCATION_LOWER_LIST: { lower: string; entry: LocationEntry }[] = [];
for (const entry of LOCATIONS_LIST) {
  const lower = normalizeLocationText(entry.name);
  if (!LOCATION_EXACT_INDEX.has(lower)) {
    LOCATION_EXACT_INDEX.set(lower, entry);
  }
  const compact = compactLocationKey(entry.name);
  if (compact && !LOCATION_COMPACT_INDEX.has(compact)) {
    LOCATION_COMPACT_INDEX.set(compact, entry);
  }
  LOCATION_LOWER_LIST.push({ lower, entry });
}

const LOCATION_FUZZY_CACHE = new Map<string, LocationEntry | null>();

export function findLocationEntry(locationName: string): LocationEntry | undefined {
  if (!locationName) return undefined;
  const lower = normalizeLocationText(locationName);
  if (!lower) return undefined;
  const exact = LOCATION_EXACT_INDEX.get(lower);
  if (exact) return exact;

  const compact = compactLocationKey(locationName);
  if (compact) {
    const compactMatch = LOCATION_COMPACT_INDEX.get(compact);
    if (compactMatch) return compactMatch;
  }

  if (LOCATION_FUZZY_CACHE.has(lower)) {
    return LOCATION_FUZZY_CACHE.get(lower) || undefined;
  }

  const matched = LOCATION_LOWER_LIST.find(
    (item) => item.lower.includes(lower) || lower.includes(item.lower)
  )?.entry;

  if (LOCATION_FUZZY_CACHE.size < 500) {
    LOCATION_FUZZY_CACHE.set(lower, matched || null);
  }
  return matched;
}

