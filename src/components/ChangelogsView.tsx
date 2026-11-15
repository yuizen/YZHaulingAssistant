import React, { useMemo, useState } from 'react';
import {
  History,
  Sparkles,
  Wrench,
  Zap,
  Layout,
  Bug,
  Tag,
  Layers,
} from 'lucide-react';
import {
  APP_VERSION,
  CHANGELOG_RELEASES,
  ChangelogCategory,
} from '../data/changelogsData';

type FilterOption = 'all' | ChangelogCategory;

const CATEGORY_META: Record<
  ChangelogCategory,
  {
    label: string;
    badgeClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  feature: {
    label: 'Feature',
    badgeClass: 'bg-teal-500/15 text-teal-300 border-teal-500/35',
    icon: Sparkles,
  },
  improvement: {
    label: 'Improvement',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    icon: Wrench,
  },
  performance: {
    label: 'Performance',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    icon: Zap,
  },
  ui: {
    label: 'UI / UX',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
    icon: Layout,
  },
  fix: {
    label: 'Fix',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    icon: Bug,
  },
};

const FILTER_OPTIONS: { id: FilterOption; label: string }[] = [
  { id: 'all', label: 'ALL CHANGES' },
  { id: 'feature', label: 'FEATURES' },
  { id: 'improvement', label: 'IMPROVEMENTS' },
  { id: 'performance', label: 'PERFORMANCE' },
  { id: 'ui', label: 'UI / UX' },
  { id: 'fix', label: 'FIXES' },
];

export const ChangelogsView: React.FC = () => {
  const [categoryFilter, setCategoryFilter] = useState<FilterOption>('all');

  const totalEntriesCount = useMemo(
    () => CHANGELOG_RELEASES.reduce((sum, rel) => sum + rel.entries.length, 0),
    []
  );

  const filteredReleases = useMemo(() => {
    if (categoryFilter === 'all') return CHANGELOG_RELEASES;
    return CHANGELOG_RELEASES.map((release) => ({
      ...release,
      entries: release.entries.filter((entry) => entry.category === categoryFilter),
    })).filter((release) => release.entries.length > 0);
  }, [categoryFilter]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-scifi text-2xl font-bold tracking-wider text-slate-100 uppercase flex items-center gap-2.5">
            <History className="w-6 h-6 text-teal-400" />
            <span>SYSTEM CHANGELOGS</span>
          </h1>
          <p className="text-xs tracking-widest text-slate-400 font-mono mt-0.5">
            YX HAULING ASSISTANT · RELEASE HISTORY &amp; PATCH TELEMETRY
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="px-3 py-1.5 rounded-lg bg-[#09101d] border border-[#1a2b46] font-mono text-xs text-slate-300 flex items-center gap-2">
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            <span>
              <strong className="text-white">{CHANGELOG_RELEASES.length}</strong> Releases
              <span className="text-slate-600 mx-1.5">·</span>
              <strong className="text-white">{totalEntriesCount}</strong> Updates
            </span>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-teal-500/15 border border-teal-400/40 font-mono text-xs font-bold text-teal-300 flex items-center gap-1.5 shadow-[0_0_12px_rgba(45,212,191,0.15)]">
            <Tag className="w-3.5 h-3.5 text-teal-300" />
            <span>CURRENT {APP_VERSION.toUpperCase()}</span>
          </div>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="bg-[#09101d] border border-[#16253c] rounded-xl p-2 flex flex-wrap gap-1.5">
        {FILTER_OPTIONS.map((option) => {
          const isActive = categoryFilter === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setCategoryFilter(option.id)}
              className={`px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold tracking-wider transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#38d9b9] text-[#06141a] shadow-[0_0_12px_rgba(56,217,185,0.25)]'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-[#101c31]'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* Release Timeline */}
      <div className="relative space-y-5">
        {filteredReleases.map((release) => (
          <section
            key={release.version}
            className={`bg-[#09101d] rounded-2xl p-5 sm:p-6 border transition-colors shadow-lg ${
              release.isLatest
                ? 'border-teal-500/45 shadow-[0_0_24px_rgba(20,184,166,0.08)]'
                : 'border-[#16253c]'
            }`}
          >
            {/* Release Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#14233a]">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span
                    className={`px-2.5 py-1 rounded-lg font-mono text-xs font-black tracking-wider border ${
                      release.isLatest
                        ? 'bg-teal-500/20 text-teal-300 border-teal-400/40'
                        : 'bg-[#0f1a2e] text-slate-200 border-[#223659]'
                    }`}
                  >
                    {release.version}
                  </span>

                  {release.isLatest && (
                    <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase tracking-widest bg-amber-500/20 text-amber-300 border border-amber-500/40">
                      LATEST BUILD
                    </span>
                  )}

                  <span className="font-mono text-[11px] text-slate-500 uppercase tracking-wider">
                    {release.date}
                  </span>
                </div>

                <h2 className="font-scifi text-base sm:text-lg font-bold text-white tracking-wide">
                  {release.title}
                </h2>
              </div>

              <div className="font-mono text-[11px] text-slate-400 shrink-0">
                {release.entries.length}{' '}
                {release.entries.length === 1 ? 'entry' : 'entries'}
              </div>
            </div>

            {/* Release Summary */}
            <p className="text-xs sm:text-sm font-mono text-slate-300 leading-relaxed mt-4 mb-4">
              {release.summary}
            </p>

            {/* Change Entries */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {release.entries.map((entry, idx) => {
                const meta = CATEGORY_META[entry.category];
                const Icon = meta.icon;
                return (
                  <div
                    key={`${release.version}-${idx}`}
                    className="bg-[#070d18] border border-[#152339] rounded-xl p-3.5 sm:p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase tracking-wider border ${meta.badgeClass}`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{meta.label}</span>
                      </span>
                    </div>
                    <h3 className="font-scifi text-xs sm:text-sm font-bold text-slate-100 tracking-wide">
                      {entry.title}
                    </h3>
                    <p className="text-xs font-mono text-slate-400 leading-relaxed">
                      {entry.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
