export type ChangelogCategory = 'feature' | 'improvement' | 'performance' | 'ui' | 'fix';

export interface ChangelogEntry {
  category: ChangelogCategory;
  title: string;
  description: string;
}

export interface ChangelogRelease {
  version: string;
  date: string;
  title: string;
  summary: string;
  isLatest?: boolean;
  entries: ChangelogEntry[];
}

export const CHANGELOG_RELEASES: ChangelogRelease[] = [
  {
    version: 'v1.9.36',
    date: 'Release 1.9.36',
    title: 'Bundled VerseGuide bodies.json & Exact Live-Dump Station/Gateway Coordinates',
    summary:
      'Pulled live VerseGuide desktop/bodies.json (2026-11-14) into src/data/bodies.json and applied exact game-file coordinates for all 27 Lagrange stations, Stanton/Pyro/Nyx jump gateways, and Nyx II/III. Fixed non-ideal orbital offsets (Checkmate +50°, ARC-L3 -160°) and 6 Stanton station names. Rollback checkpoint: v1.9.35.',
    isLatest: true,
    entries: [
      {
        category: 'feature',
        title: 'Bundled Live VerseGuide bodies.json',
        description:
          'Added src/data/bodies.json (11 KB, version 2026-11-14T06:50:55.679Z) directly from VerseGuide’s public Storage feed with PolyForm Noncommercial 1.0.0 attribution, wiring Stanton, Pyro, and Nyx I planet coordinates straight from the JSON.',
      },
      {
        category: 'fix',
        title: 'Exact Coordinates for Lagrange Stations, Gateways & Nyx II/III',
        description:
          'Applied exact meter vectors for all 18 Stanton Lagrange stations (catching ARC-L3 at -160° and ARC-L* z = +8,077 m), all 9 Pyro Lagrange stations (catching Checkmate at +50° — Checkmate ↔ Gaslight now 48.4 GM vs real 48.38 GM, Ruin ↔ Endgame 136.5 GM vs real 136.49 GM), Stanton’s Pyro/Terra/Magnus Gateways, Pyro’s Nyx Gateway, Nyx II/III (Nyx II corrected from 22.1 GM to 10.50 GM), and Nyx’s Pyro/Castra Gateways.',
      },
      {
        category: 'fix',
        title: 'Corrected 6 Stanton Lagrange Station Names',
        description:
          'Updated starmapData.ts and commoditiesData.ts to match live Star Citizen names: HUR-L3 Thundering Express, HUR-L5 High Course, ARC-L2 Lively Pathway, ARC-L3 Modern Express, MIC-L3 Endless Odyssey, and MIC-L5 Modern Icarus.',
      },
    ],
  },
  {
    version: 'v1.9.35',
    date: 'Release 1.9.35',
    title: 'Accurate Lagrange Station Coordinates & Unified 3D Distance Math',
    summary:
      'Promoted all 27 Stanton and Pyro Lagrange stations to top-level orbital MapNodes with computed 3D coordsM positions, fixed Checkmate Station to Monox (PYR2-L4), and unified NavMap distance calculations with exact 3D Euclidean math. Rollback checkpoint: v1.9.34.',
    entries: [
      {
        category: 'fix',
        title: 'Promoted 27 Lagrange Stations to Top-Level Orbital Nodes',
        description:
          'Moved 18 Stanton (HUR-L1..L5, CRU-L1/L4/L5, ARC-L1..L5, MIC-L1..L5) and 9 Pyro Lagrange stations (Checkmate at PYR2-L4, Starlight PYR3-L1, Patch City PYR3-L3, Gaslight PYR5-L2, Rod’s Fuel PYR5-L4, Rat’s Nest PYR5-L5, Endgame PYR6-L3, Dudley & Daughters PYR6-L4, Megumi Refueling PYR6-L5) out of parent planet subStations with computed prograde coordsM (Ruin ↔ Endgame now 136.6 GM instead of 0.2 GM).',
      },
      {
        category: 'fix',
        title: 'Unified 3D Euclidean Distance Calculation & Node Matching',
        description:
          'Updated NavMap getGmDistance to delegate to getDistanceGmBetweenNodes (preserving calibrated QT leg priority), removed Tier 4 heuristics that collapsed Lagrange stations onto parent planets, added shorthand Lagrange code matching, and protected Dudley Outpost from matching Dudley & Daughters.',
      },
      {
        category: 'ui',
        title: 'Cleaner Starmap Orbital Rings & Lagrange Labels',
        description:
          'Hidden duplicate orbit rings for promoted Lagrange stations and softened idle Lagrange node labels in the Starmap SVG, highlighting them cleanly on hover, selection, ship position, or active route waypoints.',
      },
    ],
  },
  {
    version: 'v1.9.34',
    date: 'Release 1.9.34',
    title: 'Reordered Sidebar Tabs',
    summary:
      'Updated sidebar navigation order to Hauling, Map, Ship, Guide, Trading, Changelogs so active workflow tabs are grouped together at the top. Rollback checkpoint: v1.9.33.',
    entries: [
      {
        category: 'ui',
        title: 'Grouped Active Navigation Tabs',
        description:
          'Moved Ship above Guide and placed the pending Trading tab below Guide in Sidebar.tsx: Hauling → Map → Ship → Guide → Trading → Changelogs.',
      },
    ],
  },
  {
    version: 'v1.9.33',
    date: 'Release 1.9.33',
    title: 'Runtime Performance Pass: Debounced Storage, Telemetry Cache & Zero Modal Blur',
    summary:
      'Reduced main-thread jank, GPU compositor overhead, background wakeups, and unnecessary React re-renders across hauling, telemetry, timer, and modal workflows. Rollback checkpoint: v1.9.32.',
    entries: [
      {
        category: 'performance',
        title: 'Debounced localStorage Writes with Pagehide Flush',
        description:
          'Debounced contracts persistence (App.tsx) and cargo bay placement writes (ShipView.tsx) by 250ms with pagehide flush handlers so rapid crate clicks and drag-and-drop placement stay smooth without losing data on tab close.',
      },
      {
        category: 'performance',
        title: 'Cached Telemetry Ship Index & Stable Sync Signatures',
        description:
          'Added an in-memory normalized Map cache with invalidation in telemetryMapper.ts to eliminate repeated localStorage parsing and sorting on live telemetry frames, and keyed useGameLogSync mission ID matching off a compact string signature instead of the full contracts array.',
      },
      {
        category: 'performance',
        title: 'Hidden-Tab Timer Pause, Matte Modal Backdrops & Memoization',
        description:
          'Paused the RouteMissionTimer 1s tick while document.hidden, replaced 7 full-viewport backdrop-blur-sm overlays with flat matte Argo slate backdrops, wrapped HaulingView, Sidebar, GuideView, and ChangelogsView in React.memo with memoized modal callbacks, memoized ContractCard derived math, and switched vite.config.ts to import.meta.dirname.',
      },
    ],
  },
  {
    version: 'v1.9.32',
    date: 'Release 1.9.32',
    title: 'Argo Industrial Slate Theme (Eye-Friendly Redesign)',
    summary:
      'Replaced the deep navy and glowing teal/purple palette with Option A: Argo Industrial Slate—layered matte slate surfaces, hairline steel borders, warm Argo Amber accents, Instrument Blue pickup/route markers, Caution Orange overflow warnings, and muted nominal green states. Rollback checkpoint: v1.9.31.',
    entries: [
      {
        category: 'ui',
        title: 'Semantic Argo Industrial Slate Design System',
        description:
          'Added calibrated CSS tokens and Tailwind v4 @theme scales in src/index.css modeled after Linear and IBM Carbon g100 layering (#12161B canvas, #191F26 surface, #212831 hover, #2C3540 borders, #E4E7EB off-white text, #94A0AC secondary text).',
      },
      {
        category: 'ui',
        title: 'Flat Matte Surfaces & Zero Neon Glow Across All Views and Modals',
        description:
          'Unified 229 legacy navy hex codes into 31 harmonized slate tokens, stripped glowing box-shadows and flashy gradient bars, switched the active sidebar item to a subtle left-rail amber indicator, and set ADD CONTRACT / primary modal CTAs to crisp Argo Amber.',
      },
      {
        category: 'improvement',
        title: 'Color-Blind-Friendly Semantic States',
        description:
          'Standardized Pickup/Route accents to Instrument Blue (#5B9BD5), Delivery/Primary CTA to Argo Amber (#D98A2B), Loaded/Completed to Muted Nominal Green (#3BA878), and Overflow/Warnings to Caution Orange (#E06D32).',
      },
    ],
  },
  {
    version: 'v1.9.31',
    date: 'Release 1.9.31',
    title: 'Updated Guide, Feature Showcase & App Description',
    summary:
      'Refreshed the Guide tab, metadata.json, and index.html descriptions with plain-English copy highlighting private local OCR, optional live sync, multi-contract routing, cargo fit alerts, and the drag-and-drop bay simulator.',
    entries: [
      {
        category: 'ui',
        title: 'User-Friendly Guide & Unique Features Section',
        description:
          'Added a What Makes It Unique grid, aligned all 6 quick-start steps with the latest UI labels (Sync menu, More menu, Grouped Hubs / Shortest / Indoor → Outdoor, collapsible Crate Checklist & 3D Starmap), and added a quick beginner FAQ.',
      },
      {
        category: 'improvement',
        title: 'Synced App Descriptions',
        description:
          'Updated metadata.json and index.html meta/OpenGraph descriptions to accurately reflect YX Hauling Assistant features.',
      },
    ],
  },
  {
    version: 'v1.9.30',
    date: 'Release 1.9.30',
    title: 'Move Collapsible Crate Breakdown Above Waypoints & Always Show Fit Alert',
    summary:
      'Moved the collapsible Crate Breakdown & Grid Fit card above Route Waypoints on the Nav Map tab and kept the Off-Grid Warning Banner visible even when the 7-tile crate grid is collapsed.',
    entries: [
      {
        category: 'ui',
        title: 'Always-Visible Cargo Fit Warning Above Route',
        description:
          'Placed Crate Breakdown & Grid Fit directly beneath the Nav Map header (still collapsed by default) and hoisted the Off-Grid Warning Banner outside the collapse toggle so overflow alerts are immediately visible before flying.',
      },
    ],
  },
  {
    version: 'v1.9.29',
    date: 'Release 1.9.29',
    title: 'Clearer Map & Ship Tabs: Waypoints First, Collapsible Starmap & Grid Limits',
    summary:
      'Made Nav Map and Ship immediately readable for new users: waypoints now appear first, both the Crate Breakdown & Grid Fit panel and the Interactive 3D Starmap are collapsible below (hidden by default), Ship removes duplicate capacity counters, and labels use plain English.',
    entries: [
      {
        category: 'ui',
        title: 'Waypoints First & Collapsible Interactive 3D Starmap',
        description:
          'Moved Route Waypoints to the top of the Map tab with inline Stanton/Pyro/Nyx switchers, and relocated the heavy Interactive 3D Starmap below behind a collapsed toggle bar showing system, route Gm, and stop count.',
      },
      {
        category: 'ui',
        title: 'Plain-English Controls & Single Start Location Button',
        description:
          'Merged duplicate Ship Location and /showlocation triggers into one Start Location button, renamed route modes to Grouped Hubs / Shortest / Indoor → Outdoor with dynamic descriptions, and updated the map legend to Pickup / Delivery / Next Stop.',
      },
      {
        category: 'improvement',
        title: 'Streamlined Ship Tab & Collapsible Grid Limits',
        description:
          'Removed the redundant capacity KPI box (keeping one clear Cargo Load bar), replaced +M/+V jargon with Manual-only and Secure Vault tooltips, collapsed the 7-tile crate breakdown by default, and added a friendly empty state plus drag-and-drop tip.',
      },
      {
        category: 'improvement',
        title: 'Rollback Checkpoint (Baseline: v1.9.28)',
        description:
          'To revert this pass back to v1.9.28 behavior, roll back: src/components/NavMap.tsx and src/components/ShipView.tsx.',
      },
    ],
  },
  {
    version: 'v1.9.28',
    date: 'Release 1.9.28',
    title: 'Simpler First-Run UI, Consolidated Toolbar & Collapsible Crates',
    summary:
      'Streamlined the hauling workspace for new users without removing any features: no automatic Game.log popup on first visit, consolidated 8 toolbar buttons into 4 (Add Contract, Plot on Map, Sync menu, More menu), and collapsed individual crate tiles by default.',
    entries: [
      {
        category: 'ui',
        title: 'No Blocking First-Run Sync Modal',
        description:
          'New users now land directly on the hauling manifest instead of seeing the Game.log sync dialog immediately; Game.log and Desktop Bridge remain one click away under the Sync menu.',
      },
      {
        category: 'ui',
        title: 'Consolidated Hauling Toolbar',
        description:
          'Grouped Game.log Sync and Desktop Telemetry Bridge under a unified Sync popover (preserving live status badges and session aUEC delta) and moved Ship Loadout, Export/Import Backup, and Clear All Active into a compact More menu.',
      },
      {
        category: 'improvement',
        title: 'Collapsible Crate Checklist on Contract Cards',
        description:
          'Collapsed the individual SCU crate tile grid by default behind a summary toggle showing loaded/total count, keeping Collect All / Reset Crates immediately accessible while reducing scroll height and DOM nodes.',
      },
      {
        category: 'improvement',
        title: 'Rollback Checkpoint (Baseline: v1.9.27)',
        description:
          'To revert this UI pass back to v1.9.27 behavior, roll back: src/App.tsx, src/components/HaulingView.tsx, and src/components/ContractCard.tsx.',
      },
    ],
  },
  {
    version: 'v1.9.27',
    date: 'Release 1.9.27',
    title: 'Performance Pass: OCR Memory Cleanup, Render Dedupe & Lazy Calculator',
    summary:
      'Lowered RAM, CPU, and initial load overhead by auto-terminating the idle Tesseract OCR worker, deduplicating unchanged 1–2 Hz telemetry bridge frames, pausing hidden-tab Game.log polling, lazy-loading CalculatorGridPlanner, and dropping backdrop-blur over the NavMap canvas. Rollback checkpoint baseline: v1.9.26.',
    entries: [
      {
        category: 'performance',
        title: 'Auto-Terminate Idle OCR Worker',
        description:
          'Added a 45s idle cleanup timer in tesseractOcr.ts and terminated the WASM worker when NewContractModal closes after running a scan, releasing ~80–150 MB of RAM without preloading the OCR chunk on modal open.',
      },
      {
        category: 'performance',
        title: 'Deduplicate Unchanged Telemetry Bridge Frames',
        description:
          'Moved lastMessageAt to a ref and returned previous state unchanged when gameLog frames or 1–2 Hz telemetry snapshots carry identical rendered fields, eliminating idle App/HaulingView re-renders.',
      },
      {
        category: 'performance',
        title: 'Lazy-Load Calculator Grid & Pause Hidden Log Polling',
        description:
          'Split CalculatorGridPlanner behind React.lazy/Suspense out of the main bundle, paused Game.log polling while document.hidden is true (with instant catch-up on tab focus), and removed backdrop-blur-md from the NavMap node inspector.',
      },
      {
        category: 'improvement',
        title: 'Rollback Checkpoint (Baseline: v1.9.26)',
        description:
          'To revert this performance pass quickly (no .git history in workspace), roll back these 6 files to v1.9.26 behavior: src/utils/tesseractOcr.ts, src/components/NewContractModal.tsx, src/hooks/useTelemetryBridge.ts, src/hooks/useGameLogSync.ts, src/components/HaulingView.tsx, and src/components/NavMap.tsx. Pre-change dist/assets/index-*.js baseline: 215K.',
      },
    ],
  },
  {
    version: 'v1.9.26',
    date: 'Release 1.9.26',
    title: 'Remove Quantum Travel HUD & Fix Stanton Gateway (Pyro) Coordinates',
    summary:
      'Removed the global Quantum Travel countdown HUD bar and updated Stanton Gateway (Pyro) from rough estimated coordinates (36.7 Gm) to exact system coordinates (53.06 Gm) so Ruin Station ↔ Stanton Gateway computes ~82.7 Gm instead of ~48.4 Gm.',
    entries: [
      {
        category: 'fix',
        title: 'Accurate Stanton Gateway (Pyro) Position',
        description:
          'Replaced the placeholder realGm: 36.7 / angle: 3.10 estimate on stanton_gateway_pyro with exact coordinates (realGm: 53.06, angle: 0.871) matching the in-game ~82.7 Gm jump to Ruin Station.',
      },
      {
        category: 'ui',
        title: 'Removed Quantum Travel Countdown HUD',
        description:
          'Removed the global QuantumTravelHud banner and interpolation helper to keep the interface clean.',
      },
    ],
  },
  {
    version: 'v1.9.25',
    date: 'Release 1.9.25',
    title: 'Live Quantum Travel Countdown & Decreasing Distance HUD',
    summary:
      'Added a global Quantum Travel HUD bar with smooth 10 Hz ETA countdown (MM:SS), auto-scaling decreasing distance (Gm → Mm → km), derived speed (% c), and a leg progress bar across all tabs.',
    entries: [
      {
        category: 'feature',
        title: 'Global Live Quantum Travel HUD',
        description:
          'Mounted a compact Quantum Travel bar above the active workspace during ALIGNING, TRAVELING, and COOLDOWN states with live ETA countdown, distance remaining, speed, and 0–100% progress bar.',
      },
      {
        category: 'improvement',
        title: 'Smooth Interpolation & Auto-Scaling Distance Units',
        description:
          'Interpolated distance and ETA between 1–2 Hz bridge frames, snapped on every fresh telemetry packet, and auto-scaled distance from Gm down through Mm, km, and m as you approach the destination.',
      },
    ],
  },
  {
    version: 'v1.9.24',
    date: 'Release 1.9.24',
    title: 'Saved-Contract Cross-Check, Unique ID Badges & Single-Destination Guard',
    summary:
      'Cross-checked Bridge trackedContract against already-saved contracts (by unique ID, deadline window, and creation time), stopped unrelated Bridge contracts from appending a second destination onto Game.log drafts, and added short #XXXX identifier badges to distinguish duplicate routes.',
    entries: [
      {
        category: 'fix',
        title: 'Skip Already-Saved Bridge Contracts',
        description:
          'Added findSavedContractForBridge matching exact telemetryContractId, deadline timestamp (±60s), and recent title/destination creation time (≤30m) so tracked contracts already in your manifest are not duplicated.',
      },
      {
        category: 'fix',
        title: 'Prevent Mismatched Bridge From Adding a 2nd Destination',
        description:
          'Added doesBridgeMatchGameLogDraft guard across the prompt banner, Add Contract modal, and OCR fusion, and removed blind destination appending when Game.log already has a named stop.',
      },
      {
        category: 'ui',
        title: 'Unique Short #XXXX Contract ID Badges',
        description:
          'Displayed a compact 4-character identifier badge beside saved contract titles and Bridge tracked titles so multiple hauls to the same station stay distinct without altering the Star Citizen title.',
      },
    ],
  },
  {
    version: 'v1.9.23',
    date: 'Release 1.9.23',
    title: 'Fix Stale Ruin Station Destination & Add Contract Mismatch Guard',
    summary:
      'Fixed stale Bridge contract titles sticking across contract switches, normalized curly/missing apostrophes for Rat\'s Nest, prevented false Game.log ToRuin hints from overriding real destinations, and added a clear mismatch warning with one-click screenshot switching.',
    entries: [
      {
        category: 'fix',
        title: 'Replace Tracked Contract When Title or ID Changes',
        description:
          'Updated Bridge sticky-merge logic so a changed contract title or ID replaces the previous tracked contract even when revision stays 0, preventing old Ruin Station titles from sticking.',
      },
      {
        category: 'fix',
        title: 'Prevent False Game.log ToRuin Destination Hints',
        description:
          'Stored contractKey ToRuin/FromRuin hints strictly as fallbacks and added Rat\'s Nest (RR_P5_L5) and Stanton Gateway mappings so explicit titles and objectives always win.',
      },
      {
        category: 'fix',
        title: 'Curly & Missing Apostrophe Location Matching',
        description:
          'Normalized smart quotes and added compact apostrophe-free lookup in findLocationEntry and Bridge parsers so "Rat’s Nest" and "Rats Nest" resolve reliably to "Rat\'s Nest".',
      },
      {
        category: 'ui',
        title: 'Tracked Title Preview & Bridge-vs-OCR Mismatch Guard',
        description:
          'Displayed the active tracked contract title inside the Bridge preview box and flagged destination conflicts with a one-click "Use Screenshot Contract" button.',
      },
    ],
  },
  {
    version: 'v1.9.22',
    date: 'Release 1.9.22',
    title: 'OCR Paste Preserves Bridge & Game.log Priority',
    summary:
      'Fixed a stale Ctrl+V paste closure in Add Contract so pasted screenshots always preserve live Bridge telemetry and Game.log names/fields and only fill missing information from OCR.',
    entries: [
      {
        category: 'fix',
        title: 'Live Ref For Ctrl+V Screenshot Paste',
        description:
          'Routed global paste events through a live ref so OCR always merges against current Bridge trackedContract, Game.log draft, and manual edits instead of mount-time null values.',
      },
      {
        category: 'improvement',
        title: 'Strict Bridge > Game.log > Existing > OCR Field Preservation',
        description:
          'Prevented OCR scans from overwriting existing non-empty contract titles, commodities, total SCU, or manual/Bridge payouts, and accurately tagged payout source (Bridge / OCR / Manual).',
      },
    ],
  },
  {
    version: 'v1.9.21',
    date: 'Release 1.9.21',
    title: 'Full Bridge Fusion, Editable Form Guard & Clean Placeholders',
    summary:
      'Extracted all available Bridge trackedContract fields (giver, system, title-inferred stops, objective progress, contract ID, deadline, and optional future payout), locked Add Contract edits against live telemetry ticks, replaced misleading numeric placeholders, and tightened OCR reward filtering.',
    entries: [
      {
        category: 'fix',
        title: 'Prevent Live Telemetry Ticks From Resetting Modal Edits',
        description:
          'Initialized Add Contract once per open session so 1–2 Hz Bridge/Game.log updates never wipe payout edits or added pickup/destination rows; added explicit Re-sync Live button.',
      },
      {
        category: 'improvement',
        title: 'Full Bridge Field Extraction & Title Cleanup',
        description:
          'Parsed destinations/origins from tracked contract titles when current_objective is unset, stripped noisy [Rep] suffixes, saved giverName, and displayed every fused Bridge field in source chips.',
      },
      {
        category: 'ui',
        title: 'Clear Empty Placeholders & Optional Payout',
        description:
          'Replaced placeholder="745250" and sample SCU placeholders with neutral text so empty inputs never look falsely pre-filled, and noted that SC 5.0 telemetry exposes wallet uec_balance rather than upfront reward.',
      },
      {
        category: 'fix',
        title: 'Tightened OCR Reward Parsing & Dual-Case Telemetry Support',
        description:
          'Accepted both camelCase and snake_case/nested proto payloads, rejected low-confidence ungrouped OCR reward guesses, and preserved manual payouts.',
      },
    ],
  },
  {
    version: 'v1.9.20',
    date: 'Release 1.9.20',
    title: 'Optional Game.log Live Sync & OCR Cross-Check',
    summary:
      'Added an optional browser-native Game.log integration that explains unlocked features upfront, prompts to pre-fill newly accepted hauling contracts, preserves verified Game.log fields during OCR cross-checks, and keeps all existing features working unchanged if declined.',
    entries: [
      {
        category: 'feature',
        title: 'Optional Game.log Live Sync & Opt-In Modal',
        description:
          'Read StarCitizen\\LIVE\\Game.log locally via Chrome/Edge File System Access API (with universal Snapshot file fallback) to track shard, star system, station inventory opens, freight elevator states, and newly accepted contracts.',
      },
      {
        category: 'feature',
        title: 'Contract Accepted Prompt & Add Contract Pre-Fill',
        description:
          'Automatically detects Contract Accepted and SCU objective notifications in real time and prompts to open Add Contract pre-filled with verified title, commodity, total SCU, and known station slots.',
      },
      {
        category: 'improvement',
        title: 'Non-Destructive Game.log + OCR Cross-Check Merge',
        description:
          'Scanning or Ctrl+V pasting a mobiGlas screenshot preserves authoritative Game.log fields and only fills missing fields such as aUEC payout, Max SCU Crate, and per-stop pickup splits.',
      },
    ],
  },
  {
    version: 'v1.9.19',
    date: 'Release 1.9.19',
    title: 'Tesseract OCR Accuracy Upgrade, Bundle Optimization & JSON Backup',
    summary:
      'Upgraded the local Tesseract OCR pipeline for ultrawide monitors and multi-stop SCU extraction, stripped ~23 MB of unused assets and dead dependencies, split entry chunks with Cloudflare cache headers, and added JSON backup export/import.',
    entries: [
      {
        category: 'improvement',
        title: 'Higher-Accuracy Multi-Pass OCR Pipeline',
        description:
          'Added ultrawide aspect center-cropping, disabled English dictionary bias on Star Citizen proper nouns, lifted the 4-line refinement cap with 4x numeric word-ROI SCU extraction, added a clean grayscale column fallback on dim HUDs, and fixed the 700-subtraction heuristic on legitimate 700+ SCU contracts.',
      },
      {
        category: 'performance',
        title: '23 MB Asset Cleanup, Dead Dependency Removal & Bundle Splitting',
        description:
          'Removed unused screenshots/videos, unused root traineddata, duplicate icons, and unused Three.js/Motion packages; converted demo OCR samples to WebP; isolated APP_VERSION from changelogsData; and added Vite vendor chunks plus Cloudflare _headers caching.',
      },
      {
        category: 'feature',
        title: 'JSON Backup Export & Import',
        description:
          'Added one-click JSON backup export and restore in Hauling View covering contracts, custom ships, and cargo placements.',
      },
    ],
  },
  {
    version: 'v1.9.18',
    date: 'Release 1.9.18',
    title: 'Cloudflare Workers Builds Ready Configuration',
    summary:
      'Added Wrangler static-asset hosting configuration and Node 22 runtime pinning so default Cloudflare Git deployments build with npm run build and publish dist seamlessly via npx wrangler deploy.',
    entries: [
      {
        category: 'feature',
        title: 'Cloudflare Workers Static Assets & SPA Routing',
        description:
          'Configured wrangler.jsonc to serve ./dist as a Single-Page Application with automatic fallback handling and pinned Node 22 via .node-version for Vite 8 compatibility.',
      },
    ],
  },
  {
    version: 'v1.9.17',
    date: 'Release 1.9.17',
    title: 'Pure Client-Side Static Build Cleanup (Zero API / Zero Server)',
    summary:
      'Removed unused Gemini API metadata flags, unused Express server wrapper, and unnecessary backend dependencies so the entire application builds as a 100% client-side static bundle ready for free hosting anywhere.',
    entries: [
      {
        category: 'improvement',
        title: 'Removed Unused API & Server Boilerplate',
        description:
          'Stripped unused @google/genai, express, dotenv, and tsx dependencies along with server.ts and the server-side Gemini capability flag, confirming local OCR and localStorage persistence require zero API keys.',
      },
      {
        category: 'ui',
        title: 'Universal Static Host Compatibility',
        description:
          'Configured relative asset resolution and pure Vite dev/preview scripts so dist/ builds deploy directly to Cloudflare Pages, GitHub Pages, Vercel, Netlify, or Firebase Hosting for free.',
      },
    ],
  },
  {
    version: 'v1.9.16',
    date: 'Release 1.9.16',
    title: 'Lightweight 3D Starmap Orbital Rotation & Perspective Tilt',
    summary:
      'Implemented lightweight pure-SVG 3D orbital yaw and pitch projection on the Nav Map starmap with depth-sorted planets, 3D projected orbits and holographic grid, right-drag panning, and a 3D/2D + Rotate/Pan toolbar toggle.',
    entries: [
      {
        category: 'feature',
        title: 'Zero-Overhead 3D Starmap Orbital Rotation',
        description:
          'Left-drag smoothly rotates and tilts the solar system orbital plane, flight trajectories, and holographic reference grid in 3D space with perspective depth sorting while keeping station labels crisp and horizontal.',
      },
      {
        category: 'ui',
        title: '3D/2D View Preset, Rotate/Pan Switcher & Right-Drag Pan',
        description:
          'Added quick 3D/2D and ROTATE/PAN controls to the bottom viewport bar alongside right-click/Shift-drag panning and updated control hints.',
      },
    ],
  },
  {
    version: 'v1.9.15',
    date: 'Release 1.9.15',
    title: 'Nav Map Wheel Zoom Scroll Lock Fix',
    summary:
      'Replaced the passive React wheel handler on the Nav Map starmap viewport with a native non-passive wheel listener so zooming in and out with the mouse wheel no longer scrolls the outer browser page.',
    entries: [
      {
        category: 'fix',
        title: 'Prevent Browser Scroll While Zooming Nav Map',
        description:
          'Bound a native non-passive wheel listener on the starmap canvas with overscroll containment, allowing smooth zoom control without scrolling the host page while keeping scrollable node inspector panels working normally.',
      },
    ],
  },
  {
    version: 'v1.9.14',
    date: 'Release 1.9.14',
    title: 'Nav Map TO BE COLLECTED vs ON SHIP Hold Filtering & SCU Tab Counters',
    summary:
      'Fixed the ON SHIP tab in the Nav Map Crate Breakdown & Grid Fit panel to filter strictly for cargo loaded in the ship hold (matching Ship View IN HOLD ONLY), replaced ALL ACCEPTED with TO BE COLLECTED, and updated both tabs to show live SCU totals.',
    entries: [
      {
        category: 'fix',
        title: 'ON SHIP Hold-Only Crate Filtering on Nav Map',
        description:
          'Switching to ON SHIP now filters strictly for collected crates currently stowed in the ship hold rather than repeating uncollected contract cargo, matching Ship View IN HOLD ONLY behavior.',
      },
      {
        category: 'ui',
        title: 'TO BE COLLECTED & ON SHIP Live SCU Counters',
        description:
          'Renamed the primary scope toggle to TO BE COLLECTED ({SCU} SCU) for pending pickup freight and updated ON SHIP ({SCU} SCU) to show total SCU currently in the ship hold instead of contract count.',
      },
    ],
  },
  {
    version: 'v1.9.13',
    date: 'Release 1.9.13',
    title: 'Remaining-Cargo Crate Breakdown & Grid-Fit Updates After Partial Delivery',
    summary:
      'Updated the Nav Map Crate Breakdown & Grid Fit section and Ship View Cargo Bay Simulator to subtract partially delivered cargo, dynamically recalculating container counts, off-grid counts, and grid fit warnings from remaining cargo to be collected.',
    entries: [
      {
        category: 'improvement',
        title: 'Dynamic Nav Map Crate Breakdown & Grid Fit After Partial Delivery',
        description:
          'ON SHIP and ALL ACCEPTED crate tiles, off-grid badges, and Grid Fit Warning banners now count strictly remaining undelivered cargo (hold + uncollected pickups), clearing overflow warnings as freight is partially delivered.',
      },
      {
        category: 'improvement',
        title: 'Ship View Capacity & Remaining Crate Sync',
        description:
          'Haulable capacity, Full Manifest mode, and the 3D bay simulator now exclude already-delivered cargo across single and multi-payload contracts so deck utilization reflects remaining cargo.',
      },
    ],
  },
  {
    version: 'v1.9.12',
    date: 'Release 1.9.12',
    title: 'Multi-Pickup Partial Delivery, Merged Manifest Readouts & Hauling Card Breakdown',
    summary:
      'Added Partial Deliver on the Nav Map for routes with multiple pickups and a single delivery hub, marking each contract as Partially or Fully Delivered inside Merged Manifest alongside remaining SCU to collect and full SCU/crate-size breakdowns on Hauling cards.',
    entries: [
      {
        category: 'feature',
        title: 'Nav Map Partial Deliver for Multi-Pickup Routes',
        description:
          'Added a Partial Deliver button on delivery waypoints serving multiple-pickup contracts, enabled only when at least one pickup is marked collected. Delivers collected cargo in hold and transitions matching contracts cleanly between Partial and Full delivery.',
      },
      {
        category: 'ui',
        title: 'Merged Manifest Partial/Full Labels & SCU Collection Readouts',
        description:
          'Inside Merged Manifest on delivery cards, each contract now displays Partially Delivered or Fully Delivered status, SCU delivered, crate size breakdowns for delivered and pending cargo, and how many more SCU remain to be collected.',
      },
      {
        category: 'ui',
        title: 'Hauling Tab Contract Delivery Breakdown',
        description:
          'Contract cards in the Hauling tab now display Partially Delivered / Fully Delivered header labels along with exact SCU delivered, crate sizes delivered, and any pending SCU and container sizes remaining.',
      },
    ],
  },
  {
    version: 'v1.9.11',
    date: 'Release 1.9.11',
    title: 'Calculator Off-Grid Controls, Re-Add Grid Sync & Unsupported Size Lockout',
    summary:
      'Added direct Add/Remove Off-Grid controls in the Hauling Calculator Grid Simulator, fixed stale off-grid pins when removing and re-adding SCU containers, disabled SCU sizes unsupported by the selected ship, and updated the container cap label to SCU Max Size.',
    entries: [
      {
        category: 'feature',
        title: 'Direct Add, Remove & Snap-to-Grid Off-Grid Controls',
        description:
          'Always-accessible Off-Grid Staging panel now supports adding supported SCU containers directly to off-grid, removing individual or all off-grid crates, and snapping manually unstaged crates back onto open bays.',
      },
      {
        category: 'fix',
        title: 'Re-Added Container Auto-Grid Placement & Unsupported Size Lockout',
        description:
          'Purges stale placement pins when decrementing SCU counts so re-adding containers automatically snaps them back onto compatible bays (and overflows to off-grid when full). SCU container sizes that cannot fit any grid on the selected ship are now disabled.',
      },
      {
        category: 'ui',
        title: 'SCU Max Size Spec Label',
        description:
          'Updated the vessel container limit display in the Calculator header from "SCU Max" to "SCU Max Size".',
      },
    ],
  },
  {
    version: 'v1.9.10',
    date: 'Release 1.9.10',
    title: 'Calculator Secured Bay & Ironclad Elevator Inclusion with Bug Warnings',
    summary:
      'Updated the Hauling Calculator Grid Simulator to include Secured Cargo Bays and Ironclad / Ironclad Assault Dual Cargo Elevators in Auto-Fill and capacity calculations while keeping persistent in-game disappearance warnings on elevator grids.',
    entries: [
      {
        category: 'improvement',
        title: 'Secured Cargo Bays & Dual Cargo Elevators Included in Calculator',
        description:
          'Drake Ironclad (2,216 SCU) and Ironclad Assault (1,456 SCU) along with Constellation Taurus and Mercury Star Runner shielded holds now auto-populate all bays in the Hauling Calculator, with optional toggles to exclude either grid.',
      },
      {
        category: 'ui',
        title: 'Persistent Buggy Elevator Grid Warnings Retained',
        description:
          'Dual Cargo Elevators remain flagged with BUGGY GRID · CARGO MAY DISAPPEAR badges and warning banners inside the Calculator so pilots know cargo placed on elevator grids can vanish in-game, while active hauling manifests in Ship View still exclude them automatically.',
      },
    ],
  },
  {
    version: 'v1.9.9',
    date: 'Release 1.9.9',
    title: 'Hauling Calculator Ship Cargo Loadout & Bay Grid Simulator',
    summary:
      'Added a standalone Ship Cargo Loadout & Bay Grid Simulator below the SCU Container Decomposition Calculator with automatic max-size grid population per sc-cargo.space, manual SCU container steppers, and drag-and-drop bay placement.',
    entries: [
      {
        category: 'feature',
        title: 'Ship Cargo Loadout & Max-Fit Auto-Population',
        description:
          'Selecting any vessel in the Hauling Calculator now automatically fills every usable cargo bay with the largest physical containers (32 → 24 → 16 → 8 → 4 → 2 → 1 SCU) that each grid accommodates according to sc-cargo.space, while keeping the SCU Container Decomposition Calculator separate.',
      },
      {
        category: 'feature',
        title: 'Interactive Container Builder & Bay Grid Simulator',
        description:
          'Added per-size SCU container counters (32 down to 1 SCU), Auto-Fill Max Fit and Clear All actions, Secure Vault lock controls, and full Cargo Bay Grid Simulator drag-and-drop / click-to-move telemetry.',
      },
      {
        category: 'performance',
        title: 'Incremental 3D Voxel Grid Packing',
        description:
          'Optimized multi-bay distribution to maintain incremental 3D occupancy grids per bay so capital hulls like Hull-E and Hull-D compute layouts instantaneously.',
      },
    ],
  },
  {
    version: 'v1.9.8',
    date: 'Release 1.9.8',
    title: 'Full sc-cargo.space 108-Vessel Sync & Concept Ship Badges',
    summary:
      'Synchronized the fleet catalog 1:1 with all 108 vehicles on sc-cargo.space, removed 9 non-source vessels, added 38 missing ships and vehicles with authentic bay layouts, and tagged all Concept vessels.',
    entries: [
      {
        category: 'feature',
        title: '108-Vessel Fleet Parity with sc-cargo.space',
        description:
          'Added 38 missing vessels (including Hull-E, Hull-D, Merchantman, Idris-P, Idris-M, Pioneer, Arrastra, Galaxy variants, MOTH, Perseus, Starlancer TAC, Retaliator, Vulture, Fortune, Apollo variants, and ground/utility vehicles) while removing the 9 entries absent from sc-cargo.space.',
      },
      {
        category: 'ui',
        title: 'Concept Ship Badges & Search Filtering',
        description:
          'Marked all 6 Concept vessels (Hull-E, Hull-D, Merchantman, Pioneer, Arrastra, Zeus Mk II MR) with amber CONCEPT badges across Ship View and Nav Map pickers, with direct "concept" search filtering while preserving Drake Ironclad & Ironclad Assault manual-only elevator rules.',
      },
    ],
  },
  {
    version: 'v1.9.7',
    date: 'Release 1.9.7',
    title: 'Precision aUEC Reward & OCR Accuracy Overhaul',
    summary:
      'Upgraded client-side Tesseract OCR with dual-canvas unbloated Pass-2 processing, horizontal currency-glyph gap trimming, baseline-aligned header sorting, and fixed aUEC payout parsing for 1,000,000+ rewards.',
    entries: [
      {
        category: 'fix',
        title: 'Eliminated Dropped Leading "1" & 6/8 Digit Misreads on Payouts',
        description:
          'Fixed reward parsing regexes that accidentally dropped leading "1" characters or skipped 1-digit millions groups, and tuned Pass-1 adaptive contrast gain (1.22 linear) so thin openings on 6, 8, and 9 stay sharp.',
      },
      {
        category: 'improvement',
        title: '4x Unbloated Header Reward ROI & Currency Icon Isolation',
        description:
          'Added a dedicated Pass-2 extractor targeting the Reward row at 3x–4x resolution from an unthresholded source buffer, stripping the leading aUEC (¤) icon via horizontal gap analysis and applying strict numeric whitelisting.',
      },
    ],
  },
  {
    version: 'v1.9.6',
    date: 'Release 1.9.6',
    title: 'Ironclad & Ironclad Assault Manual-Only Dual Cargo Elevators',
    summary:
      'Excluded the Dual Cargo Elevator grids (16 SCU) on both Drake Ironclad and Drake Ironclad Assault from automatic hauling totals and packing due to in-game disappearing-cargo bugs, while keeping them open for manual drag-and-drop placement.',
    entries: [
      {
        category: 'fix',
        title: 'Dual Cargo Elevator Exclusion from Auto-Hauling',
        description:
          'Drake Ironclad haulable deck capacity now reports 2,160 SCU (4 main decks) and Drake Ironclad Assault reports 1,440 SCU (dual combat decks). Neither ship auto-loads cargo onto the 16 SCU Dual Cargo Elevators or counts them in max crate limits.',
      },
      {
        category: 'improvement',
        title: 'Manual Drag-and-Drop & Click-to-Move Support Retained',
        description:
          'Added a MANUAL ONLY · BUGGY GRID designation on the Dual Cargo Elevators bay so pilots can still intentionally drag or move crates (≤8 SCU, up to 2× 8-SCU) onto the elevator grid without unlocking Secure Vaults.',
      },
    ],
  },
  {
    version: 'v1.9.5',
    date: 'Release 1.9.5',
    title: 'Nav Map Accepted Contracts SCU Breakdown & Grid-Fit Warning',
    summary:
      'Added a 7-size SCU container counter across all accepted contracts directly inside the Nav Map, paired with live sc-cargo.space 3D cargo grid fit validation and off-grid overflow alerts.',
    entries: [
      {
        category: 'feature',
        title: 'Total Accepted Contracts SCU Crate Breakdown in Nav Map',
        description:
          'Displays unified 32, 24, 16, 8, 4, 2, and 1 SCU crate counts, SCU volume, and ship-wide max capacities across all active accepted contracts (with a toggle to inspect On-Ship Only contracts).',
      },
      {
        category: 'feature',
        title: 'sc-cargo.space Off-Grid Size & Overflow Warning',
        description:
          'Simulates real 3D bay snapping on haulable ship grids (excluding Secure Vaults) and alerts whenever accepted crate sizes or combined footprints exceed grid limits—listing exact crate counts and SCU volumes that will go off-grid.',
      },
    ],
  },
  {
    version: 'v1.9.4',
    date: 'Release 1.9.4',
    title: 'sc-cargo.space Fleet Grid & Container Size Sync',
    summary:
      'Audited all 78 fleet presets against sc-cargo.space official 3D cargo grids, updating SCU capacities, max container fit dimensions, manufacturers, and exact per-bay 32/24/16-SCU ceilings.',
    entries: [
      {
        category: 'fix',
        title: 'Capacity & Max Box Fit Corrections Across 36 Vessels',
        description:
          'Synced Drake Ironclad (2,216 SCU = 2,176 haulable incl. dual elevators + 40 SCU max 2-SCU secured bay), Crusader A2 Hercules (216 SCU / 32-SCU fit), Aegis Reclaimer (420 SCU), Caterpillar & Starfarer (max 24-SCU), Freelancer line, 600i Explorer (44 SCU / 2-SCU), ARGO MOLE (32 SCU), Hammerhead (64 SCU), Valkyrie (90 SCU), Nomad (24 SCU), Crusader Intrepid (8 SCU), and starter variants.',
      },
      {
        category: 'improvement',
        title: 'Exact 3D Bay Grids & Per-Size Slot Ceilings',
        description:
          'Updated C2 Hercules (20× 32-SCU) and M2 Hercules (10× 32-SCU) grids, corrected RSI Hermes & Anvil Asgard manufacturers, added RSI Aurora Mk II [Cargo] (8 SCU), and added explicit multi-bay sc-cargo.space geometry for Railen, Polaris, Hull B, Liberator, 890 Jump, Centaurus, Starlancer MAX, Zeus CL, Corsair, and Phoenix.',
      },
    ],
  },
  {
    version: 'v1.9.3',
    date: 'Release 1.9.3',
    title: 'Station & Contract SCU Counts, FleetYards Grid Limits & Drag-and-Drop',
    summary:
      'Added full container size counts per station and contract on the Nav Map and Hauling Board, verified ship 3D cargo grids against FleetYards.net, excluded Secure Vaults from hauling capacity, and added drag-and-drop bay management.',
    entries: [
      {
        category: 'feature',
        title: 'Per-Station & Per-Contract SCU Container Counts',
        description:
          'Aggregates every SCU crate size (32, 24, 16, 8, 4, 2, 1 SCU) across stacked contracts per waypoint on the Nav Map, Starmap Inspector, Active Manifest Drawer, and individual Contract Cards.',
      },
      {
        category: 'feature',
        title: 'FleetYards.net Cargo Grid Physics & Secure Vault Exclusion',
        description:
          'Verified grid dimensions, max container fit, and 32-SCU slot ceilings (e.g. Drake Ironclad 2,160 SCU haulable / 54× 32-SCU max + 40 SCU excluded Secure Vault, M2 Hercules 522 SCU, Caterpillar max 16-SCU on-grid). Incompatible or excess crates route to an Off-Grid Staging tray.',
      },
      {
        category: 'feature',
        title: 'Drag-and-Drop Bay Placement & Fit Enforcement',
        description:
          'Crates in Ship Cargo Grid can be dragged (or clicked to move) between compatible bays with real-time 3D voxel pack validation, live drop blocking for incompatible sizes/vaults/grid limits, and persistent layout storage.',
      },
    ],
  },
  {
    version: 'v1.9.2',
    date: 'Release 1.9.2',
    title: 'Cargo Capability Terminology Alignment',
    summary:
      'Renamed Elevator Capability / Cargo Access headers across the Location Directory and Starmap Inspector to "Cargo Capability" for clearer operational terminology.',
    entries: [
      {
        category: 'ui',
        title: 'Cargo Capability Header Standardization',
        description:
          'Updated the Location Directory list column header and Starmap Node Inspector field label to consistently read "Cargo Capability".',
      },
    ],
  },
  {
    version: 'v1.9.1',
    date: 'Release 1.9.1',
    title: 'Dual vs Internal-Only Cargo Elevator Labeling',
    summary:
      'Clarified cargo elevator capability labels across the entire UI to distinguish hubs offering both External & Internal Cargo Elevators from Internal Cargo Elevator ONLY locations.',
    entries: [
      {
        category: 'ui',
        title: 'External & Internal vs Internal Cargo Elevator ONLY Labels',
        description:
          'Replaced "Hangar Only" with "Internal Cargo Elevator ONLY" and updated Loading Dock hubs to clearly indicate both "External & Internal Cargo Elevators" via unified label/tooltip helpers.',
      },
      {
        category: 'improvement',
        title: 'Scannable Directory & Badge Readability',
        description:
          'Added a two-line capability cell in the Location Directory list view ("External & Internal / Loading Dock + Hangar" vs "Internal Elevator ONLY / No Loading Dock") and crisp hover-explained pills across Contract Cards, Route Waypoints, Starmap Inspector, and Location Pickers.',
      },
    ],
  },
  {
    version: 'v1.9.0',
    date: 'Release 1.9',
    title: 'Station Cargo Elevator Audit & Accuracy Update',
    summary:
      'Verified every orbital station, Lagrange rest stop, pirate haven, and jump gateway across Stanton, Pyro, and Nyx for External Cargo Elevator vs Hangar Only capabilities.',
    entries: [
      {
        category: 'fix',
        title: 'Lagrange Rest Stops & Grim HEX Corrected to Hangar Only',
        description:
          'Removed false External Cargo Elevator flags from all 18 Stanton Lagrange R&R stations (HUR-L1–L5, CRU-L1/L4/L5, ARC-L1–L5, MIC-L1–L5) and Grim HEX, plus fixed computeStationOperationalInfo() so stations reflect their verified elevator capability.',
      },
      {
        category: 'fix',
        title: 'Jump Gateways & Cargo Deck Hubs Verified',
        description:
          'Updated active jump point gateways (Pyro, Stanton, Nyx, Terra, Magnus) to External Cargo Elevator alongside Stanton orbital LEOs, Pyro Cargo Deck hubs (Ruin Station, Checkmate Station, Orbituary, Gaslight, Megumi Refueling), and Levski (Grand Barter).',
      },
      {
        category: 'ui',
        title: 'External Cargo Elevator Terminology Standardized',
        description:
          'Replaced all "External Elevator" / "EXT ELEVATOR" badges, filters, and operational summaries across HaulingView, ContractCard, NewContractModal, and NavMap with explicit "External Cargo Elevator" vs "Hangar Only" indicators.',
      },
    ],
  },
  {
    version: 'v1.8.0',
    date: 'Release 1.8',
    title: 'Codebase Cleanup & Resource Optimization',
    summary:
      'Removed dead legacy modules, split heavy tabs and OCR/3D engines into lazy-loaded chunks, and eliminated idle GPU/CPU rendering overhead.',
    entries: [
      {
        category: 'performance',
        title: 'Lazy-Loaded Tabs, Modals & On-Demand OCR',
        description:
          'Split NavMap, ShipView, GuideView, ChangelogsView, and modals into React.lazy chunks, mounted modals only when open, and moved tesseract.js OCR loading to dynamic on-demand import.',
      },
      {
        category: 'performance',
        title: 'Idle-Stop WebGL & Shared Geometry Pooling',
        description:
          'Replaced continuous 60 FPS WebGL rendering in CargoHold3D with on-demand rendering that stops when camera damping settles, plus pooled crate geometries/materials and recursive GPU disposal.',
      },
      {
        category: 'improvement',
        title: 'Dead Code & Render Hotspots Removed',
        description:
          'Deleted unused legacy modules (TradingView, TruckView, tradeRoutesData), stripped unreachable routing branches, memoized ShipView telemetry/fleet filters, and wrapped NavMap in React.memo.',
      },
    ],
  },
  {
    version: 'v1.7.0',
    date: 'Release 1.7',
    title: 'Client-Side OCR Engine v2 Upgrade',
    summary:
      'Major 100% free in-browser OCR overhaul featuring adaptive contrast inversion, 2-column spatial parsing, Pass-2 numeric whitelist verification, and fuzzy VerseGuide matching.',
    entries: [
      {
        category: 'improvement',
        title: 'Adaptive Polarity Inversion & Upscaling',
        description:
          'Added O(W*H) integral-image adaptive contrast normalization, HUD channel weighting (cyan/amber), smart upscaling for small snips, and dark-on-white polarity inversion for Tesseract LSTM accuracy.',
      },
      {
        category: 'feature',
        title: '2-Column Spatial Parsing & Pass-2 Whitelist',
        description:
          'Separated left briefing panels from right objective lists via bounding boxes to prevent cross-column merging, and added targeted 2x Pass-2 line re-scans for low-confidence Payout and SCU digits.',
      },
      {
        category: 'improvement',
        title: 'Fuzzy Location/Commodity Matching & Multi-Commodity',
        description:
          'Added Levenshtein similarity matching across all Stanton, Pyro, and Nyx locations and commodities, dynamic star system detection, and per-stop commodity preservation.',
      },
      {
        category: 'ui',
        title: 'Drag-and-Drop, Confidence Badge & Raw Text View',
        description:
          'Added screenshot drag-and-drop onto the scanner, OCR confidence percentage badge, honest field-verification warnings, and a collapsible raw OCR output inspector.',
      },
    ],
  },
  {
    version: 'v1.6.0',
    date: 'Release 1.6',
    title: 'Versioned Changelogs Hub',
    summary:
      'Introduced a dedicated Changelogs navigation tab with semantic release history, category filtering, and global version telemetry.',
    entries: [
      {
        category: 'feature',
        title: 'Changelogs Navigation Tab & Timeline',
        description:
          'Added a full release history view tracking every feature rollout, workflow improvement, optimization, and UI refinement across the suite.',
      },
      {
        category: 'ui',
        title: 'Category Filtering & Version Badge',
        description:
          'Added category filter pills (Feature, Improvement, Performance, UI/UX, Fix) and surfaced the active semantic build version in the sidebar and release header.',
      },
    ],
  },
  {
    version: 'v1.5.0',
    date: 'Release 1.5',
    title: 'Guide Overhaul, Trading Status & Locations Streamlining',
    summary:
      'Refocused the Quick-Start workflow around Pyro Red Wind hauling contracts, marked Trading as pending, and removed redundant stop lists from Locations.',
    entries: [
      {
        category: 'ui',
        title: 'YX Hauling Assistant Quick-Start Guide',
        description:
          'Replaced the legacy manual with a clean About briefing, current Pyro Red Wind status notice, and a 6-step visual quick-start card grid.',
      },
      {
        category: 'improvement',
        title: 'Trading Module Marked Pending',
        description:
          'Disabled the Trading navigation tab with a PENDING badge and guarded route selection while commodity trading tools remain under development.',
      },
      {
        category: 'improvement',
        title: 'Locations Tab Streamlined to Pure Directory',
        description:
          'Removed the Active Cargo Stops view from the Locations tab so the directory remains focused on station facilities, hangars, and elevator specs.',
      },
    ],
  },
  {
    version: 'v1.4.0',
    date: 'Release 1.4',
    title: 'Engine Performance & Rendering Optimization',
    summary:
      'Eliminated unnecessary React re-renders, added O(1) location lookups, and lowered GPU/CPU overhead across the Nav Map and 3D Cargo Hold.',
    entries: [
      {
        category: 'performance',
        title: 'Isolated Mission Stopwatch State',
        description:
          'Extracted the 1-second stopwatch tick into an isolated RouteMissionTimer component so ticking no longer triggers full SVG Starmap re-renders.',
      },
      {
        category: 'performance',
        title: 'O(1) Location & Elevator Caching',
        description:
          'Added Map and WeakMap caches for station/elevator classification and fast exact/fuzzy location lookup instead of repeated linear array scans.',
      },
      {
        category: 'performance',
        title: 'Memoized Manifest, History & Batches',
        description:
          'Wrapped ContractCard in React.memo, precomputed static directory totals, and memoized filtered locations, KPI metrics, and history batch groups.',
      },
      {
        category: 'performance',
        title: 'Lightweight Starmap & 3D Viewport Throttling',
        description:
          'Replaced expensive SVG feGaussianBlur filters with crisp stroke layers, capped WebGL pixel ratio at 1.5x, reduced shadow map resolution, and paused 3D rendering when the browser tab is hidden.',
      },
    ],
  },
  {
    version: 'v1.3.0',
    date: 'Release 1.3',
    title: 'Nav Map Mission Stopwatch Controls',
    summary:
      'Upgraded the automated route timer with full manual playback controls and persistent run timing across refreshes.',
    entries: [
      {
        category: 'feature',
        title: 'Manual Start, Pause, Stop & Reset Controls',
        description:
          'Added explicit Start/Resume, Pause, Stop, and Reset buttons directly on the Nav Map HUD while retaining automatic start on first cargo pickup and automatic stop at 100% delivery.',
      },
      {
        category: 'improvement',
        title: 'Auto-Resume & LocalStorage Persistence',
        description:
          'Persisted elapsed timer telemetry locally and supported automatic resume if a completed stop is unchecked prior to contract finalization.',
      },
    ],
  },
  {
    version: 'v1.2.0',
    date: 'Release 1.2',
    title: 'History Batch Grouping & Run Telemetry',
    summary:
      'Added accurate contract completion durations and grouped simultaneously run contracts into unified batch cards inside History.',
    entries: [
      {
        category: 'feature',
        title: 'Simultaneous Run Batch Grouping',
        description:
          'Contracts started and completed together are automatically grouped into numbered Batch cards (BATCH #N) showing combined SCU, total aUEC payout, contract count, and batch completion time.',
      },
      {
        category: 'feature',
        title: 'Time-to-Complete & AVG BATCH TIME KPI',
        description:
          'Tracked startedAt, completedAt, and HH:MM:SS completion duration per contract and per batch, surfaced in a dedicated AVG BATCH TIME telemetry card.',
      },
    ],
  },
  {
    version: 'v1.1.0',
    date: 'Release 1.1',
    title: 'VerseGuide 4.0 Directory & Single-Stop Precision',
    summary:
      'Expanded planetary coverage across Stanton, Pyro, and Nyx with clean facility cards, and refined contract completion and stop undo behavior.',
    entries: [
      {
        category: 'feature',
        title: 'VerseGuide 4.0 Stanton, Pyro & Nyx Directory',
        description:
          'Added comprehensive system filtering (Stanton, Pyro, Nyx) with accurate distances, hangar types (Hangar Only, External Hangar, Space Station), cargo elevator sizing, and starmap coordinates.',
      },
      {
        category: 'ui',
        title: 'Decluttered Location Cards',
        description:
          'Redesigned each station entry for high readability, removed redundant Plot on Nav Map buttons, and organized hangar/service badges cleanly.',
      },
      {
        category: 'fix',
        title: 'Single-Stop Undo & Explicit Contract Completion',
        description:
          'Isolated undo toggles to the targeted stop instead of resetting sibling stops, and added READY TO COMPLETE status plus the COMPLETE CONTRACT button directly on ContractCard.',
      },
    ],
  },
  {
    version: 'v1.0.0',
    date: 'Release 1.0',
    title: 'Initial Launch — Core Hauling & Route Suite',
    summary:
      'Foundational release of YX Hauling Assistant featuring multi-contract stacking, SCU container decomposition, route optimization, and 3D cargo bay planning.',
    entries: [
      {
        category: 'feature',
        title: 'Hauling Manifest & OCR Contract Scanner',
        description:
          'Built the active contract board with manual entry, screenshot OCR parsing, max crate SCU breakdown, and per-box collection tracking.',
      },
      {
        category: 'feature',
        title: 'Density-First Starmap & Nav Optimizer',
        description:
          'Implemented combined multi-contract route sorting by Quantum distance and pickup/delivery density across orbital hubs and outposts.',
      },
      {
        category: 'feature',
        title: '3D/2D Ship Cargo Bay Simulator',
        description:
          'Added interactive ship presets (C2 Hercules, Hull C, Caterpillar, Taurus, RAFT, etc.) with real-time SCU grid packing and capacity telemetry.',
      },
    ],
  },
];

export { APP_VERSION } from './appVersion';
