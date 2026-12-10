import { ShipPreset, CargoBayDefinition } from '../types';

export const SHIPS_PRESETS: ShipPreset[] = [
  {
    id: 'ironclad-assault',
    name: 'Drake Ironclad Assault',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 1456,
    maxContainerFit: 32,
    gridConfig: 'Dual 720 SCU Armored Combat Cargo Bays (1,440 SCU · 36× 32-SCU) + 16 SCU Manual-Only Elevators',
    bays: [
      { id: 'ica-port-deck', name: 'Port Combat Deck', capacitySCU: 720, rows: 20, cols: 6, height: 6, color: '#a855f7', maxBoxFit: 32, maxSizeCounts: { 32: 18 }, deckLabel: 'PORT COMBAT BAY · 720 SCU (18× 32-SCU MAX)' },
      { id: 'ica-stbd-deck', name: 'Starboard Combat Deck', capacitySCU: 720, rows: 20, cols: 6, height: 6, color: '#c084fc', maxBoxFit: 32, maxSizeCounts: { 32: 18 }, deckLabel: 'STARBOARD COMBAT BAY · 720 SCU (18× 32-SCU MAX)' },
      { id: 'ica-elevators', name: 'Dual Cargo Elevators', capacitySCU: 16, rows: 4, cols: 2, height: 2, color: '#f59e0b', isManualOnly: true, exclusionNote: 'Buggy elevator grid in-game (cargo may disappear). Excluded from hauling totals; available for manual placement only.', maxBoxFit: 8, maxSizeCounts: { 8: 2 }, deckLabel: 'ELEVATORS · 16 SCU (MANUAL ONLY · BUGGY GRID)' },
    ],
  },
  {
    id: 'ironclad',
    name: 'Drake Ironclad',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 2216,
    maxContainerFit: 32,
    gridConfig: '2,160 SCU Haulable Main Hold (54× 32-SCU) + 16 SCU Manual-Only Elevators + 40 SCU Secured Bay',
    bays: [
      { id: 'ic-fwd-port', name: 'Forward Port Heavy Deck', capacitySCU: 720, rows: 20, cols: 6, height: 6, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 18 }, deckLabel: 'BAY 01 · FWD PORT (720 SCU · 18× 32-SCU MAX)' },
      { id: 'ic-fwd-stbd', name: 'Forward Starboard Heavy Deck', capacitySCU: 720, rows: 20, cols: 6, height: 6, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 18 }, deckLabel: 'BAY 02 · FWD STBD (720 SCU · 18× 32-SCU MAX)' },
      { id: 'ic-aft-port', name: 'Aft Port Secondary Deck', capacitySCU: 360, rows: 10, cols: 6, height: 6, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 9 }, deckLabel: 'BAY 03 · AFT PORT (360 SCU · 9× 32-SCU MAX)' },
      { id: 'ic-aft-stbd', name: 'Aft Starboard Secondary Deck', capacitySCU: 360, rows: 10, cols: 6, height: 6, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 9 }, deckLabel: 'BAY 04 · AFT STBD (360 SCU · 9× 32-SCU MAX)' },
      { id: 'ic-elevators', name: 'Dual Cargo Elevators', capacitySCU: 16, rows: 4, cols: 2, height: 2, color: '#f59e0b', isManualOnly: true, exclusionNote: 'Buggy elevator grid in-game (cargo may disappear). Excluded from hauling totals; available for manual placement only.', maxBoxFit: 8, maxSizeCounts: { 8: 2 }, deckLabel: 'ELEVATORS · 16 SCU (MANUAL ONLY · BUGGY GRID)' },
      { id: 'ic-sec-vault', name: 'Secured Cargo Bay', capacitySCU: 40, rows: 10, cols: 2, height: 2, color: '#f59e0b', isSecureVault: true, maxBoxFit: 2, deckLabel: 'SECURED BAY · 40 SCU (MAX 2-SCU · NO HAULING)' },
    ],
  },
  {
    id: 'hull-e',
    name: 'MISC Hull E',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 12288,
    maxContainerFit: 32,
    isConcept: true,
    gridConfig: '4× Massive External Spindle Quadrants (16× 768 SCU · 384× 32-SCU Max)',
    bays: [
      { id: 'he-spindle-1', name: 'Upper Port Spindle Quadrant', capacitySCU: 3072, rows: 32, cols: 16, height: 6, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 96 }, deckLabel: 'QUADRANT 01 · 3,072 SCU (96× 32-SCU)' },
      { id: 'he-spindle-2', name: 'Upper Starboard Spindle Quadrant', capacitySCU: 3072, rows: 32, cols: 16, height: 6, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 96 }, deckLabel: 'QUADRANT 02 · 3,072 SCU (96× 32-SCU)' },
      { id: 'he-spindle-3', name: 'Lower Port Spindle Quadrant', capacitySCU: 3072, rows: 32, cols: 16, height: 6, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 96 }, deckLabel: 'QUADRANT 03 · 3,072 SCU (96× 32-SCU)' },
      { id: 'he-spindle-4', name: 'Lower Starboard Spindle Quadrant', capacitySCU: 3072, rows: 32, cols: 16, height: 6, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 96 }, deckLabel: 'QUADRANT 04 · 3,072 SCU (96× 32-SCU)' },
    ],
  },
  {
    id: 'hull-d',
    name: 'MISC Hull D',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 6912,
    maxContainerFit: 32,
    isConcept: true,
    gridConfig: '3× External Spindle Ring Arrays (12× 576 SCU · 216× 32-SCU Max)',
    bays: [
      { id: 'hd-ring-1', name: 'Forward Spindle Array', capacitySCU: 2304, rows: 24, cols: 16, height: 6, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 72 }, deckLabel: 'ARRAY 01 · 2,304 SCU (72× 32-SCU)' },
      { id: 'hd-ring-2', name: 'Midship Spindle Array', capacitySCU: 2304, rows: 24, cols: 16, height: 6, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 72 }, deckLabel: 'ARRAY 02 · 2,304 SCU (72× 32-SCU)' },
      { id: 'hd-ring-3', name: 'Aft Spindle Array', capacitySCU: 2304, rows: 24, cols: 16, height: 6, color: '#14b8a6', maxBoxFit: 32, maxSizeCounts: { 32: 72 }, deckLabel: 'ARRAY 03 · 2,304 SCU (72× 32-SCU)' },
    ],
  },
  {
    id: 'hull-c',
    name: 'MISC Hull C',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 4608,
    maxContainerFit: 32,
    gridConfig: '4× External Spindle Quadrant Arrays (144× 32-SCU)',
    bays: [
      { id: 'hc-spindle-1', name: 'Port Upper Spindle Array', capacitySCU: 1152, rows: 24, cols: 8, height: 6, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 36 }, deckLabel: 'SPINDLE 01 · 1,152 SCU (36× 32-SCU)' },
      { id: 'hc-spindle-2', name: 'Starboard Upper Spindle Array', capacitySCU: 1152, rows: 24, cols: 8, height: 6, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 36 }, deckLabel: 'SPINDLE 02 · 1,152 SCU (36× 32-SCU)' },
      { id: 'hc-spindle-3', name: 'Port Lower Spindle Array', capacitySCU: 1152, rows: 24, cols: 8, height: 6, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 36 }, deckLabel: 'SPINDLE 03 · 1,152 SCU (36× 32-SCU)' },
      { id: 'hc-spindle-4', name: 'Starboard Lower Spindle Array', capacitySCU: 1152, rows: 24, cols: 8, height: 6, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 36 }, deckLabel: 'SPINDLE 04 · 1,152 SCU (36× 32-SCU)' },
    ],
  },
  {
    id: 'merchantman',
    name: 'Banu Merchantman',
    manufacturer: 'Banu',
    cargoSCU: 2880,
    maxContainerFit: 32,
    isConcept: true,
    gridConfig: 'Dual High-Bay Bazaar Freight Holds (2× 1,440 SCU · 90× 32-SCU Max)',
    bays: [
      { id: 'bmm-port', name: 'Port Cargo Deck', capacitySCU: 1440, rows: 24, cols: 6, height: 10, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 45 }, deckLabel: 'PORT HOLD · 1,440 SCU (45× 32-SCU)' },
      { id: 'bmm-stbd', name: 'Starboard Cargo Deck', capacitySCU: 1440, rows: 24, cols: 6, height: 10, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 45 }, deckLabel: 'STBD HOLD · 1,440 SCU (45× 32-SCU)' },
    ],
  },
  {
    id: 'idris-p',
    name: 'Aegis Idris-P',
    manufacturer: 'Aegis Dynamics',
    cargoSCU: 1374,
    maxContainerFit: 16,
    gridConfig: '16× Hangar Bays (1,024 SCU · ≤16-SCU) + Main Cargo Room (302 SCU · ≤16-SCU) + Secondary Room (48 SCU · ≤2-SCU)',
    bays: [
      { id: 'idrisp-hangar', name: 'Flight Hangar Cargo Grids (16× 64 SCU)', capacitySCU: 1024, rows: 32, cols: 8, height: 4, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 64 }, deckLabel: 'HANGAR BAYS · 1,024 SCU (64× 16-SCU MAX)' },
      { id: 'idrisp-main', name: 'Main Cargo Room', capacitySCU: 302, rows: 19, cols: 8, height: 2, color: '#2dd4bf', maxBoxFit: 16, maxSizeCounts: { 16: 15 }, deckLabel: 'MAIN CARGO · 302 SCU (15× 16-SCU MAX)' },
      { id: 'idrisp-sec', name: 'Secondary Cargo Room', capacitySCU: 48, rows: 6, cols: 4, height: 2, color: '#14b8a6', maxBoxFit: 2, deckLabel: 'SECONDARY · 48 SCU (MAX 2-SCU)' },
    ],
  },
  {
    id: 'idris-m',
    name: 'Aegis Idris-M',
    manufacturer: 'Aegis Dynamics',
    cargoSCU: 1326,
    maxContainerFit: 16,
    gridConfig: '16× Hangar Bays (1,024 SCU · ≤16-SCU) + Main Cargo Room (302 SCU · ≤16-SCU)',
    bays: [
      { id: 'idrism-hangar', name: 'Flight Hangar Cargo Grids (16× 64 SCU)', capacitySCU: 1024, rows: 32, cols: 8, height: 4, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 64 }, deckLabel: 'HANGAR BAYS · 1,024 SCU (64× 16-SCU MAX)' },
      { id: 'idrism-main', name: 'Main Cargo Room', capacitySCU: 302, rows: 19, cols: 8, height: 2, color: '#2dd4bf', maxBoxFit: 16, maxSizeCounts: { 16: 15 }, deckLabel: 'MAIN CARGO · 302 SCU (15× 16-SCU MAX)' },
    ],
  },
  {
    id: 'pioneer',
    name: 'Consolidated Outland Pioneer',
    manufacturer: 'Consolidated Outland',
    cargoSCU: 1000,
    maxContainerFit: 32,
    isConcept: true,
    gridConfig: 'Industrial Base-Building Freight Deck (10×4×25 · 30× 32-SCU Max)',
    bays: [
      { id: 'pioneer-main', name: 'Construction Material Deck', capacitySCU: 1000, rows: 25, cols: 10, height: 4, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 30 }, deckLabel: 'MAIN DECK · 1,000 SCU (30× 32-SCU MAX)' },
    ],
  },
  {
    id: 'galaxy-cargo',
    name: 'RSI Galaxy [Cargo]',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 792,
    maxContainerFit: 32,
    gridConfig: 'Cargo Module Hold (728 SCU · 19× 32-SCU) + Hangar Grids (64 SCU · ≤16-SCU)',
    bays: [
      { id: 'galc-port', name: 'Cargo Module Port Wing', capacitySCU: 256, rows: 16, cols: 4, height: 4, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 8 }, deckLabel: 'PORT WING · 256 SCU (8× 32-SCU)' },
      { id: 'galc-stbd', name: 'Cargo Module Starboard Wing', capacitySCU: 256, rows: 16, cols: 4, height: 4, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 8 }, deckLabel: 'STBD WING · 256 SCU (8× 32-SCU)' },
      { id: 'galc-center', name: 'Cargo Module Center Lift', capacitySCU: 216, rows: 12, cols: 6, height: 3, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 3 }, deckLabel: 'CENTER LIFT · 216 SCU (3× 32-SCU MAX)' },
      { id: 'galc-hangar', name: 'Aft Flight Hangar Strips', capacitySCU: 64, rows: 4, cols: 4, height: 4, color: '#14b8a6', maxBoxFit: 16, maxSizeCounts: { 16: 4 }, deckLabel: 'HANGAR · 64 SCU (4× 16-SCU MAX)' },
    ],
  },
  {
    id: 'c2-hercules',
    name: 'Crusader C2 Hercules Starlifter',
    manufacturer: 'Crusader Industries',
    cargoSCU: 696,
    maxContainerFit: 32,
    gridConfig: 'Large Main Grid (480 SCU · 14× 32-SCU) + Small Aft Grid (216 SCU · 6× 32-SCU)',
    bays: [
      { id: 'c2-fwd', name: 'Large Main Cargo Grid', capacitySCU: 480, rows: 15, cols: 8, height: 4, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 14 }, deckLabel: 'LARGE GRID · 480 SCU (14× 32-SCU MAX)' },
      { id: 'c2-aft', name: 'Small Aft Cargo Grid', capacitySCU: 216, rows: 9, cols: 6, height: 4, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 6 }, deckLabel: 'SMALL GRID · 216 SCU (6× 32-SCU MAX)' },
    ],
  },
  {
    id: 'railen',
    name: 'Gatac Railen',
    manufacturer: 'Gatac Manufacture',
    cargoSCU: 640,
    maxContainerFit: 32,
    gridConfig: '4× Main Pod Arrays (128 SCU) + 2× Aft Pod Arrays (64 SCU) · 20× 32-SCU',
    bays: [
      { id: 'rail-pod-1', name: 'Main Pod Array 01', capacitySCU: 128, rows: 8, cols: 4, height: 4, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 4 }, deckLabel: 'POD 01 · 128 SCU (4× 32-SCU)' },
      { id: 'rail-pod-2', name: 'Main Pod Array 02', capacitySCU: 128, rows: 8, cols: 4, height: 4, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 4 }, deckLabel: 'POD 02 · 128 SCU (4× 32-SCU)' },
      { id: 'rail-pod-3', name: 'Main Pod Array 03', capacitySCU: 128, rows: 8, cols: 4, height: 4, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 4 }, deckLabel: 'POD 03 · 128 SCU (4× 32-SCU)' },
      { id: 'rail-pod-4', name: 'Main Pod Array 04', capacitySCU: 128, rows: 8, cols: 4, height: 4, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 4 }, deckLabel: 'POD 04 · 128 SCU (4× 32-SCU)' },
      { id: 'rail-aft-1', name: 'Aft Pod Array Port', capacitySCU: 64, rows: 8, cols: 2, height: 4, color: '#14b8a6', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'AFT PORT · 64 SCU (2× 32-SCU)' },
      { id: 'rail-aft-2', name: 'Aft Pod Array Stbd', capacitySCU: 64, rows: 8, cols: 2, height: 4, color: '#14b8a6', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'AFT STBD · 64 SCU (2× 32-SCU)' },
    ],
  },
  {
    id: 'arrastra',
    name: 'RSI Arrastra',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 576,
    maxContainerFit: 32,
    isConcept: true,
    gridConfig: 'Refined Ore & Freight Cargo Deck (8×4×18 · 16× 32-SCU Max)',
    bays: [
      { id: 'arr-main', name: 'Main Refining Cargo Deck', capacitySCU: 576, rows: 18, cols: 8, height: 4, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 16 }, deckLabel: 'CARGO DECK · 576 SCU (16× 32-SCU MAX)' },
    ],
  },
  {
    id: 'caterpillar',
    name: 'Drake Caterpillar',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 576,
    maxContainerFit: 24,
    gridConfig: '4× Modular Cargo Bays (496 SCU) + Nose Hold (80 SCU) · Max 24-SCU (18×)',
    bays: [
      { id: 'cat-mod-1', name: 'Cargo Module 01', capacitySCU: 124, rows: 8, cols: 4, height: 4, color: '#38d9b9', maxBoxFit: 24, maxSizeCounts: { 24: 4, 16: 6 }, deckLabel: 'MOD 01 · 124 SCU (4× 24-SCU MAX)' },
      { id: 'cat-mod-2', name: 'Cargo Module 02', capacitySCU: 124, rows: 8, cols: 4, height: 4, color: '#38d9b9', maxBoxFit: 24, maxSizeCounts: { 24: 4, 16: 6 }, deckLabel: 'MOD 02 · 124 SCU (4× 24-SCU MAX)' },
      { id: 'cat-mod-3', name: 'Cargo Module 03', capacitySCU: 124, rows: 8, cols: 4, height: 4, color: '#2dd4bf', maxBoxFit: 24, maxSizeCounts: { 24: 4, 16: 6 }, deckLabel: 'MOD 03 · 124 SCU (4× 24-SCU MAX)' },
      { id: 'cat-mod-4', name: 'Cargo Module 04', capacitySCU: 124, rows: 8, cols: 4, height: 4, color: '#2dd4bf', maxBoxFit: 24, maxSizeCounts: { 24: 4, 16: 6 }, deckLabel: 'MOD 04 · 124 SCU (4× 24-SCU MAX)' },
      { id: 'cat-nose', name: 'Forward Nose Hold', capacitySCU: 80, rows: 6, cols: 5, height: 3, color: '#14b8a6', maxBoxFit: 24, maxSizeCounts: { 24: 2, 16: 3 }, deckLabel: 'NOSE BAY · 80 SCU (2× 24-SCU MAX)' },
    ],
  },
  {
    id: 'polaris',
    name: 'RSI Polaris',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 576,
    maxContainerFit: 32,
    gridConfig: 'Dual 288 SCU Main Cargo Decks (12× 32-SCU Max)',
    bays: [
      { id: 'pol-port', name: 'Port Cargo Bay', capacitySCU: 288, rows: 12, cols: 6, height: 4, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 6 }, deckLabel: 'PORT DECK · 288 SCU (6× 32-SCU)' },
      { id: 'pol-stbd', name: 'Starboard Cargo Bay', capacitySCU: 288, rows: 12, cols: 6, height: 4, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 6 }, deckLabel: 'STBD DECK · 288 SCU (6× 32-SCU)' },
    ],
  },
  {
    id: 'm2-hercules',
    name: 'Crusader M2 Hercules Starlifter',
    manufacturer: 'Crusader Industries',
    cargoSCU: 522,
    maxContainerFit: 32,
    gridConfig: 'Armored Large Grid (360 SCU · 7× 32-SCU) + Small Aft Grid (162 SCU · 3× 32-SCU)',
    bays: [
      { id: 'm2-large', name: 'Armored Large Cargo Grid', capacitySCU: 360, rows: 15, cols: 8, height: 3, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 7 }, deckLabel: 'LARGE GRID · 360 SCU (7× 32-SCU MAX)' },
      { id: 'm2-small', name: 'Armored Small Aft Grid', capacitySCU: 162, rows: 9, cols: 6, height: 3, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 3 }, deckLabel: 'SMALL GRID · 162 SCU (3× 32-SCU MAX)' },
    ],
  },
  {
    id: 'hull-b',
    name: 'MISC Hull B',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 512,
    maxContainerFit: 32,
    gridConfig: 'Telescoping Midsection Spindle Arms (16× 32-SCU)',
    bays: [
      { id: 'hb-spindle-port', name: 'Port Spindle Arms', capacitySCU: 256, rows: 16, cols: 4, height: 4, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 8 }, deckLabel: 'PORT ARMS · 256 SCU (8× 32-SCU)' },
      { id: 'hb-spindle-stbd', name: 'Starboard Spindle Arms', capacitySCU: 256, rows: 16, cols: 4, height: 4, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 8 }, deckLabel: 'STBD ARMS · 256 SCU (8× 32-SCU)' },
    ],
  },
  {
    id: 'carrack',
    name: 'Anvil Carrack',
    manufacturer: 'Anvil Aerospace',
    cargoSCU: 456,
    maxContainerFit: 16,
    gridConfig: '3× Modular Expedition Cargo Pods (152 SCU each · 24× 16-SCU Max)',
    bays: [
      { id: 'car-pod-1', name: 'Cargo Pod 01 (Forward)', capacitySCU: 152, rows: 10, cols: 4, height: 4, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 8 }, deckLabel: 'POD 01 · 152 SCU (8× 16-SCU MAX)' },
      { id: 'car-pod-2', name: 'Cargo Pod 02 (Center)', capacitySCU: 152, rows: 10, cols: 4, height: 4, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 8 }, deckLabel: 'POD 02 · 152 SCU (8× 16-SCU MAX)' },
      { id: 'car-pod-3', name: 'Cargo Pod 03 (Aft)', capacitySCU: 152, rows: 10, cols: 4, height: 4, color: '#2dd4bf', maxBoxFit: 16, maxSizeCounts: { 16: 8 }, deckLabel: 'POD 03 · 152 SCU (8× 16-SCU MAX)' },
    ],
  },
  {
    id: 'reclaimer',
    name: 'Aegis Reclaimer',
    manufacturer: 'Aegis Dynamics',
    cargoSCU: 420,
    maxContainerFit: 16,
    gridConfig: 'Salvage Processing (240 SCU · 10× 16-SCU) + Cargo Hold (180 SCU · Max 8-SCU)',
    bays: [
      { id: 'rec-processing', name: 'Salvage Processing Deck', capacitySCU: 240, rows: 12, cols: 10, height: 2, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 10 }, deckLabel: 'PROCESSING · 240 SCU (10× 16-SCU MAX)' },
      { id: 'rec-hold', name: 'Lower Cargo Hold', capacitySCU: 180, rows: 12, cols: 5, height: 3, color: '#2dd4bf', maxBoxFit: 8, deckLabel: 'CARGO HOLD · 180 SCU (MAX 8-SCU)' },
    ],
  },
  {
    id: 'liberator',
    name: 'Anvil Liberator',
    manufacturer: 'Anvil Aerospace',
    cargoSCU: 400,
    maxContainerFit: 32,
    gridConfig: '3× Vehicle & Freight Cargo Bays (128 + 192 + 80 SCU · 10× 32-SCU)',
    bays: [
      { id: 'lib-bay-1', name: 'Bay 1 (Forward Side)', capacitySCU: 128, rows: 8, cols: 4, height: 4, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 4 }, deckLabel: 'BAY 01 · 128 SCU (4× 32-SCU)' },
      { id: 'lib-bay-2', name: 'Bay 2 (Main Deck)', capacitySCU: 192, rows: 8, cols: 6, height: 4, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 6 }, deckLabel: 'BAY 02 · 192 SCU (6× 32-SCU)' },
      { id: 'lib-bay-3', name: 'Bay 3 (Lower Hold)', capacitySCU: 80, rows: 5, cols: 4, height: 4, color: '#14b8a6', maxBoxFit: 16, deckLabel: 'BAY 03 · 80 SCU (MAX 16-SCU)' },
    ],
  },
  {
    id: '890-jump',
    name: 'Origin 890 Jump',
    manufacturer: 'Origin Jumpworks',
    cargoSCU: 388,
    maxContainerFit: 32,
    gridConfig: 'Main Cargo Lift (288 SCU · 6× 32-SCU) + 6× Auxiliary Racks (100 SCU)',
    bays: [
      { id: '890-main', name: 'Main Cargo Lift Grid', capacitySCU: 288, rows: 12, cols: 6, height: 4, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 6 }, deckLabel: 'MAIN LIFT · 288 SCU (6× 32-SCU)' },
      { id: '890-aux', name: 'Side & Aft Auxiliary Racks', capacitySCU: 100, rows: 10, cols: 5, height: 2, color: '#2dd4bf', maxBoxFit: 8, deckLabel: 'AUX RACKS · 100 SCU (MAX 8-SCU)' },
    ],
  },
  {
    id: 'starfarer',
    name: 'MISC Starfarer',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 291,
    maxContainerFit: 24,
    gridConfig: 'Main Dry Hold (175 SCU · 4× 24-SCU) + Dual Catwalk Racks (116 SCU)',
    bays: [
      { id: 'sf-main', name: 'Main Freight Hold', capacitySCU: 175, rows: 7, cols: 5, height: 5, color: '#38d9b9', maxBoxFit: 24, maxSizeCounts: { 24: 4, 16: 6 }, deckLabel: 'MAIN HOLD · 175 SCU (4× 24-SCU MAX)' },
      { id: 'sf-catwalk', name: 'Upper Catwalk Side Racks', capacitySCU: 116, rows: 10, cols: 6, height: 2, color: '#2dd4bf', maxBoxFit: 16, maxSizeCounts: { 16: 4 }, deckLabel: 'CATWALK · 116 SCU (MAX 16-SCU)' },
    ],
  },
  {
    id: 'starfarer-gemini',
    name: 'MISC Starfarer Gemini',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 291,
    maxContainerFit: 24,
    gridConfig: 'Armored Main Hold (175 SCU · 4× 24-SCU) + Catwalk Racks (116 SCU)',
    bays: [
      { id: 'sfg-main', name: 'Armored Main Hold', capacitySCU: 175, rows: 7, cols: 5, height: 5, color: '#38d9b9', maxBoxFit: 24, maxSizeCounts: { 24: 4, 16: 6 }, deckLabel: 'MAIN HOLD · 175 SCU (4× 24-SCU MAX)' },
      { id: 'sfg-catwalk', name: 'Upper Catwalk Side Racks', capacitySCU: 116, rows: 10, cols: 6, height: 2, color: '#2dd4bf', maxBoxFit: 16, maxSizeCounts: { 16: 4 }, deckLabel: 'CATWALK · 116 SCU (MAX 16-SCU)' },
    ],
  },
  {
    id: 'hermes',
    name: 'RSI Hermes',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 288,
    maxContainerFit: 32,
    gridConfig: 'Dual 144 SCU Long-Deck Freight Grids (8× 32-SCU Max)',
    bays: [
      { id: 'hermes-port', name: 'Port Freight Deck', capacitySCU: 144, rows: 18, cols: 4, height: 2, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 4 }, deckLabel: 'PORT · 144 SCU (4× 32-SCU)' },
      { id: 'hermes-stbd', name: 'Starboard Freight Deck', capacitySCU: 144, rows: 18, cols: 4, height: 2, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 4 }, deckLabel: 'STBD · 144 SCU (4× 32-SCU)' },
    ],
  },
  {
    id: 'constellation-centaurus',
    name: 'RSI Constellation Centaurus',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 240,
    maxContainerFit: 32,
    gridConfig: 'Extended Freight Elevator Platform Grid (6× 32-SCU Max)',
    bays: [
      { id: 'cent-main', name: 'Extended Freight Lift', capacitySCU: 240, rows: 10, cols: 6, height: 4, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 6 }, deckLabel: 'MAIN LIFT · 240 SCU (6× 32-SCU MAX)' },
    ],
  },
  {
    id: 'moth',
    name: 'ARGO MOTH',
    manufacturer: 'ARGO Astronautics',
    cargoSCU: 224,
    maxContainerFit: 16,
    gridConfig: 'Dual Processing Bays (192 SCU · ≤8-SCU) + Secondary Utility Grid (32 SCU · ≤16-SCU)',
    bays: [
      { id: 'moth-port', name: 'Port Industrial Bay', capacitySCU: 96, rows: 6, cols: 4, height: 4, color: '#f59e0b', maxBoxFit: 8, maxSizeCounts: { 8: 12 }, deckLabel: 'PORT BAY · 96 SCU (MAX 8-SCU)' },
      { id: 'moth-stbd', name: 'Starboard Industrial Bay', capacitySCU: 96, rows: 6, cols: 4, height: 4, color: '#fbbf24', maxBoxFit: 8, maxSizeCounts: { 8: 12 }, deckLabel: 'STBD BAY · 96 SCU (MAX 8-SCU)' },
      { id: 'moth-aux', name: 'Auxiliary Freight Grid', capacitySCU: 32, rows: 4, cols: 4, height: 2, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 2 }, deckLabel: 'AUX GRID · 32 SCU (2× 16-SCU MAX)' },
    ],
  },
  {
    id: 'starlancer-max',
    name: 'MISC Starlancer MAX',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 224,
    maxContainerFit: 32,
    gridConfig: 'Mid Port/Stbd Bays (128 SCU · 4× 32-SCU) + Aft Bays (96 SCU · 2× 32-SCU)',
    bays: [
      { id: 'slm-mid-port', name: 'Mid Bay (Port Side)', capacitySCU: 64, rows: 16, cols: 2, height: 2, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'MID PORT · 64 SCU (2× 32-SCU)' },
      { id: 'slm-mid-stbd', name: 'Mid Bay (Starboard Side)', capacitySCU: 64, rows: 16, cols: 2, height: 2, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'MID STBD · 64 SCU (2× 32-SCU)' },
      { id: 'slm-aft-port', name: 'Aft Bay (Port Side)', capacitySCU: 48, rows: 8, cols: 2, height: 3, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 1 }, deckLabel: 'AFT PORT · 48 SCU (1× 32-SCU)' },
      { id: 'slm-aft-stbd', name: 'Aft Bay (Starboard Side)', capacitySCU: 48, rows: 8, cols: 2, height: 3, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 1 }, deckLabel: 'AFT STBD · 48 SCU (1× 32-SCU)' },
    ],
  },
  {
    id: 'a2-hercules',
    name: 'Crusader A2 Hercules Starlifter',
    manufacturer: 'Crusader Industries',
    cargoSCU: 216,
    maxContainerFit: 32,
    gridConfig: 'Forward Utility Freight Deck (6× 32-SCU Max)',
    bays: [
      { id: 'a2-main', name: 'Main Freight Grid', capacitySCU: 216, rows: 18, cols: 6, height: 2, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 6 }, deckLabel: 'MAIN DECK · 216 SCU (6× 32-SCU MAX)' },
    ],
  },
  {
    id: 'raft',
    name: 'ARGO RAFT',
    manufacturer: 'ARGO Astronautics',
    cargoSCU: 192,
    maxContainerFit: 32,
    gridConfig: 'External Modular Container Locking Grid (6× 32-SCU)',
    bays: [
      { id: 'raft-main', name: 'External Grav-Lock Frame', capacitySCU: 192, rows: 12, cols: 8, height: 2, color: '#f59e0b', maxBoxFit: 32, maxSizeCounts: { 32: 6 }, deckLabel: 'EXTERNAL LOCKS · 192 SCU (6× 32-SCU)' },
    ],
  },
  {
    id: 'asgard',
    name: 'Anvil Asgard',
    manufacturer: 'Anvil Aerospace',
    cargoSCU: 180,
    maxContainerFit: 32,
    gridConfig: 'Heavy Freight Mag-Lock Deck (4× 32-SCU Max)',
    bays: [
      { id: 'asgard-main', name: 'Main Heavy Cargo Grid', capacitySCU: 180, rows: 9, cols: 5, height: 4, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 4 }, deckLabel: 'MAIN DECK · 180 SCU (4× 32-SCU MAX)' },
    ],
  },
  {
    id: 'taurus',
    name: 'RSI Constellation Taurus',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 174,
    maxContainerFit: 32,
    gridConfig: '168 SCU Main Elevator (2× 32-SCU Max) + 6 SCU Shielded Bay',
    bays: [
      { id: 'taurus-main', name: 'Main Cargo Elevator Grid', capacitySCU: 168, rows: 14, cols: 4, height: 3, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'MAIN LIFT · 168 SCU (2× 32-SCU MAX)' },
      { id: 'taurus-vault', name: 'Aft Shielded Smuggling Bay', capacitySCU: 6, rows: 3, cols: 2, height: 1, color: '#f59e0b', isSecureVault: true, maxBoxFit: 2, deckLabel: 'SHIELDED BAY · 6 SCU (MAX 2-SCU · NO HAULING)' },
    ],
  },
  {
    id: 'zeus-cl',
    name: 'RSI Zeus Mk II CL',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 128,
    maxContainerFit: 32,
    gridConfig: 'Main Hold (120 SCU · 2× 32-SCU) + Wing Nooks (8 SCU)',
    bays: [
      { id: 'zeuscl-main', name: 'Central Tractor Cargo Hold', capacitySCU: 120, rows: 8, cols: 5, height: 3, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'CENTRAL BAY · 120 SCU (2× 32-SCU MAX)' },
      { id: 'zeuscl-wing', name: 'Lateral Ramp Nooks', capacitySCU: 8, rows: 4, cols: 2, height: 1, color: '#2dd4bf', maxBoxFit: 4, deckLabel: 'RAMP NOOKS · 8 SCU (MAX 4-SCU)' },
    ],
  },
  {
    id: 'freelancer-max',
    name: 'MISC Freelancer MAX',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 120,
    maxContainerFit: 32,
    gridConfig: 'Widened Rear Bay (108 SCU · 2× 32-SCU) + Airlock Racks (12 SCU)',
    bays: [
      { id: 'flmax-main', name: 'Widened Rear Cargo Hold', capacitySCU: 108, rows: 9, cols: 4, height: 3, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'REAR BAY · 108 SCU (2× 32-SCU MAX)' },
      { id: 'flmax-fwd', name: 'Forward Side Airlock Racks', capacitySCU: 12, rows: 6, cols: 2, height: 2, color: '#2dd4bf', maxBoxFit: 4, deckLabel: 'AIRLOCK RACKS · 12 SCU (MAX 4-SCU)' },
    ],
  },
  {
    id: 'msr',
    name: 'Crusader Mercury Star Runner',
    manufacturer: 'Crusader Industries',
    cargoSCU: 114,
    maxContainerFit: 24,
    gridConfig: '108 SCU Main Deck (3× 24-SCU Max) + 6 SCU Shielded Hold',
    bays: [
      { id: 'msr-main', name: 'Main Cargo Deck', capacitySCU: 108, rows: 6, cols: 6, height: 3, color: '#38d9b9', maxBoxFit: 24, maxSizeCounts: { 24: 3 }, deckLabel: 'MAIN BAY · 108 SCU (3× 24-SCU MAX)' },
      { id: 'msr-vault', name: 'Shielded Smuggling Hold', capacitySCU: 6, rows: 3, cols: 1, height: 2, color: '#f59e0b', isSecureVault: true, maxBoxFit: 2, deckLabel: 'SHIELDED HOLD · 6 SCU (MAX 2-SCU · NO HAULING)' },
    ],
  },
  {
    id: 'andromeda',
    name: 'RSI Constellation Andromeda',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 96,
    maxContainerFit: 32,
    gridConfig: 'Central Hydraulic Cargo Elevator Deck (2× 32-SCU Max)',
    bays: [
      { id: 'andro-main', name: 'Hydraulic Cargo Lift', capacitySCU: 96, rows: 8, cols: 4, height: 3, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'CARGO LIFT · 96 SCU (2× 32-SCU MAX)' },
    ],
  },
  {
    id: 'aquila',
    name: 'RSI Constellation Aquila',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 96,
    maxContainerFit: 32,
    gridConfig: 'Central Exploration Cargo Elevator Deck (2× 32-SCU Max)',
    bays: [
      { id: 'aquila-main', name: 'Exploration Cargo Lift', capacitySCU: 96, rows: 8, cols: 4, height: 3, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'CARGO LIFT · 96 SCU (2× 32-SCU MAX)' },
    ],
  },
  {
    id: 'perseus',
    name: 'RSI Perseus',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 96,
    maxContainerFit: 32,
    gridConfig: 'Main Sub-Capital Munitions & Cargo Deck (8×2×6 · 3× 32-SCU Max)',
    bays: [
      { id: 'pers-main', name: 'Main Cargo & Munitions Deck', capacitySCU: 96, rows: 6, cols: 8, height: 2, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 3 }, deckLabel: 'MAIN DECK · 96 SCU (3× 32-SCU MAX)' },
    ],
  },
  {
    id: 'starlancer-tac',
    name: 'MISC Starlancer TAC',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 96,
    maxContainerFit: 32,
    gridConfig: 'Aft Cargo Bay Port & Starboard Strips (2× 48 SCU · 2× 32-SCU Max)',
    bays: [
      { id: 'sltac-port', name: 'Aft Cargo Bay (Port Side)', capacitySCU: 48, rows: 8, cols: 2, height: 3, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 1 }, deckLabel: 'AFT PORT · 48 SCU (1× 32-SCU)' },
      { id: 'sltac-stbd', name: 'Aft Cargo Bay (Starboard Side)', capacitySCU: 48, rows: 8, cols: 2, height: 3, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 1 }, deckLabel: 'AFT STBD · 48 SCU (1× 32-SCU)' },
    ],
  },
  {
    id: 'tyilui',
    name: 'Gatac Tyilui',
    manufacturer: 'Gatac Manufacture',
    cargoSCU: 96,
    maxContainerFit: 24,
    gridConfig: 'Dual 48 SCU Modular Bays (2× 4×2×6 · 4× 24-SCU Max)',
    bays: [
      { id: 'tyilui-bay-1', name: 'Primary Cargo Pod 01', capacitySCU: 48, rows: 6, cols: 4, height: 2, color: '#38d9b9', maxBoxFit: 24, maxSizeCounts: { 24: 2 }, deckLabel: 'POD 01 · 48 SCU (2× 24-SCU MAX)' },
      { id: 'tyilui-bay-2', name: 'Primary Cargo Pod 02', capacitySCU: 48, rows: 6, cols: 4, height: 2, color: '#2dd4bf', maxBoxFit: 24, maxSizeCounts: { 24: 2 }, deckLabel: 'POD 02 · 48 SCU (2× 24-SCU MAX)' },
    ],
  },
  {
    id: 'valkyrie',
    name: 'Anvil Valkyrie',
    manufacturer: 'Anvil Aerospace',
    cargoSCU: 90,
    maxContainerFit: 24,
    gridConfig: 'Lower Vehicle & Dropship Cargo Deck (2× 24-SCU Max)',
    bays: [
      { id: 'valk-main', name: 'Dropship Cargo Deck', capacitySCU: 90, rows: 6, cols: 5, height: 3, color: '#38d9b9', maxBoxFit: 24, maxSizeCounts: { 24: 2 }, deckLabel: 'MAIN DECK · 90 SCU (2× 24-SCU MAX)' },
    ],
  },
  {
    id: 'phoenix',
    name: 'RSI Constellation Phoenix',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 80,
    maxContainerFit: 32,
    gridConfig: 'Executive Armored Cargo Elevator Grid (2× 32-SCU Max)',
    bays: [
      { id: 'phx-main', name: 'Executive Cargo Lift', capacitySCU: 80, rows: 8, cols: 5, height: 2, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'CARGO LIFT · 80 SCU (2× 32-SCU MAX)' },
    ],
  },
  {
    id: 'retaliator',
    name: 'Aegis Retaliator',
    manufacturer: 'Aegis Dynamics',
    cargoSCU: 74,
    maxContainerFit: 24,
    gridConfig: 'Forward Cargo Module (36 SCU · 1× 24-SCU) + Aft Cargo Module (38 SCU · 1× 24-SCU)',
    bays: [
      { id: 'tali-fwd', name: 'Forward Cargo Module', capacitySCU: 36, rows: 6, cols: 3, height: 2, color: '#38d9b9', maxBoxFit: 24, maxSizeCounts: { 24: 1 }, deckLabel: 'FWD BAY · 36 SCU (1× 24-SCU MAX)' },
      { id: 'tali-aft', name: 'Aft Cargo Module', capacitySCU: 38, rows: 7, cols: 3, height: 2, color: '#2dd4bf', maxBoxFit: 24, maxSizeCounts: { 24: 1 }, deckLabel: 'AFT BAY · 38 SCU (1× 24-SCU MAX)' },
    ],
  },
  {
    id: 'corsair',
    name: 'Drake Corsair',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 72,
    maxContainerFit: 32,
    gridConfig: 'Aft Cargo Ramp Grid (2× 32-SCU Max)',
    bays: [
      { id: 'corsair-main', name: 'Aft Cargo Ramp Bay', capacitySCU: 72, rows: 9, cols: 4, height: 2, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'MAIN BAY · 72 SCU (2× 32-SCU MAX)' },
    ],
  },
  {
    id: 'galaxy-medical',
    name: 'RSI Galaxy [Medical]',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 68,
    maxContainerFit: 16,
    gridConfig: 'Flight Hangar Strips (64 SCU · 4× 16-SCU) + Medical Supply Room (4 SCU)',
    bays: [
      { id: 'galm-hangar', name: 'Aft Flight Hangar Strips', capacitySCU: 64, rows: 4, cols: 4, height: 4, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 4 }, deckLabel: 'HANGAR · 64 SCU (4× 16-SCU MAX)' },
      { id: 'galm-med', name: 'Medical Module Supply Grid', capacitySCU: 4, rows: 2, cols: 2, height: 1, color: '#f43f5e', maxBoxFit: 4, deckLabel: 'MED BAY · 4 SCU (MAX 4-SCU)' },
    ],
  },
  {
    id: 'freelancer',
    name: 'MISC Freelancer',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 66,
    maxContainerFit: 32,
    gridConfig: 'Main Rear Bay (54 SCU · 1× 32-SCU) + Side Airlock Racks (12 SCU)',
    bays: [
      { id: 'fl-main', name: 'Rear Cargo Hold', capacitySCU: 54, rows: 9, cols: 2, height: 3, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 1 }, deckLabel: 'REAR HOLD · 54 SCU (1× 32-SCU MAX)' },
      { id: 'fl-fwd', name: 'Forward Side Airlock Racks', capacitySCU: 12, rows: 6, cols: 2, height: 2, color: '#2dd4bf', maxBoxFit: 4, deckLabel: 'AIRLOCK RACKS · 12 SCU (MAX 4-SCU)' },
    ],
  },
  {
    id: 'c1-spirit',
    name: 'Crusader C1 Spirit',
    manufacturer: 'Crusader Industries',
    cargoSCU: 64,
    maxContainerFit: 32,
    gridConfig: 'Dual Side Cargo Grids (2× 32-SCU Slots)',
    bays: [
      { id: 'c1-port', name: 'Port Cargo Strip', capacitySCU: 32, rows: 8, cols: 2, height: 2, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 1 }, deckLabel: 'PORT · 32 SCU (1× 32-SCU)' },
      { id: 'c1-stbd', name: 'Starboard Cargo Strip', capacitySCU: 32, rows: 8, cols: 2, height: 2, color: '#2dd4bf', maxBoxFit: 32, maxSizeCounts: { 32: 1 }, deckLabel: 'STBD · 32 SCU (1× 32-SCU)' },
    ],
  },
  {
    id: 'galaxy-base',
    name: 'RSI Galaxy',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 64,
    maxContainerFit: 16,
    gridConfig: 'Base Hull Aft Flight Hangar Cargo Strips (2× 32 SCU · 4× 16-SCU Max)',
    bays: [
      { id: 'galb-hangar', name: 'Aft Flight Hangar Strips', capacitySCU: 64, rows: 4, cols: 4, height: 4, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 4 }, deckLabel: 'HANGAR · 64 SCU (4× 16-SCU MAX)' },
    ],
  },
  {
    id: 'golem-ox',
    name: 'Drake Golem Ox',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 64,
    maxContainerFit: 32,
    gridConfig: 'Dedicated Industrial Freight Bay (4×2×8 · 2× 32-SCU Max)',
    bays: [
      { id: 'gox-main', name: 'External Cargo Frame', capacitySCU: 64, rows: 8, cols: 4, height: 2, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'FREIGHT FRAME · 64 SCU (2× 32-SCU)' },
    ],
  },
  {
    id: 'hammerhead',
    name: 'Aegis Hammerhead',
    manufacturer: 'Aegis Dynamics',
    cargoSCU: 64,
    maxContainerFit: 32,
    gridConfig: 'Central Military Cargo Elevator Deck (2× 32-SCU Max)',
    bays: [
      { id: 'hh-main', name: 'Military Cargo Elevator', capacitySCU: 64, rows: 8, cols: 4, height: 2, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'CARGO LIFT · 64 SCU (2× 32-SCU)' },
    ],
  },
  {
    id: 'hull-a',
    name: 'MISC Hull A',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 64,
    maxContainerFit: 16,
    gridConfig: 'Dual Exterior Spindle Arms (4× 16-SCU Max)',
    bays: [
      { id: 'ha-port', name: 'Port Exterior Spindle', capacitySCU: 32, rows: 4, cols: 4, height: 2, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 2 }, deckLabel: 'PORT ARM · 32 SCU (2× 16-SCU)' },
      { id: 'ha-stbd', name: 'Starboard Exterior Spindle', capacitySCU: 32, rows: 4, cols: 4, height: 2, color: '#2dd4bf', maxBoxFit: 16, maxSizeCounts: { 16: 2 }, deckLabel: 'STBD ARM · 32 SCU (2× 16-SCU)' },
    ],
  },
  {
    id: 'tiburon',
    name: 'Aegis Tiburon',
    manufacturer: 'Aegis Dynamics',
    cargoSCU: 64,
    maxContainerFit: 32,
    gridConfig: 'Main Tactical Cargo Deck (4×2×8 · 2× 32-SCU Max)',
    bays: [
      { id: 'tib-main', name: 'Main Cargo Deck', capacitySCU: 64, rows: 8, cols: 4, height: 2, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 2 }, deckLabel: 'CARGO DECK · 64 SCU (2× 32-SCU)' },
    ],
  },
  {
    id: 'cutlass-black',
    name: 'Drake Cutlass Black',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 46,
    maxContainerFit: 16,
    gridConfig: 'Main Cargo Hold (40 SCU · Max 16-SCU) + Airlock Side Grid (6 SCU)',
    bays: [
      { id: 'cb-main', name: 'Main Rear Cargo Hold', capacitySCU: 40, rows: 5, cols: 4, height: 2, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 2 }, deckLabel: 'MAIN HOLD · 40 SCU (2× 16-SCU MAX)' },
      { id: 'cb-side', name: 'Side Airlock Grid', capacitySCU: 6, rows: 3, cols: 1, height: 2, color: '#2dd4bf', maxBoxFit: 2, deckLabel: 'SIDE RACK · 6 SCU (MAX 2-SCU)' },
    ],
  },
  {
    id: '600i-explorer',
    name: 'Origin 600i Explorer',
    manufacturer: 'Origin Jumpworks',
    cargoSCU: 44,
    maxContainerFit: 4,
    gridConfig: 'Segmented Expedition & Garage Wall Lockers (Max 4-SCU)',
    bays: [
      { id: '600i-aft', name: 'Upper & Aft Bay Racks', capacitySCU: 20, rows: 4, cols: 2, height: 3, color: '#38d9b9', maxBoxFit: 4, maxSizeCounts: { 4: 2 }, deckLabel: 'AFT RACKS · 20 SCU (MAX 4-SCU)' },
      { id: '600i-garage', name: 'Rover Garage Side Grids', capacitySCU: 24, rows: 4, cols: 3, height: 2, color: '#2dd4bf', maxBoxFit: 4, deckLabel: 'GARAGE RACKS · 24 SCU (MAX 4-SCU)' },
    ],
  },
  {
    id: '400i',
    name: 'Origin 400i',
    manufacturer: 'Origin Jumpworks',
    cargoSCU: 42,
    maxContainerFit: 24,
    gridConfig: 'Climate-Controlled Aft Cargo Lift (Max 24-SCU)',
    bays: [
      { id: '400i-main', name: 'Aft Cargo Lift Platform', capacitySCU: 42, rows: 7, cols: 3, height: 2, color: '#38d9b9', maxBoxFit: 24, maxSizeCounts: { 24: 1 }, deckLabel: 'CARGO LIFT · 42 SCU (1× 24-SCU MAX)' },
    ],
  },
  {
    id: 'freelancer-dur',
    name: 'MISC Freelancer DUR',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 36,
    maxContainerFit: 16,
    gridConfig: 'Explorer Rear Hold (24 SCU · 1× 16-SCU) + Side Airlock Racks (12 SCU)',
    bays: [
      { id: 'fldur-main', name: 'Rear Explorer Hold', capacitySCU: 24, rows: 4, cols: 2, height: 3, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 1 }, deckLabel: 'REAR HOLD · 24 SCU (1× 16-SCU)' },
      { id: 'fldur-fwd', name: 'Forward Side Airlock Racks', capacitySCU: 12, rows: 6, cols: 2, height: 2, color: '#2dd4bf', maxBoxFit: 4, deckLabel: 'AIRLOCK RACKS · 12 SCU (MAX 4-SCU)' },
    ],
  },
  {
    id: 'freelancer-mis',
    name: 'MISC Freelancer MIS',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 36,
    maxContainerFit: 16,
    gridConfig: 'Militia Rear Hold (24 SCU · 1× 16-SCU) + Side Airlock Racks (12 SCU)',
    bays: [
      { id: 'flmis-main', name: 'Militia Rear Hold', capacitySCU: 24, rows: 4, cols: 2, height: 3, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 1 }, deckLabel: 'REAR HOLD · 24 SCU (1× 16-SCU)' },
      { id: 'flmis-fwd', name: 'Forward Side Airlock Racks', capacitySCU: 12, rows: 6, cols: 2, height: 2, color: '#2dd4bf', maxBoxFit: 4, deckLabel: 'AIRLOCK RACKS · 12 SCU (MAX 4-SCU)' },
    ],
  },
  {
    id: 'apollo-medivac',
    name: 'RSI Apollo Medivac',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 32,
    maxContainerFit: 2,
    gridConfig: 'Dual 16 SCU Medical Supply Racks (Max 2-SCU Crates)',
    bays: [
      { id: 'apmed-port', name: 'Port Medical Cargo Rack', capacitySCU: 16, rows: 4, cols: 2, height: 2, color: '#f43f5e', maxBoxFit: 2, deckLabel: 'PORT RACK · 16 SCU (MAX 2-SCU)' },
      { id: 'apmed-stbd', name: 'Starboard Medical Cargo Rack', capacitySCU: 16, rows: 4, cols: 2, height: 2, color: '#fb7185', maxBoxFit: 2, deckLabel: 'STBD RACK · 16 SCU (MAX 2-SCU)' },
    ],
  },
  {
    id: 'apollo-triage',
    name: 'RSI Apollo Triage',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 32,
    maxContainerFit: 2,
    gridConfig: 'Dual 16 SCU Medical Supply Racks (Max 2-SCU Crates)',
    bays: [
      { id: 'aptri-port', name: 'Port Medical Cargo Rack', capacitySCU: 16, rows: 4, cols: 2, height: 2, color: '#f43f5e', maxBoxFit: 2, deckLabel: 'PORT RACK · 16 SCU (MAX 2-SCU)' },
      { id: 'aptri-stbd', name: 'Starboard Medical Cargo Rack', capacitySCU: 16, rows: 4, cols: 2, height: 2, color: '#fb7185', maxBoxFit: 2, deckLabel: 'STBD RACK · 16 SCU (MAX 2-SCU)' },
    ],
  },
  {
    id: 'hyun',
    name: 'Gatac Hyūn',
    manufacturer: 'Gatac Manufacture',
    cargoSCU: 32,
    maxContainerFit: 16,
    gridConfig: 'Compact Xi’an Freight Bay (4×2×4 · 2× 16-SCU Max)',
    bays: [
      { id: 'hyun-main', name: 'Main Freight Grid', capacitySCU: 32, rows: 4, cols: 4, height: 2, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 2 }, deckLabel: 'FREIGHT BAY · 32 SCU (2× 16-SCU)' },
    ],
  },
  {
    id: 'mole',
    name: 'ARGO MOLE',
    manufacturer: 'ARGO Astronautics',
    cargoSCU: 32,
    maxContainerFit: 16,
    gridConfig: 'Internal Physical Ore Crate Cargo Grid (2× 16-SCU Max)',
    bays: [
      { id: 'mole-main', name: 'Internal Cargo Grid', capacitySCU: 32, rows: 4, cols: 4, height: 2, color: '#f59e0b', maxBoxFit: 16, maxSizeCounts: { 16: 2 }, deckLabel: 'CARGO BAY · 32 SCU (2× 16-SCU)' },
    ],
  },
  {
    id: 'prowler-utility',
    name: 'Esperia Prowler Utility',
    manufacturer: 'Esperia',
    cargoSCU: 32,
    maxContainerFit: 16,
    gridConfig: 'Dual 16 SCU Stealth Troop & Freight Pods (2× 16-SCU Max)',
    bays: [
      { id: 'prwl-port', name: 'Port Utility Pod', capacitySCU: 16, rows: 4, cols: 2, height: 2, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 1 }, deckLabel: 'PORT POD · 16 SCU (1× 16-SCU)' },
      { id: 'prwl-stbd', name: 'Starboard Utility Pod', capacitySCU: 16, rows: 4, cols: 2, height: 2, color: '#2dd4bf', maxBoxFit: 16, maxSizeCounts: { 16: 1 }, deckLabel: 'STBD POD · 16 SCU (1× 16-SCU)' },
    ],
  },
  {
    id: 'shiv',
    name: "Grey's Shiv",
    manufacturer: "Grey's Market",
    cargoSCU: 32,
    maxContainerFit: 32,
    gridConfig: 'Full-Length Spine Cargo Track (2×2×8 · 1× 32-SCU Max)',
    bays: [
      { id: 'shiv-main', name: 'Spine Cargo Bay', capacitySCU: 32, rows: 8, cols: 2, height: 2, color: '#38d9b9', maxBoxFit: 32, maxSizeCounts: { 32: 1 }, deckLabel: 'SPINE BAY · 32 SCU (1× 32-SCU)' },
    ],
  },
  {
    id: 'zeus-es',
    name: 'RSI Zeus Mk II ES',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 32,
    maxContainerFit: 16,
    gridConfig: 'Exploration Utility Cargo Hold (2× 16-SCU Max)',
    bays: [
      { id: 'zeuses-main', name: 'Aft Exploration Cargo Bay', capacitySCU: 32, rows: 4, cols: 4, height: 2, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 2 }, deckLabel: 'CARGO BAY · 32 SCU (2× 16-SCU)' },
    ],
  },
  {
    id: 'nomad',
    name: 'Consolidated Outland Nomad',
    manufacturer: 'Consolidated Outland',
    cargoSCU: 24,
    maxContainerFit: 16,
    gridConfig: 'External Open-Air Grav-Lev Truck Bed (1× 16-SCU Max)',
    bays: [
      { id: 'nomad-bed', name: 'Open Grav-Lev Truck Bed', capacitySCU: 24, rows: 4, cols: 3, height: 2, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 1 }, deckLabel: 'TRUCK BED · 24 SCU (1× 16-SCU MAX)' },
    ],
  },
  {
    id: '600i-touring',
    name: 'Origin 600i Touring',
    manufacturer: 'Origin Jumpworks',
    cargoSCU: 20,
    maxContainerFit: 4,
    gridConfig: 'Dual 8 SCU Aft Corridor Strips + Dual 2 SCU Lockers (Max 4-SCU)',
    bays: [
      { id: '600it-port', name: 'Port Aft Touring Grid', capacitySCU: 10, rows: 5, cols: 1, height: 2, color: '#38d9b9', maxBoxFit: 4, maxSizeCounts: { 4: 1 }, deckLabel: 'PORT GRID · 10 SCU (MAX 4-SCU)' },
      { id: '600it-stbd', name: 'Starboard Aft Touring Grid', capacitySCU: 10, rows: 5, cols: 1, height: 2, color: '#2dd4bf', maxBoxFit: 4, maxSizeCounts: { 4: 1 }, deckLabel: 'STBD GRID · 10 SCU (MAX 4-SCU)' },
    ],
  },
  {
    id: 'fortune',
    name: 'MISC Fortune',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 16,
    maxContainerFit: 1,
    gridConfig: 'Port/Stbd Exterior Salvage Racks (2× 6 SCU) + Aft Internal (4 SCU · 1-SCU Only)',
    bays: [
      { id: 'fort-port', name: 'Port Exterior Rack', capacitySCU: 6, rows: 3, cols: 1, height: 2, color: '#f59e0b', maxBoxFit: 1, deckLabel: 'PORT RACK · 6 SCU (1-SCU ONLY)' },
      { id: 'fort-stbd', name: 'Starboard Exterior Rack', capacitySCU: 6, rows: 3, cols: 1, height: 2, color: '#f59e0b', maxBoxFit: 1, deckLabel: 'STBD RACK · 6 SCU (1-SCU ONLY)' },
      { id: 'fort-aft', name: 'Aft Internal Hopper', capacitySCU: 4, rows: 2, cols: 2, height: 1, color: '#38d9b9', maxBoxFit: 1, deckLabel: 'AFT HOLD · 4 SCU (1-SCU ONLY)' },
    ],
  },
  {
    id: 'mpuv-t',
    name: 'ARGO MPUV-T',
    manufacturer: 'ARGO Astronautics',
    cargoSCU: 16,
    maxContainerFit: 16,
    gridConfig: 'Tractor Utility Underslung Freight Grid (2×2×4 · 1× 16-SCU Max)',
    bays: [
      { id: 'mpuvt-main', name: 'Underslung Cargo Grid', capacitySCU: 16, rows: 4, cols: 2, height: 2, color: '#f59e0b', maxBoxFit: 16, maxSizeCounts: { 16: 1 }, deckLabel: 'TRACTOR GRID · 16 SCU (1× 16-SCU)' },
    ],
  },
  {
    id: 'zeus-mr',
    name: 'RSI Zeus Mk II MR',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 16,
    maxContainerFit: 16,
    isConcept: true,
    gridConfig: 'Security / Interdiction Utility Hold (1× 16-SCU Max)',
    bays: [
      { id: 'zeusmr-main', name: 'Aft Interdiction Cargo Hold', capacitySCU: 16, rows: 4, cols: 2, height: 2, color: '#38d9b9', maxBoxFit: 16, maxSizeCounts: { 16: 1 }, deckLabel: 'UTILITY BAY · 16 SCU (1× 16-SCU)' },
    ],
  },
  {
    id: 'vulture',
    name: 'Drake Vulture',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 13,
    maxContainerFit: 1,
    gridConfig: 'Aft Salvage Hopper Grid (12 SCU) + Overflow Slot (1 SCU · 1-SCU Only)',
    bays: [
      { id: 'vult-main', name: 'Aft Salvage Cargo Grid', capacitySCU: 12, rows: 3, cols: 2, height: 2, color: '#f59e0b', maxBoxFit: 1, deckLabel: 'SALVAGE HOLD · 12 SCU (1-SCU ONLY)' },
      { id: 'vult-slot', name: 'Ejector Overflow Slot', capacitySCU: 1, rows: 1, cols: 1, height: 1, color: '#fbbf24', maxBoxFit: 1, deckLabel: 'OVERFLOW · 1 SCU (1-SCU ONLY)' },
    ],
  },
  {
    id: '315p',
    name: 'Origin 315p',
    manufacturer: 'Origin Jumpworks',
    cargoSCU: 12,
    maxContainerFit: 4,
    gridConfig: 'Dual Belly Cargo Lifts (8 SCU + 4 SCU · Max 4-SCU)',
  },
  {
    id: 'clipper',
    name: 'Drake Clipper',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 12,
    maxContainerFit: 2,
    gridConfig: 'Compact Courier Cargo Hold (2×2×3 · Max 2-SCU)',
    bays: [
      { id: 'clipper-main', name: 'Courier Hold', capacitySCU: 12, rows: 3, cols: 2, height: 2, color: '#38d9b9', maxBoxFit: 2, deckLabel: 'CARGO HOLD · 12 SCU (MAX 2-SCU)' },
    ],
  },
  {
    id: 'cutlass-blue',
    name: 'Drake Cutlass Blue',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 12,
    maxContainerFit: 2,
    gridConfig: 'Dual Prisoner Pod Side Utility Racks (2× 6 SCU · Max 2-SCU)',
    bays: [
      { id: 'cblue-port', name: 'Port Utility Rack', capacitySCU: 6, rows: 3, cols: 1, height: 2, color: '#38bdf8', maxBoxFit: 2, deckLabel: 'PORT RACK · 6 SCU (MAX 2-SCU)' },
      { id: 'cblue-stbd', name: 'Starboard Utility Rack', capacitySCU: 6, rows: 3, cols: 1, height: 2, color: '#60a5fa', maxBoxFit: 2, deckLabel: 'STBD RACK · 6 SCU (MAX 2-SCU)' },
    ],
  },
  {
    id: 'cutlass-red',
    name: 'Drake Cutlass Red',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 12,
    maxContainerFit: 2,
    gridConfig: 'Dual Medical Side Utility Racks (2× 6 SCU · Max 2-SCU)',
    bays: [
      { id: 'cred-port', name: 'Port Utility Rack', capacitySCU: 6, rows: 3, cols: 1, height: 2, color: '#f43f5e', maxBoxFit: 2, deckLabel: 'PORT RACK · 6 SCU (MAX 2-SCU)' },
      { id: 'cred-stbd', name: 'Starboard Utility Rack', capacitySCU: 6, rows: 3, cols: 1, height: 2, color: '#fb7185', maxBoxFit: 2, deckLabel: 'STBD RACK · 6 SCU (MAX 2-SCU)' },
    ],
  },
  {
    id: 'srv',
    name: 'ARGO SRV',
    manufacturer: 'ARGO Astronautics',
    cargoSCU: 12,
    maxContainerFit: 4,
    gridConfig: 'Aft Recovery Deck Utility Strip (4×1×3 · Max 4-SCU)',
    bays: [
      { id: 'srv-main', name: 'Aft Recovery Cargo Deck', capacitySCU: 12, rows: 4, cols: 3, height: 1, color: '#f59e0b', maxBoxFit: 4, deckLabel: 'RECOVERY DECK · 12 SCU (MAX 4-SCU)' },
    ],
  },
  {
    id: '300i',
    name: 'Origin 300i',
    manufacturer: 'Origin Jumpworks',
    cargoSCU: 8,
    maxContainerFit: 4,
    gridConfig: 'Drop-down Belly Cargo Lift',
  },
  {
    id: 'aurora-mk2-cargo',
    name: 'RSI Aurora Mk II [Cargo]',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 8,
    maxContainerFit: 2,
    gridConfig: 'Expanded Underside Cargo Rack (3+3+1+1 SCU · Max 2-SCU)',
  },
  {
    id: 'titan',
    name: 'Aegis Avenger Titan',
    manufacturer: 'Aegis Dynamics',
    cargoSCU: 8,
    maxContainerFit: 4,
    gridConfig: 'Rear Cargo Hold with Tail Ramp',
  },
  {
    id: 'intrepid',
    name: 'Crusader Intrepid',
    manufacturer: 'Crusader Industries',
    cargoSCU: 8,
    maxContainerFit: 2,
    gridConfig: 'Dual 4 SCU Belly Drop Cargo Pods (Max 2-SCU)',
    bays: [
      { id: 'intrepid-port', name: 'Port Belly Cargo Pod', capacitySCU: 4, rows: 4, cols: 1, height: 1, color: '#38d9b9', maxBoxFit: 2, deckLabel: 'PORT POD · 4 SCU (MAX 2-SCU)' },
      { id: 'intrepid-stbd', name: 'Starboard Belly Cargo Pod', capacitySCU: 4, rows: 4, cols: 1, height: 1, color: '#2dd4bf', maxBoxFit: 2, deckLabel: 'STBD POD · 4 SCU (MAX 2-SCU)' },
    ],
  },
  {
    id: '135c',
    name: 'Origin 135c',
    manufacturer: 'Origin Jumpworks',
    cargoSCU: 6,
    maxContainerFit: 2,
    gridConfig: 'Aft Cargo Hold (4 SCU) + Secondary Lift (2 SCU)',
  },
  {
    id: 'aurora-cl',
    name: 'RSI Aurora CL',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 6,
    maxContainerFit: 2,
    gridConfig: 'Extended External Cargo Store Box',
  },
  {
    id: 'reliant-kore',
    name: 'MISC Reliant Kore',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 6,
    maxContainerFit: 2,
    gridConfig: 'Dual 3 SCU Hauler Wing Floor Strips (Max 2-SCU)',
  },
  {
    id: 'salvation',
    name: 'RSI Salvation',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 6,
    maxContainerFit: 1,
    gridConfig: 'Starter Salvage Micro-Hold (2×1×3 · 1-SCU Only)',
    bays: [
      { id: 'salv-main', name: 'Aft Salvage Rack', capacitySCU: 6, rows: 3, cols: 2, height: 1, color: '#38d9b9', maxBoxFit: 1, deckLabel: 'SALVAGE RACK · 6 SCU (1-SCU ONLY)' },
    ],
  },
  {
    id: 'syulen',
    name: 'Gatac Syulen',
    manufacturer: 'Gatac Manufacture',
    cargoSCU: 6,
    maxContainerFit: 1,
    gridConfig: '3× External Vertical Grav-Lev Cradles (1-SCU Crates Only)',
  },
  {
    id: '325a',
    name: 'Origin 325a',
    manufacturer: 'Origin Jumpworks',
    cargoSCU: 4,
    maxContainerFit: 4,
    gridConfig: 'Custom 2×2 Belly Cargo Lift (Max 4-SCU)',
  },
  {
    id: '350r',
    name: 'Origin 350r',
    manufacturer: 'Origin Jumpworks',
    cargoSCU: 4,
    maxContainerFit: 4,
    gridConfig: 'Racer Belly Utility Lift (2×1×2 · Max 4-SCU)',
  },
  {
    id: 'c8-pisces',
    name: 'Anvil C8 Pisces',
    manufacturer: 'Anvil Aerospace',
    cargoSCU: 4,
    maxContainerFit: 2,
    gridConfig: 'Dual 2 SCU Interior Aft Deck Strips',
  },
  {
    id: 'pisces',
    name: 'Anvil C8X Pisces',
    manufacturer: 'Anvil Aerospace',
    cargoSCU: 4,
    maxContainerFit: 2,
    gridConfig: 'Dual 2 SCU Interior Aft Deck Strips',
  },
  {
    id: 'csv-sm',
    name: 'ARGO CSV-SM',
    manufacturer: 'ARGO Astronautics',
    cargoSCU: 4,
    maxContainerFit: 4,
    gridConfig: 'Ground Cargo Utility Flatbed (2×1×2 · Max 4-SCU)',
  },
  {
    id: 'cutter',
    name: 'Drake Cutter',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 4,
    maxContainerFit: 2,
    gridConfig: 'Rear Ramp Loading Cargo Bay',
  },
  {
    id: 'mustang-alpha',
    name: 'Consolidated Outland Mustang Alpha',
    manufacturer: 'Consolidated Outland',
    cargoSCU: 4,
    maxContainerFit: 2,
    gridConfig: 'Aft Underside Cargo Box Elevator',
  },
  {
    id: 'paladin',
    name: 'Anvil Paladin',
    manufacturer: 'Anvil Aerospace',
    cargoSCU: 4,
    maxContainerFit: 4,
    gridConfig: 'Gunship Rear Supply Strip (1×1×4 · Max 4-SCU)',
  },
  {
    id: 'aurora-es',
    name: 'RSI Aurora ES',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 3,
    maxContainerFit: 2,
    gridConfig: 'Ventral Cargo Lock Clamp (1×3×1)',
  },
  {
    id: 'aurora-ln',
    name: 'RSI Aurora LN',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 3,
    maxContainerFit: 2,
    gridConfig: 'Ventral Cargo Lock Clamp (1×3×1)',
  },
  {
    id: 'aurora-lx',
    name: 'RSI Aurora LX',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 3,
    maxContainerFit: 2,
    gridConfig: 'Ventral Cargo Lock Clamp (1×3×1)',
  },
  {
    id: 'aurora-mr',
    name: 'RSI Aurora MR',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 3,
    maxContainerFit: 2,
    gridConfig: 'Ventral Cargo Lock Clamp (1×3×1)',
  },
  {
    id: '100i',
    name: 'Origin 100i',
    manufacturer: 'Origin Jumpworks',
    cargoSCU: 2,
    maxContainerFit: 2,
    gridConfig: 'Aft Micro-Cargo Hold (1×2×1)',
  },
  {
    id: '125a',
    name: 'Origin 125a',
    manufacturer: 'Origin Jumpworks',
    cargoSCU: 2,
    maxContainerFit: 2,
    gridConfig: 'Aft Micro-Cargo Hold (1×2×1)',
  },
  {
    id: 'aurora-mk2',
    name: 'RSI Aurora Mk II',
    manufacturer: 'Roberts Space Industries',
    cargoSCU: 2,
    maxContainerFit: 1,
    gridConfig: 'Dual 1 SCU Wing Utility Mounts (Max 1-SCU)',
  },
  {
    id: 'cutter-rambler',
    name: 'Drake Cutter Rambler',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 2,
    maxContainerFit: 1,
    gridConfig: 'Compact Expedition Rear Cargo Strip (Max 1-SCU)',
  },
  {
    id: 'cutter-scout',
    name: 'Drake Cutter Scout',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 2,
    maxContainerFit: 1,
    gridConfig: 'Aft Scanner Station Cargo Storage',
  },
  {
    id: 'f7c-hornet',
    name: 'Anvil F7C Hornet (Mk I)',
    manufacturer: 'Anvil Aerospace',
    cargoSCU: 2,
    maxContainerFit: 2,
    gridConfig: 'Centerline Stor-All Cargo Box (2×1×1)',
  },
  {
    id: 'f7c-hornet-mk2',
    name: 'Anvil F7C Hornet (Mk II)',
    manufacturer: 'Anvil Aerospace',
    cargoSCU: 2,
    maxContainerFit: 2,
    gridConfig: 'Centerline Stor-All Cargo Box (2×1×1)',
  },
  {
    id: 'm80',
    name: 'Origin M80',
    manufacturer: 'Origin Jumpworks',
    cargoSCU: 2,
    maxContainerFit: 2,
    gridConfig: 'Compact Utility Cargo Bay (1×1×2)',
  },
  {
    id: 'mpuv-cargo',
    name: 'ARGO MPUV Cargo',
    manufacturer: 'ARGO Astronautics',
    cargoSCU: 2,
    maxContainerFit: 2,
    gridConfig: 'Dedicated Utility Flatbed Pod',
  },
  {
    id: 'redeemer',
    name: 'Aegis Redeemer',
    manufacturer: 'Aegis Dynamics',
    cargoSCU: 2,
    maxContainerFit: 1,
    gridConfig: 'Living Quarters Cargo Locker',
  },
  {
    id: 'cyclone',
    name: 'Tumbril Cyclone',
    manufacturer: 'Tumbril Land Systems',
    cargoSCU: 1,
    maxContainerFit: 1,
    gridConfig: 'Ground Buggy Rear 1-SCU Crate Bed (1×1×1)',
  },
  {
    id: 'mule',
    name: 'Drake Mule',
    manufacturer: 'Drake Interplanetary',
    cargoSCU: 1,
    maxContainerFit: 1,
    gridConfig: 'Forklift Ground Utility Rear Rack (1×1×1)',
  },
  {
    id: 'reliant-tana',
    name: 'MISC Reliant Tana',
    manufacturer: 'Musashi Industrial & Starflight Concern',
    cargoSCU: 1,
    maxContainerFit: 1,
    gridConfig: 'Cockpit Aft Storage Locker',
  },
];

/**
 * Returns authentic 3D cargo bays for any ship preset.
 * Ensures consistent grid layout, clearance height, maxBoxFit, and SCU capacity.
 */
export function getShipBays(ship: ShipPreset): CargoBayDefinition[] {
  if (ship.bays && ship.bays.length > 0) {
    return ship.bays;
  }

  const scu = ship.cargoSCU;
  const maxFit = ship.maxContainerFit || 32;

  // Small utility & fighters (<= 8 SCU)
  if (scu <= 8) {
    return [
      {
        id: `${ship.id}-bay`,
        name: `${ship.name} Cargo Hold`,
        capacitySCU: scu,
        rows: Math.max(2, Math.ceil(scu / 2)),
        cols: 2,
        height: 1,
        maxBoxFit: maxFit,
        color: '#38d9b9',
        deckLabel: `HOLD · ${scu} SCU (MAX ${maxFit}-SCU)`,
      },
    ];
  }

  if (scu <= 32) {
    const rows = Math.max(4, Math.ceil(scu / 8));
    return [
      {
        id: `${ship.id}-bay`,
        name: `${ship.name} Cargo Hold`,
        capacitySCU: scu,
        rows,
        cols: 4,
        height: 2,
        maxBoxFit: maxFit,
        color: '#38d9b9',
        deckLabel: `HOLD · ${scu} SCU (MAX ${maxFit}-SCU)`,
      },
    ];
  }

  // Medium haulers (33 - 100 SCU)
  if (scu <= 100) {
    return [
      {
        id: `${ship.id}-bay`,
        name: `${ship.name} Main Hold`,
        capacitySCU: scu,
        rows: Math.max(6, Math.ceil(scu / 12)),
        cols: 4,
        height: 3,
        maxBoxFit: maxFit,
        color: '#38d9b9',
        deckLabel: `MAIN DECK · ${scu} SCU (MAX ${maxFit}-SCU)`,
      },
    ];
  }

  // Heavy haulers (101 - 300 SCU)
  if (scu <= 300) {
    return [
      {
        id: `${ship.id}-bay`,
        name: `${ship.name} Cargo Hold`,
        capacitySCU: scu,
        rows: Math.max(10, Math.ceil(scu / 24)),
        cols: 6,
        height: 4,
        maxBoxFit: maxFit,
        color: '#38d9b9',
        deckLabel: `CARGO DECK · ${scu} SCU (MAX ${maxFit}-SCU)`,
      },
    ];
  }

  // Large transports (301 - 800 SCU)
  if (scu <= 800) {
    const half = Math.round(scu / 2);
    const aft = scu - half;
    return [
      {
        id: `${ship.id}-fwd`,
        name: `${ship.name} Forward Deck`,
        capacitySCU: half,
        rows: Math.max(12, Math.ceil(half / 24)),
        cols: 6,
        height: 4,
        maxBoxFit: maxFit,
        color: '#38d9b9',
        deckLabel: `FWD DECK · ${half} SCU (MAX ${maxFit}-SCU)`,
      },
      {
        id: `${ship.id}-aft`,
        name: `${ship.name} Aft Deck`,
        capacitySCU: aft,
        rows: Math.max(12, Math.ceil(aft / 24)),
        cols: 6,
        height: 4,
        maxBoxFit: maxFit,
        color: '#2dd4bf',
        deckLabel: `AFT DECK · ${aft} SCU (MAX ${maxFit}-SCU)`,
      },
    ];
  }

  // Capital transports (> 800 SCU)
  const quadrant = Math.round(scu / 4);
  const lastQuad = scu - quadrant * 3;
  return [
    {
      id: `${ship.id}-bay1`,
      name: `${ship.name} Bay 1`,
      capacitySCU: quadrant,
      rows: Math.max(15, Math.ceil(quadrant / 36)),
      cols: 6,
      height: 6,
      maxBoxFit: maxFit,
      color: '#38d9b9',
      deckLabel: `BAY 01 · ${quadrant} SCU`,
    },
    {
      id: `${ship.id}-bay2`,
      name: `${ship.name} Bay 2`,
      capacitySCU: quadrant,
      rows: Math.max(15, Math.ceil(quadrant / 36)),
      cols: 6,
      height: 6,
      maxBoxFit: maxFit,
      color: '#38d9b9',
      deckLabel: `BAY 02 · ${quadrant} SCU`,
    },
    {
      id: `${ship.id}-bay3`,
      name: `${ship.name} Bay 3`,
      capacitySCU: quadrant,
      rows: Math.max(15, Math.ceil(quadrant / 36)),
      cols: 6,
      height: 6,
      maxBoxFit: maxFit,
      color: '#2dd4bf',
      deckLabel: `BAY 03 · ${quadrant} SCU`,
    },
    {
      id: `${ship.id}-bay4`,
      name: `${ship.name} Bay 4`,
      capacitySCU: lastQuad,
      rows: Math.max(15, Math.ceil(lastQuad / 36)),
      cols: 6,
      height: 6,
      maxBoxFit: maxFit,
      color: '#2dd4bf',
      deckLabel: `BAY 04 · ${lastQuad} SCU`,
    },
  ];
}

/**
 * Returns usable hauling SCU capacity (excluding secure vaults & manual-only buggy elevator grids by default).
 */
export function getShipHaulingCapacity(
  ship: ShipPreset,
  includeSecureVault: boolean = false,
  includeManualOnly: boolean = false
): number {
  const bays = getShipBays(ship);
  return bays
    .filter((b) => (includeSecureVault || !b.isSecureVault) && (includeManualOnly || !b.isManualOnly))
    .reduce((sum, b) => sum + b.capacitySCU, 0);
}

/**
 * Returns total shielded / secure vault SCU capacity reserved outside standard hauling.
 */
export function getShipVaultCapacity(ship: ShipPreset): number {
  const bays = getShipBays(ship);
  return bays
    .filter((b) => b.isSecureVault)
    .reduce((sum, b) => sum + b.capacitySCU, 0);
}

/**
 * Returns total SCU capacity of manual-only grids (excluded from automatic hauling, open for manual cargo placement).
 */
export function getShipManualOnlyCapacity(ship: ShipPreset): number {
  const bays = getShipBays(ship);
  return bays
    .filter((b) => b.isManualOnly)
    .reduce((sum, b) => sum + b.capacitySCU, 0);
}
