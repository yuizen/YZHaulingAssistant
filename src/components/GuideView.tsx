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
} from 'lucide-react';

const QUICK_START_STEPS = [
  {
    step: '01',
    title: 'Stack Your Contracts',
    summary:
      'Accept all the Red Wind hauling contracts you plan to run in-game before leaving station.',
    detail:
      'Grouping missions headed through the same Pyro orbital hubs maximizes your aUEC per jump.',
    icon: Layers,
    accent: 'text-teal-300 border-teal-500/30 bg-teal-500/10',
  },
  {
    step: '02',
    title: 'Add to the Hauling Tab',
    summary:
      'Open the Hauling tab and enter each accepted contract manually or with screenshot OCR.',
    detail:
      'Pickups, drop-offs, SCU totals, and max crate sizes are broken down automatically.',
    icon: Plus,
    accent: 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10',
  },
  {
    step: '03',
    title: 'Generate Your Route',
    summary:
      'Click PLOT ALL ON MAP once your contracts are added, then select your current ship location.',
    detail:
      'All active contracts are automatically loaded onto your ship manifest and staged for routing.',
    icon: Compass,
    accent: 'text-purple-300 border-purple-500/30 bg-purple-500/10',
  },
  {
    step: '04',
    title: 'View Your Sorted Route',
    summary:
      'Open the Map tab to inspect your optimized flight order and waypoint manifest.',
    detail:
      'Stops at the same station are combined automatically and prioritized by pickup/delivery density and Quantum distance.',
    icon: Route,
    accent: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
  },
  {
    step: '05',
    title: 'Execute Your Run',
    summary:
      'Ignore the cluttered in-game quantum markers—just follow the numbered list in the Map tab.',
    detail:
      'No need to constantly open your mobiGlas mid-flight; your next target is highlighted on the starmap.',
    icon: Navigation,
    accent: 'text-sky-300 border-sky-500/30 bg-sky-500/10',
  },
  {
    step: '06',
    title: 'Track & Complete Your Progress',
    summary:
      'Mark stops as Collected or Delivered as you go, then click Contract Complete when finished.',
    detail:
      'Your mission timer starts automatically on the first pickup, logs your run duration, and archives the batch to History.',
    icon: CheckCircle2,
    accent: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
  },
] as const;

export const GuideView: React.FC = () => {
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="font-scifi text-2xl font-bold tracking-wider text-slate-100 uppercase flex items-center gap-2.5">
          <BookOpen className="w-6 h-6 text-teal-400" />
          <span>GUIDE &amp; QUICK-START</span>
        </h1>
        <p className="text-xs tracking-widest text-slate-400 font-mono mt-0.5">
          YX HAULING ASSISTANT · WORKFLOW OVERVIEW &amp; RUNNER NOTES
        </p>
      </div>

      {/* About Section & Current Status */}
      <div className="bg-[#09101d] border border-[#16253c] rounded-2xl p-5 sm:p-6 space-y-4 shadow-lg">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-scifi text-base sm:text-lg font-bold text-teal-300 tracking-wider uppercase flex items-center gap-2">
            <Info className="w-4 h-4 text-teal-400" />
            <span>ABOUT YX HAULING ASSISTANT</span>
          </h2>
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1.5">
            <Flame className="w-3 h-3 text-amber-400" />
            <span>PYRO RED WIND FOCUS</span>
          </span>
        </div>

        <p className="text-sm font-mono text-slate-300 leading-relaxed max-w-4xl">
          I originally built this web app to solve my own headache with tracking cargo contracts in-game, and I&apos;m sharing it here in hopes that it helps fellow haulers too!
        </p>

        {/* Current Status Callout */}
        <div className="p-4 rounded-xl bg-[#070d18] border border-amber-500/30 flex flex-col sm:flex-row sm:items-center gap-3 font-mono text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold uppercase tracking-wider shrink-0 self-start sm:self-center">
            Current Status
          </span>
          <p className="text-slate-300 leading-relaxed">
            The app is currently optimized for <strong className="text-white">Pyro Red Wind Hauling</strong> contracts. Support and route optimizations for additional star systems and contract types will be added in future updates.
          </p>
        </div>
      </div>

      {/* Quick-Start 6-Step Workflow */}
      <div className="bg-[#09101d] border border-[#16253c] rounded-2xl p-5 sm:p-6 space-y-5 shadow-lg">
        <div className="pb-3 border-b border-[#14233a]">
          <h2 className="font-scifi text-base sm:text-lg font-bold text-white tracking-wider uppercase">
            YX HAULING ASSISTANT QUICK-START GUIDE
          </h2>
          <p className="text-xs font-mono text-slate-400 mt-1">
            Follow these six steps to stack contracts, merge stops, and run your route without juggling mobiGlas markers.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {QUICK_START_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="bg-[#070d18] border border-[#16253c] hover:border-teal-500/40 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black tracking-widest text-teal-400 bg-[#0d192b] border border-[#1b2e4d] px-2.5 py-1 rounded-lg">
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

                <p className="text-[11px] font-mono text-slate-400 leading-relaxed pt-2.5 border-t border-[#121f34]">
                  {item.detail}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
