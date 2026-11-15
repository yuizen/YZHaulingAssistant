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
    version: 'v1.6.0',
    date: 'Release 1.6',
    title: 'Versioned Changelogs Hub',
    summary:
      'Introduced a dedicated Changelogs navigation tab with semantic release history, category filtering, and global version telemetry.',
    isLatest: true,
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

export const APP_VERSION = CHANGELOG_RELEASES[0]?.version ?? 'v1.0.0';
