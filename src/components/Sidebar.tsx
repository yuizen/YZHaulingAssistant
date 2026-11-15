import React from 'react';
import {
  Package,
  TrendingUp,
  Compass,
  BookOpen,
  Rocket,
  Heart,
  Globe,
  Coffee,
  History,
} from 'lucide-react';
import { APP_VERSION } from '../data/changelogsData';

export type AppTab = 'hauling' | 'trading' | 'map' | 'guide' | 'ship' | 'changelogs';

interface SidebarProps {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  shipCount: number;
  onOpenFeedback: () => void;
  lang: string;
  setLang: (lang: string) => void;
}

interface NavItem {
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  disabled?: boolean;
  statusLabel?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  shipCount,
  onOpenFeedback,
  lang,
  setLang,
}) => {
  const navItems: NavItem[] = [
    { id: 'hauling', label: 'Hauling', icon: Package },
    { id: 'trading', label: 'Trading', icon: TrendingUp, disabled: true, statusLabel: 'PENDING' },
    { id: 'map', label: 'Map', icon: Compass },
    { id: 'guide', label: 'Guide', icon: BookOpen },
    { id: 'ship', label: 'Ship', icon: Rocket, badge: shipCount },
    { id: 'changelogs', label: 'Changelogs', icon: History },
  ];

  const toggleLanguage = () => {
    const langs = ['EN', 'DE', 'FR'];
    const next = langs[(langs.indexOf(lang) + 1) % langs.length];
    setLang(next);
  };

  return (
    <aside className="w-56 shrink-0 bg-[#090f1c] border-r border-[#1a2942]/60 flex flex-col justify-between p-3 select-none z-20">
      {/* Brand Header */}
      <div>
        <div className="flex items-center gap-2.5 px-2 py-3 mb-4">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-teal-400/20 to-teal-500/10 border border-teal-400/40 flex items-center justify-center text-teal-300 shadow-[0_0_12px_rgba(45,212,191,0.25)]">
            {/* Hexagonal Star Citizen Helm Icon */}
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-none stroke-current stroke-2">
              <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" />
              <circle cx="12" cy="12" r="3" />
              <line x1="12" y1="2" x2="12" y2="9" />
              <line x1="12" y1="15" x2="12" y2="22" />
            </svg>
          </div>
          <div>
            <h1 className="font-scifi text-sm font-bold tracking-wider text-slate-100 flex items-center gap-1.5 leading-tight">
              YX Hauling Assistant
            </h1>
            <p className="text-[9px] tracking-widest text-teal-400 font-mono mt-0.5">
              SC CARGO NAVIGATOR
            </p>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id && !item.disabled;
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                onClick={() => {
                  if (!item.disabled) setActiveTab(item.id);
                }}
                title={item.disabled ? `${item.label} is pending for a future update` : undefined}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold tracking-wide transition-all duration-150 ${
                  item.disabled
                    ? 'text-slate-500 bg-[#070c17]/60 border border-transparent opacity-65 cursor-not-allowed'
                    : isActive
                    ? 'bg-[#38d9b9] text-[#06141a] font-bold shadow-[0_0_16px_rgba(56,217,185,0.35)] cursor-pointer'
                    : 'text-slate-300 hover:text-white hover:bg-[#121e33] cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${item.disabled ? 'text-slate-600' : isActive ? 'text-[#06141a]' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </div>
                {item.statusLabel ? (
                  <span className="text-[9px] px-1.5 py-0.5 rounded font-mono font-bold uppercase tracking-wider bg-amber-950/50 text-amber-400/90 border border-amber-700/40">
                    {item.statusLabel}
                  </span>
                ) : (
                  item.badge !== undefined &&
                  item.badge > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                        isActive
                          ? 'bg-[#092224] text-[#38d9b9]'
                          : 'bg-[#182a44] text-teal-300 border border-teal-500/30'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer Controls */}
      <div className="space-y-2 pt-4 border-t border-[#1a2942]/50">
        {/* Feedback Button */}
        <button
          onClick={onOpenFeedback}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-semibold text-slate-200 bg-[#0f192b] hover:bg-[#15233c] border border-[#1e3252] transition-all cursor-pointer"
        >
          <Heart className="w-3.5 h-3.5 text-pink-400" />
          <span>FEEDBACK</span>
        </button>

        {/* Language selector */}
        <button
          onClick={toggleLanguage}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono text-slate-300 bg-[#0a1120] hover:bg-[#121d33] border border-[#182944] transition-all cursor-pointer"
          title="Switch Language"
        >
          <Globe className="w-3.5 h-3.5 text-teal-400" />
          <span>{lang}</span>
        </button>

        {/* Ko-fi Support */}
        <a
          href="https://ko-fi.com/yuizenx"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold text-amber-300 bg-[#0d141e] hover:bg-[#15202e] border border-amber-500/30 transition-all"
        >
          <Coffee className="w-3.5 h-3.5 text-amber-400" />
          <span>Ko-fi</span>
        </a>

        {/* Credits & Build Version */}
        <div className="text-[10px] text-slate-400 text-center font-mono pt-1 leading-snug">
          <div>Author: <span className="text-teal-400 font-semibold">YuixenX</span></div>
          <div className="text-[9px] text-slate-500 mt-0.5">Original tool concept by NicoFe7899 (H.E.L.M.)</div>
          <div className="text-[9px] text-teal-400/80 font-bold tracking-widest mt-1 uppercase">
            BUILD {APP_VERSION}
          </div>
        </div>
      </div>
    </aside>
  );
};
