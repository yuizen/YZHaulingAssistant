export type SystemName = 'Stanton' | 'Pyro' | 'Nyx';

export type CommodityCategory =
  | 'Metals'
  | 'Minerals'
  | 'Agricultural'
  | 'Medical'
  | 'Gas'
  | 'Illicit'
  | 'Industrial';

export interface LocationStop {
  id: string;
  location: string;
  scu: number;
  completed: boolean;
  commodity?: string;
}

export interface CargoPayload {
  id: string;
  commodity: string;
  qtySCU: number;
  pickups: LocationStop[];
  destinations: LocationStop[];
  origin?: string;
  destination?: string;
}

export interface ContainerBox {
  id: string;
  size: number; // 1, 2, 4, 8, 16, 24, 32
  collected: boolean;
}

export interface HaulingContract {
  id: string;
  name: string;
  payout: number; // in aUEC
  maxBox: number; // e.g. 8, 16, 24, 32
  status: 'ready' | 'in_transit' | 'completed';
  payloads: CargoPayload[];
  containers: ContainerBox[];
  inTruck: boolean;
  system?: SystemName;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  completionDurationSec?: number;
  batchId?: string;
  notes?: string;
}

export interface TradeRoute {
  id: string;
  commodity: string;
  category: CommodityCategory;
  buyLocation: string;
  buySystem: SystemName;
  buyPlanet: string;
  buyPrice: number;
  sellLocation: string;
  sellSystem: SystemName;
  sellPlanet: string;
  sellPrice: number;
  profitPerSCU: number;
  marginPercent: number;
  inventoryMax: number;
}

export interface MapSubStation {
  id: string;
  name: string;
  type: string;
  faction?: string;
  distanceGm?: number;
  distanceAU?: number;
  description?: string;
  cargoElevator?: 'external' | 'internal';
}

export interface MapNode {
  id: string;
  name: string;
  system: SystemName;
  type: 'star' | 'planet' | 'station' | 'gateway' | 'moon';
  parentPlanet?: string;
  orbitRadius: number; // Distance in arbitrary map units
  realGm: number; // Real distance in Gigameters from star
  realAU?: number; // Distance in Astronomical Units from star
  angle: number; // Current angle in radians
  color: string;
  size: number;
  subStations?: MapSubStation[];
  security: 'High' | 'Medium' | 'Low' | 'Lawless';
  faction?: string;
  description?: string;
  cargoElevator?: 'external' | 'internal';
}

export interface LocationEntry {
  name: string;
  system: SystemName;
  planet?: string;
  type: 'station' | 'settlement' | 'outpost' | 'gateway' | 'city' | 'datacenter' | 'moon';
  faction?: string;
  distanceGm?: number;
  distanceAU?: number;
  description?: string;
  cargoElevator?: 'external' | 'internal';
}

export interface CargoBayDefinition {
  id: string;
  name: string;
  capacitySCU: number;
  rows: number; // length in 2-SCU or 4-SCU blocks
  cols: number; // width
  height: number; // stack height in SCU
  color?: string;
  deckLabel?: string;
}

export interface ShipPreset {
  id: string;
  name: string;
  manufacturer: string;
  cargoSCU: number;
  maxContainerFit: number;
  gridConfig: string;
  image?: string;
  bays?: CargoBayDefinition[];
}
