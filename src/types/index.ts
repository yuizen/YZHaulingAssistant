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
  deliveredScu?: number;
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
  gameLogMissionId?: string;
  gameLogContractKey?: string;
  telemetryContractId?: string;
  giverName?: string;
  endsAtUnixMs?: number;
}

export interface GameLogStopHint {
  location: string;
  scu?: number;
  commodity?: string;
  objectiveId?: string;
  fromGameLog?: boolean;
}

export interface GameLogDraft {
  missionId: string;
  contractKey?: string;
  generatorName?: string;
  name: string;
  system?: SystemName;
  commodity?: string;
  totalSCU?: number;
  pickupCountHint?: number;
  dropoffCountHint?: number;
  pickups: GameLogStopHint[];
  destinations: GameLogStopHint[];
  rawObjectives: string[];
  detectedAt: string;
}

export type GameLogSyncStatus =
  | 'off'
  | 'connecting'
  | 'live'
  | 'snapshot'
  | 'unsupported'
  | 'denied';

export interface GameLogTelemetryState {
  status: GameLogSyncStatus;
  source?: 'browser' | 'snapshot' | 'bridge';
  fileName?: string;
  fileSizeBytes?: number;
  lastUpdatedAt?: string;
  shardId?: string;
  playerName?: string;
  buildVersion?: string;
  currentSystem?: SystemName;
  currentLocation?: string;
  jurisdiction?: string;
  lastFreightEvent?: string;
  errorMessage?: string;
}

export interface GameLogBridgeChunk {
  fileName?: string;
  fileSizeBytes?: number;
  reset?: boolean;
  text: string;
}

export interface GameLogOcrMergeSummary {
  keptFromGameLog: string[];
  filledFromOcr: string[];
  matchedMissionId: string;
}

export interface ContractFusionSummary {
  mode: 'both' | 'bridge' | 'gamelog' | 'ocr';
  keptFromBridge: string[];
  keptFromGameLog: string[];
  filledFromOcr: string[];
  matchedMissionId?: string;
  matchedTelemetryId?: string;
  bridgeMismatch?: {
    bridgeDestination: string;
    ocrDestinations: string[];
    bridgeTitle?: string;
  };
  bridgeIgnoredReason?: 'already_saved' | 'mismatch';
  ignoredSavedContractName?: string;
  ignoredBridgeTitle?: string;
  ignoredBridgeDestination?: string;
}

export type RouteOptimizationMode = 'density' | 'shortest' | 'internal_first';

export interface Vector3M {
  x: number;
  y: number;
  z: number;
}

export interface ShowLocationCoord {
  x: number;
  y: number;
  z: number;
  system?: SystemName;
  nearestBodyId?: string;
  nearestBodyName?: string;
  distanceFromBodyKm?: number;
  raw?: string;
  updatedAt: string;
}

export type TelemetryBridgeStatus = 'off' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface TelemetryQuantumTravel {
  state: 'UNSPECIFIED' | 'OFF' | 'IDLE' | 'ALIGNING' | 'TRAVELING' | 'COOLDOWN';
  destinationName?: string;
  remainingDistanceM?: number;
  etaSeconds?: number;
  updatedAtMs?: number;
  initialDistanceM?: number;
}

export interface TelemetryTrackedContract {
  revision: number;
  contractId?: string;
  title?: string;
  giverName?: string;
  currentObjectiveText?: string;
  objectivesCompleted?: number;
  objectivesTotal?: number;
  endsAtUnixMs?: number | null;
  payout?: number | null;
}

export interface HaulingTelemetrySnapshot {
  protocolVersion: 1;
  bridgeConnectedToGame: boolean;
  location?: {
    system?: string;
    name?: string;
  } | null;
  ship?: {
    name?: string;
    className?: string;
  } | null;
  uecBalance?: number | null;
  quantumTravel?: TelemetryQuantumTravel | null;
  trackedContract?: TelemetryTrackedContract | null;
  showLocation?: {
    x: number;
    y: number;
    z: number;
    raw?: string;
  } | null;
}

export interface CalibratedLegRecord {
  fromKey: string;
  toKey: string;
  distanceGm: number;
  samples: number;
  updatedAt: string;
}

export interface TelemetryBridgeState {
  status: TelemetryBridgeStatus;
  url: string;
  bridgeConnectedToGame: boolean;
  lastMessageAt?: string;
  errorMessage?: string;
  currentSystem?: SystemName;
  currentLocation?: string;
  activeShipId?: string;
  activeShipName?: string;
  uecBalance?: number;
  sessionUecStart?: number;
  sessionUecDelta?: number;
  quantumTravel?: TelemetryQuantumTravel | null;
  trackedContract?: TelemetryTrackedContract | null;
  showLocation?: ShowLocationCoord | null;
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
  coordsM?: Vector3M; // Exact VerseGuide system-relative coordinates in meters (when available)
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
  rows: number; // length in 1.25m SCU grid units
  cols: number; // width in 1.25m SCU grid units
  height: number; // stack height in 1.25m SCU grid units
  color?: string;
  deckLabel?: string;
  isSecureVault?: boolean; // Shielded / secure lockups excluded from standard hauling capacity
  isManualOnly?: boolean; // Optional/buggy grid excluded from automatic hauling & totals, but available for manual placement
  exclusionNote?: string; // Optional warning explaining why the grid is excluded from auto-packing
  maxBoxFit?: number; // Explicit max crate SCU size accepted on this bay's mag-lock grid
  maxSizeCounts?: Partial<Record<number, number>>; // Per-crate-size grid capacity limit (e.g. max 32-SCU slots)
}

export interface ShipPreset {
  id: string;
  name: string;
  manufacturer: string;
  cargoSCU: number;
  maxContainerFit: number;
  gridConfig: string;
  isConcept?: boolean;
  image?: string;
  bays?: CargoBayDefinition[];
}
