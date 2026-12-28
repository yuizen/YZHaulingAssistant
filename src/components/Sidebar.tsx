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
import { APP_VERSION } from '../data/appVersion';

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

export const Sidebar: React.FC<SidebarProps> = React.memo(({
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
    <aside className="w-56 shrink-0 bg-[#101419] border-r border-[#2c3540] flex flex-col justify-between p-3 select-none z-20">
      {/* Brand Header */}
      <div>
        <div className="flex items-center gap-2.5 px-2 py-3 mb-4">
          <div className="w-8 h-8 rounded-lg bg-[#d98a2b]/12 border border-[#d98a2b]/35 flex items-center justify-center text-[#d98a2b]">
            {/* Hexagonal Star Citizen Helm Icon */}
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-none stroke-current stroke-2">
              <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" />
              <circle cx="12" cy="12" r="3" />
              <line x1="12" y1="2" x2="12" y2="9" />
              <line x1="12" y1="15" x2="12" y2="22" />
            </svg>
          </div>
          <div>
            <h1 className="font-scifi text-sm font-bold tracking-wider text-[#e4e7eb] flex items-center gap-1.5 leading-tight">
              YX Hauling Assistant
            </h1>
            <p className="text-[9px] tracking-widest text-[#94a0ac] font-mono mt-0.5">
              SC CARGO NAVIGATOR
            </p>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1">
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
                className={`relative w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold tracking-wide transition-colors duration-150 ${
                  item.disabled
                    ? 'text-[#6c7885] bg-transparent border border-transparent opacity-65 cursor-not-allowed'
                    : isActive
                    ? 'bg-[#191f26] text-[#e4e7eb] border border-[#2c3540] font-semibold cursor-pointer shadow-[inset_2px_0_0_#d98a2b]'
                    : 'text-[#94a0ac] border border-transparent hover:text-[#e4e7eb] hover:bg-[#191f26]/60 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 ${
                      item.disabled ? 'text-[#55606d]' : isActive ? 'text-[#d98a2b]' : 'text-[#6c7885]'
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
                {item.statusLabel ? (
                  <span className="text-[9px] px-1.5 py-0.5 rounded font-mono font-semibold uppercase tracking-wider bg-[#212831] text-[#94a0ac] border border-[#2c3540]">
                    {item.statusLabel}
                  </span>
                ) : (
                  item.badge !== undefined &&
                  item.badge > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold ${
                        isActive
                          ? 'bg-[#d98a2b]/18 text-[#e5a34e] border border-[#d98a2b]/35'
                          : 'bg-[#212831] text-[#e4e7eb] border border-[#2c3540]'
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
      <div className="space-y-2 pt-4 border-t border-[#2c3540]">
        {/* Feedback Button */}
        <button
          onClick={onOpenFeedback}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-semibold text-[#e4e7eb] bg-[#191f26] hover:bg-[#212831] border border-[#2c3540] transition-colors cursor-pointer"
        >
          <Heart className="w-3.5 h-3.5 text-[#c97a7a]" />
          <span>FEEDBACK</span>
        </button>

        {/* Language selector */}
        <button
          onClick={toggleLanguage}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono text-[#94a0ac] bg-[#151a20] hover:bg-[#212831] hover:text-[#e4e7eb] border border-[#2c3540] transition-colors cursor-pointer"
          title="Switch Language"
        >
          <Globe className="w-3.5 h-3.5 text-[#5b9bd5]" />
          <span>{lang}</span>
        </button>

        {/* Ko-fi Support */}
        <a
          href="https://ko-fi.com/yuizenx"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold text-[#d98a2b] bg-[#191f26] hover:bg-[#212831] border border-[#d98a2b]/35 transition-colors"
        >
          <Coffee className="w-3.5 h-3.5 text-[#d98a2b]" />
          <span>Ko-fi</span>
        </a>

        {/* Credits & Build Version */}
        <div className="text-[10px] text-[#94a0ac] text-center font-mono pt-1 leading-snug">
          <div>
            Author: <span className="text-[#e4e7eb] font-semibold">YuixenX</span>
          </div>
          <div className="text-[9px] text-[#6c7885] mt-0.5">
            Original tool concept by NicoFe7899 (H.E.L.M.)
          </div>
          <div className="text-[9px] text-[#d98a2b]/90 font-bold tracking-widest mt-1 uppercase">
            BUILD {APP_VERSION}
          </div>
        </div>
      </div>
    </aside>
  );
});
