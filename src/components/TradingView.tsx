import React, { useState, useMemo } from 'react';
import { SIMULATED_TRADE_ROUTES } from '../data/tradeRoutesData';
import { TradeRoute, SystemName, CommodityCategory } from '../types';
import { formatAuec } from '../utils/cargoMath';
import { Search, ArrowUpDown, Filter, TrendingUp, Sparkles, Navigation } from 'lucide-react';

interface TradingViewProps {
  onPlotRouteOnMap?: (route: TradeRoute) => void;
}

export const TradingView: React.FC<TradingViewProps> = ({ onPlotRouteOnMap }) => {
  const [cargoCapacity, setCargoCapacity] = useState<number>(696); // default C2 Hercules
  const [budget, setBudget] = useState<number>(2000000);
  const [selectedSystem, setSelectedSystem] = useState<SystemName | 'All'>('All');
  const [selectedCategory, setSelectedCategory] = useState<CommodityCategory | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'profitPerSCU' | 'totalProfit' | 'marginPercent'>('totalProfit');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  const filteredRoutes = useMemo(() => {
    return SIMULATED_TRADE_ROUTES.filter((route) => {
      if (selectedSystem !== 'All' && route.buySystem !== selectedSystem && route.sellSystem !== selectedSystem) {
        return false;
      }
      if (selectedCategory !== 'All' && route.category !== selectedCategory) {
        return false;
      }
      if (
        searchQuery &&
        !route.commodity.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !route.buyLocation.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !route.sellLocation.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    }).map((route) => {
      // Calculate how many SCU can be purchased within capacity and budget
      const maxAffordableSCU = budget > 0 ? Math.floor(budget / route.buyPrice) : 0;
      const effectiveSCU = Math.min(cargoCapacity, maxAffordableSCU, route.inventoryMax);
      const totalInvestment = effectiveSCU * route.buyPrice;
      const totalProfit = effectiveSCU * route.profitPerSCU;

      return {
        ...route,
        effectiveSCU,
        totalInvestment,
        totalProfit,
      };
    }).sort((a, b) => {
      const valA = a[sortBy];
      const valB = b[sortBy];
      return sortOrder === 'desc' ? valB - valA : valA - valB;
    });
  }, [cargoCapacity, budget, selectedSystem, selectedCategory, searchQuery, sortBy, sortOrder]);

  const handleSortToggle = (field: 'profitPerSCU' | 'totalProfit' | 'marginPercent') => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="font-scifi text-2xl font-bold tracking-wider text-slate-100 uppercase">
          TRADE ROUTE PLANNER
        </h1>
        <p className="text-xs tracking-widest text-slate-400 font-mono mt-0.5">
          SIMULATED LIVE UEX COMMODITY MARKET TICKER
        </p>
      </div>

      {/* Filter and Ship Configuration Controls */}
      <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono">
        <div>
          <label className="block text-teal-400 uppercase tracking-wider text-[11px] mb-1">
            Ship Capacity (SCU)
          </label>
          <input
            type="number"
            value={cargoCapacity}
            onChange={(e) => setCargoCapacity(Math.max(1, Number(e.target.value)))}
            className="w-full bg-[#070c16] border border-[#1d2d48] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-teal-400"
          />
        </div>

        <div>
          <label className="block text-teal-400 uppercase tracking-wider text-[11px] mb-1">
            Budget Capital (aUEC)
          </label>
          <input
            type="number"
            value={budget}
            onChange={(e) => setBudget(Math.max(0, Number(e.target.value)))}
            className="w-full bg-[#070c16] border border-[#1d2d48] rounded-lg px-3 py-2 text-[#f6b245] font-mono font-bold focus:outline-none focus:border-teal-400"
          />
        </div>

        <div>
          <label className="block text-teal-400 uppercase tracking-wider text-[11px] mb-1">
            Solar System
          </label>
          <select
            value={selectedSystem}
            onChange={(e) => setSelectedSystem(e.target.value as any)}
            className="w-full bg-[#070c16] border border-[#1d2d48] rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-teal-400"
          >
            <option value="All">All Systems (Stanton + Pyro)</option>
            <option value="Stanton">Stanton Only</option>
            <option value="Pyro">Pyro Only</option>
          </select>
        </div>

        <div>
          <label className="block text-teal-400 uppercase tracking-wider text-[11px] mb-1">
            Search Commodity / Location
          </label>
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="e.g. Laranite, Ruin..."
              className="w-full bg-[#070c16] border border-[#1d2d48] rounded-lg pl-8 pr-3 py-2 text-white font-mono focus:outline-none focus:border-teal-400"
            />
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Trade Routes Table */}
      <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-[#0e172a] text-slate-400 border-b border-[#1c2c48] uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Commodity</th>
                <th className="px-4 py-3">Buy Location</th>
                <th className="px-4 py-3">Sell Location</th>
                <th className="px-3 py-3 text-right">Buy Price</th>
                <th className="px-3 py-3 text-right">Sell Price</th>
                <th
                  onClick={() => handleSortToggle('profitPerSCU')}
                  className="px-3 py-3 text-right text-teal-400 cursor-pointer hover:text-teal-300"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Profit / SCU</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => handleSortToggle('marginPercent')}
                  className="px-3 py-3 text-right cursor-pointer hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>ROI %</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => handleSortToggle('totalProfit')}
                  className="px-4 py-3 text-right text-[#f6b245] cursor-pointer hover:text-amber-300"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Net Profit</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#17253d]">
              {filteredRoutes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No profitable trade routes found matching your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredRoutes.map((route) => (
                  <tr
                    key={route.id}
                    className="hover:bg-[#111e33] transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-bold text-white">{route.commodity}</div>
                      <div className="text-[10px] text-slate-400">{route.category}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-200">{route.buyLocation}</div>
                      <div className="text-[10px] text-teal-400/80">{route.buySystem}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-200">{route.sellLocation}</div>
                      <div className="text-[10px] text-purple-400/80">{route.sellSystem}</div>
                    </td>
                    <td className="px-3 py-3 text-right text-slate-300 tabular-nums">
                      {formatAuec(route.buyPrice)}
                    </td>
                    <td className="px-3 py-3 text-right text-slate-300 tabular-nums">
                      {formatAuec(route.sellPrice)}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-teal-400 tabular-nums">
                      +{formatAuec(route.profitPerSCU)}
                    </td>
                    <td className="px-3 py-3 text-right text-slate-300 tabular-nums">
                      {route.marginPercent.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[#f6b245] tabular-nums text-sm">
                      +{formatAuec(route.totalProfit)} aUEC
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
