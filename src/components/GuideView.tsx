import React from 'react';
import {
  BookOpen,
  Layers,
  Plus,
  Compass,
  Route,
  Navigation,
  CheckCircle2,
  Flame,
  Info,
  ScanText,
  Radio,
  AlertTriangle,
  Boxes,
  ShieldCheck,
  Sparkles,
  HelpCircle,
} from 'lucide-react';

const UNIQUE_FEATURES = [
  {
    title: 'Private Screenshot Scanner',
    summary:
      'Drop or paste a mobiGlas contract screenshot and let the built-in OCR fill in payout, stops, commodities, and SCU crates automatically.',
    note: '100% local in your browser — no images are ever uploaded.',
    icon: ScanText,
    accent: 'text-teal-300 border-teal-500/30 bg-teal-500/10',
  },
  {
    title: 'Optional Live Sync',
    summary:
      'Use it completely manually, or open the Sync menu to connect Game.log or the Desktop Telemetry Bridge for auto-detected contracts, ship, and location.',
    note: 'Saved contracts are cross-checked automatically so duplicates stay out.',
    icon: Radio,
    accent: 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10',
  },
  {
    title: 'Smart Multi-Contract Routing',
    summary:
      'Stack several contracts and overlapping stops merge into one clean route. Pick Grouped Hubs, Shortest, or Indoor → Outdoor with one click.',
    note: 'Supports Stanton, Pyro, and Nyx with inline system switching.',
    icon: Route,
    accent: 'text-purple-300 border-purple-500/30 bg-purple-500/10',
  },
  {
    title: 'Early Cargo Overflow Alerts',
    summary:
      'Checks every crate size (32 down to 1 SCU) against your actual ship grid and shows a warning right above your route if something will not fit.',
    note: 'Avoid finding out you are over capacity at the freight elevator.',
    icon: AlertTriangle,
    accent: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
  },
  {
    title: 'Drag-and-Drop Cargo Bay View',
    summary:
      'Preview how crates pack into each ship bay on the Ship tab, move crates manually, and see Manual-only and Secure Vault bays clearly labeled.',
    note: 'Includes a built-in ship fleet selector plus custom ship support.',
    icon: Boxes,
    accent: 'text-sky-300 border-sky-500/30 bg-sky-500/10',
  },
  {
    title: 'Clean, Fast & Yours Locally',
    summary:
      'Heavy panels like the Crate Checklist, Grid Fit breakdown, and Interactive 3D Starmap stay collapsed until you want them, keeping everything easy to scan.',
    note: 'No accounts required — export or import a JSON backup anytime under More (⋯).',
    icon: ShieldCheck,
    accent: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
  },
] as const;

const QUICK_START_STEPS = [
  {
    step: '01',
    title: 'Stack Your Contracts',
    summary:
      'Accept the hauling contracts you want to run in-game before departing.',
    detail:
      'Picking contracts that share the same orbital hubs earns more aUEC per jump.',
    icon: Layers,
    accent: 'text-teal-300 border-teal-500/30 bg-teal-500/10',
  },
  {
    step: '02',
    title: 'Add Them in Hauling',
    summary:
      'Click ADD CONTRACT to scan a screenshot, pick a detected Game.log draft, or type it in.',
    detail:
      'Each card shows your route and payout clearly. Individual crate tiles stay tucked under Crate Checklist until you open them.',
    icon: Plus,
    accent: 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10',
  },
  {
    step: '03',
    title: 'Plot Your Route',
    summary:
      'Click PLOT ON MAP, then set your Start station (or paste /showlocation coordinates).',
    detail:
      'Your active contracts are loaded onto your ship and sorted automatically.',
    icon: Compass,
    accent: 'text-purple-300 border-purple-500/30 bg-purple-500/10',
  },
  {
    step: '04',
    title: 'Check Fit & Order',
    summary:
      'On the Map tab, check any cargo fit alert at the top and choose Grouped Hubs, Shortest, or Indoor → Outdoor.',
    detail:
      'Want the visual orbit view? Click Show Map on the Interactive 3D Starmap bar below your waypoints.',
    icon: Route,
    accent: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
  },
  {
    step: '05',
    title: 'Fly the Numbered Stops',
    summary:
      'Follow the ordered Route Waypoints list instead of fighting cluttered in-game quantum markers.',
    detail:
      'Same-station pickups and drop-offs are combined automatically so you make fewer trips.',
    icon: Navigation,
    accent: 'text-sky-300 border-sky-500/30 bg-sky-500/10',
  },
  {
    step: '06',
    title: 'Complete & Save to History',
    summary:
      'Check off each stop as you load and deliver, then click Complete Contract to clear your ship.',
    detail:
      'Your mission timer starts on the first pickup and saves completed runs into the History tab.',
    icon: CheckCircle2,
    accent: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
  },
] as const;

const HELPFUL_TIPS = [
  {
    q: 'Do I need to connect Game.log or the Desktop Bridge?',
    a: 'No — both are completely optional. The app works out of the box with manual entry or screenshot OCR, and you can turn on live sync anytime from the Sync menu on the Hauling tab.',
  },
  {
    q: 'Where are the individual crate checkboxes and 3D map?',
    a: 'To keep screens calm and fast, they start collapsed: open Crate Checklist inside any contract card on Hauling, Crate Breakdown & Grid Fit at the top of Map, or Show Map on the Interactive 3D Starmap bar below your waypoints.',
  },
  {
    q: 'Why are some ship bays marked Manual-only or Secure Vault?',
    a: 'Certain ship compartments cannot be auto-loaded through standard freight elevators, so they are excluded from hauling capacity by default. You can inspect or unlock Secure Vault stowing on the Ship tab.',
  },
] as const;

export const GuideView: React.FC = React.memo(() => {
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="font-scifi text-2xl font-bold tracking-wider text-slate-100 uppercase flex items-center gap-2.5">
          <BookOpen className="w-6 h-6 text-teal-400" />
          <span>GUIDE &amp; QUICK-START</span>
        </h1>
        <p className="text-xs tracking-wide text-slate-400 font-mono mt-0.5">
          Everything you need to run smoother, faster Star Citizen cargo hauls — no setup required.
        </p>
      </div>

      {/* About Section */}
      <div className="bg-[#191f26] border border-[#212831] rounded-2xl p-5 sm:p-6 space-y-4 shadow-lg">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-scifi text-base sm:text-lg font-bold text-teal-300 tracking-wider uppercase flex items-center gap-2">
            <Info className="w-4 h-4 text-teal-400" />
            <span>ABOUT YX HAULING ASSISTANT</span>
          </h2>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5">
              <ShieldCheck className="w-3 h-3 text-emerald-400" />
              <span>100% Local &amp; Private</span>
            </span>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1.5">
              <Flame className="w-3 h-3 text-amber-400" />
              <span>Pyro Red Wind Focus</span>
            </span>
          </div>
        </div>

        <p className="text-sm font-mono text-slate-300 leading-relaxed max-w-4xl">
          YX Hauling Assistant turns messy multi-stop cargo runs into one clear checklist. Built by a hauler to eliminate alt-tab spreadsheets and confusing quantum markers, it combines private screenshot scanning, optional live game sync, smart route sorting, and real ship cargo-grid checks in one fast browser app.
        </p>

        <div className="p-4 rounded-xl bg-[#151a20] border border-amber-500/30 flex flex-col sm:flex-row sm:items-center gap-3 font-mono text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold uppercase tracking-wider shrink-0 self-start sm:self-center">
            Current Focus
          </span>
          <p className="text-slate-300 leading-relaxed">
            Route templates and defaults are currently tuned for <strong className="text-white">Pyro Red Wind Hauling</strong>, while the Locations Directory, calculator, ship bay simulator, and routing already support <strong className="text-white">Stanton, Pyro, and Nyx</strong>.
          </p>
        </div>
      </div>

      {/* What Makes It Unique */}
      <div className="bg-[#191f26] border border-[#212831] rounded-2xl p-5 sm:p-6 space-y-5 shadow-lg">
        <div className="pb-3 border-b border-[#212831]">
          <h2 className="font-scifi text-base sm:text-lg font-bold text-white tracking-wider uppercase flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-400" />
            <span>WHAT MAKES IT UNIQUE</span>
          </h2>
          <p className="text-xs font-mono text-slate-400 mt-1">
            Powerful hauling tools that stay out of your way until you need them.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {UNIQUE_FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="bg-[#151a20] border border-[#212831] hover:border-teal-500/35 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className={`w-9 h-9 rounded-lg border flex items-center justify-center ${feat.accent}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="font-scifi text-sm font-bold text-white tracking-wide">
                    {feat.title}
                  </h3>
                  <p className="text-xs font-mono text-slate-300 leading-relaxed">
                    {feat.summary}
                  </p>
                </div>
                <p className="text-[11px] font-mono text-slate-400 leading-relaxed pt-2.5 border-t border-[#212831]">
                  {feat.note}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick-Start 6-Step Workflow */}
      <div className="bg-[#191f26] border border-[#212831] rounded-2xl p-5 sm:p-6 space-y-5 shadow-lg">
        <div className="pb-3 border-b border-[#212831]">
          <h2 className="font-scifi text-base sm:text-lg font-bold text-white tracking-wider uppercase">
            QUICK-START IN 6 SIMPLE STEPS
          </h2>
          <p className="text-xs font-mono text-slate-400 mt-1">
            Go from accepting contracts to finishing your run with zero guesswork.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {QUICK_START_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="bg-[#151a20] border border-[#212831] hover:border-teal-500/40 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black tracking-widest text-teal-400 bg-[#191f26] border border-[#2c3540] px-2.5 py-1 rounded-lg">
                      STEP {item.step}
                    </span>
                    <div className={`p-2 rounded-lg border ${item.accent}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>

                  <h3 className="font-scifi text-sm font-bold text-white tracking-wide">
                    {item.title}
                  </h3>

                  <p className="text-xs font-mono text-slate-200 leading-relaxed">
                    {item.summary}
                  </p>
                </div>

                <p className="text-[11px] font-mono text-slate-400 leading-relaxed pt-2.5 border-t border-[#212831]">
                  {item.detail}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Helpful Beginner Tips */}
      <div className="bg-[#191f26] border border-[#212831] rounded-2xl p-5 sm:p-6 space-y-4 shadow-lg">
        <h2 className="font-scifi text-base sm:text-lg font-bold text-white tracking-wider uppercase flex items-center gap-2 pb-3 border-b border-[#212831]">
          <HelpCircle className="w-4 h-4 text-teal-400" />
          <span>QUICK TIPS &amp; FAQ</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono">
          {HELPFUL_TIPS.map((tip) => (
            <div
              key={tip.q}
              className="bg-[#151a20] border border-[#212831] rounded-xl p-4 space-y-2"
            >
              <h3 className="text-xs font-bold text-teal-300 leading-snug">
                {tip.q}
              </h3>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                {tip.a}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
