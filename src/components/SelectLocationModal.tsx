import React, { useState } from 'react';
import { LOCATIONS_LIST } from '../data/commoditiesData';
import { HaulingContract, ShowLocationCoord, SystemName } from '../types';
import { parseAndResolveShowLocation } from '../utils/showLocationParser';
import { Compass, Search, X, Navigation, Rocket, Crosshair, ClipboardPaste } from 'lucide-react';

interface SelectLocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectLocation: (locationName: string) => void;
  onSelectShowLocation?: (coord: ShowLocationCoord) => void;
  contract?: HaulingContract | null;
  currentLocation?: string | null;
  currentShowLocation?: ShowLocationCoord | null;
  preferredSystem?: SystemName;
}

export const SelectLocationModal: React.FC<SelectLocationModalProps> = ({
  isOpen,
  onClose,
  onSelectLocation,
  onSelectShowLocation,
  contract,
  currentLocation,
  currentShowLocation,
  preferredSystem,
}) => {
  const [search, setSearch] = useState('');
  const [selectedLoc, setSelectedLoc] = useState<string>(currentLocation || 'Starlight Service Station');
  const [showLocInput, setShowLocInput] = useState('');
  const [showLocError, setShowLocError] = useState<string | null>(null);
  const [parsedShowLoc, setParsedShowLoc] = useState<ShowLocationCoord | null>(null);

  if (!isOpen) return null;

  // Extract stops from contract to present as top recommendations
  const contractStops: string[] = [];
  if (contract) {
    for (const p of contract.payloads) {
      if (p.pickups) {
        for (const pick of p.pickups) {
          if (!contractStops.includes(pick.location)) contractStops.push(pick.location);
        }
      }
      if (p.destinations) {
        for (const dest of p.destinations) {
          if (!contractStops.includes(dest.location)) contractStops.push(dest.location);
        }
      }
    }
  }

  // Major default space stations for fast selection
  const popularHubs = [
    'Starlight Service Station',
    'Gaslight',
    'Orbituary',
    'Ruin Station',
    'Checkmate Station',
    'Rat\'s Nest',
    'Port Tressler',
    'Seraphim Station',
    'Everus Harbor',
    'Baijini Point',
  ];

  const filteredLocations = LOCATIONS_LIST.filter((loc) => {
    const q = search.toLowerCase();
    return (
      loc.name.toLowerCase().includes(q) ||
      (loc.planet && loc.planet.toLowerCase().includes(q)) ||
      loc.system.toLowerCase().includes(q)
    );
  }).slice(0, 30);

  const handleParseShowLoc = (rawText: string) => {
    setShowLocInput(rawText);
    if (!rawText.trim()) {
      setParsedShowLoc(null);
      setShowLocError(null);
      return;
    }
    const resolved = parseAndResolveShowLocation(rawText, preferredSystem);
    if (resolved) {
      setParsedShowLoc(resolved);
      setShowLocError(null);
      if (resolved.nearestBodyName) {
        setSelectedLoc(resolved.nearestBodyName);
      }
    } else {
      setParsedShowLoc(null);
      setShowLocError('Could not read x, y, z. Copy the /showlocation output from game chat.');
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        handleParseShowLoc(clip);
      }
    } catch {
      setShowLocError('Clipboard read blocked—paste manually into the field below.');
    }
  };

  const handleConfirm = () => {
    if (parsedShowLoc && onSelectShowLocation) {
      onSelectShowLocation(parsedShowLoc);
      onClose();
      return;
    }
    if (selectedLoc) {
      onSelectLocation(selectedLoc);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="relative w-full max-w-lg bg-[#0b1322] border border-[#1e3455] rounded-2xl shadow-2xl p-6 text-slate-200">
        {/* Header */}
        <div className="flex items-start justify-between pb-3 border-b border-[#182740]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-300 shadow-[0_0_12px_rgba(168,85,247,0.3)]">
              <Compass className="w-5 h-5 text-purple-300" />
            </div>
            <div>
              <h2 className="font-scifi text-lg font-bold tracking-wider text-white">
                SET CURRENT SHIP LOCATION
              </h2>
              <p className="text-[11px] font-mono text-slate-400">
                Optimize quantum route from your current position
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#16253d] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 mt-4">
          {/* Quick Select from Contract Stops */}
          {contractStops.length > 0 && (
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-teal-400 mb-1.5 flex items-center gap-1">
                <Rocket className="w-3 h-3" />
                <span>Active Mission Stops:</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {contractStops.map((stop) => {
                  const isSelected = selectedLoc === stop;
                  return (
                    <button
                      key={stop}
                      type="button"
                      onClick={() => setSelectedLoc(stop)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-teal-500/20 text-teal-300 border border-teal-400 shadow-[0_0_10px_rgba(56,217,185,0.3)] font-bold'
                          : 'bg-[#0f1b2e] text-slate-300 border border-[#1f3352] hover:border-teal-500/40 hover:text-white'
                      }`}
                    >
                      {stop}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Popular Hubs */}
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-purple-400 mb-1.5">
              Major Orbital Hubs & Stations:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {popularHubs.map((hub) => {
                const isSelected = selectedLoc === hub;
                return (
                  <button
                    key={hub}
                    type="button"
                    onClick={() => setSelectedLoc(hub)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-purple-500/20 text-purple-300 border border-purple-400 shadow-[0_0_10px_rgba(168,85,247,0.3)] font-bold'
                        : 'bg-[#0f1b2e] text-slate-300 border border-[#1f3352] hover:border-purple-500/40 hover:text-white'
                    }`}
                  >
                    {hub}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search bar */}
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
              Or Search Any Star Citizen Settlement / Station:
            </label>
            <div className="relative">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search station, settlement, moon..."
                className="w-full bg-[#070c16] border border-[#1e314f] focus:border-teal-400 rounded-lg pl-8 pr-3 py-2 text-xs text-white font-mono focus:outline-none"
              />
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5 pointer-events-none" />
            </div>

            {/* Filtered list */}
            {search && (
              <div className="mt-1.5 max-h-40 overflow-y-auto bg-[#070d18] border border-[#1e314f] rounded-lg divide-y divide-[#17253b]">
                {filteredLocations.map((loc) => (
                  <button
                    key={loc.name}
                    type="button"
                    onClick={() => {
                      setSelectedLoc(loc.name);
                      setSearch('');
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs font-mono text-slate-200 hover:bg-[#122036] hover:text-teal-300 flex items-center justify-between"
                  >
                    <span>{loc.name}</span>
                    <span className="text-[10px] text-slate-500">{loc.system}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Paste /showlocation Coordinates */}
          <div className="p-3 rounded-xl bg-[#070d18] border border-amber-500/30 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-bold flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5" />
                <span>Paste /showlocation (Exact 3D Coords)</span>
              </label>
              <button
                type="button"
                onClick={() => void handlePasteClipboard()}
                className="px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-[10px] font-mono flex items-center gap-1 cursor-pointer"
              >
                <ClipboardPaste className="w-3 h-3" />
                <span>Paste</span>
              </button>
            </div>
            <input
              type="text"
              value={showLocInput}
              onChange={(e) => handleParseShowLoc(e.target.value)}
              placeholder="Coordinates: x:12850457093 y:-10042 z:502"
              className="w-full bg-[#050912] border border-[#1e314f] focus:border-amber-400 rounded-lg px-3 py-1.5 text-[11px] text-white font-mono focus:outline-none"
            />
            {showLocError && (
              <p className="text-[10px] font-mono text-rose-300">{showLocError}</p>
            )}
            {parsedShowLoc && (
              <p className="text-[10px] font-mono text-emerald-300">
                Matched near <strong>{parsedShowLoc.nearestBodyName || 'Unknown'}</strong>
                {parsedShowLoc.system ? ` (${parsedShowLoc.system})` : ''}
                {parsedShowLoc.distanceFromBodyKm !== undefined
                  ? ` · ${parsedShowLoc.distanceFromBodyKm.toLocaleString()} km`
                  : ''}
              </p>
            )}
            {!parsedShowLoc && currentShowLocation && (
              <p className="text-[10px] font-mono text-slate-400">
                Active `/showlocation`: near <span className="text-slate-200">{currentShowLocation.nearestBodyName}</span>
                {currentShowLocation.system ? ` (${currentShowLocation.system})` : ''}
              </p>
            )}
          </div>

          {/* Current Selection summary */}
          <div className="p-3 rounded-xl bg-[#09101d] border border-teal-500/30 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Navigation className="w-4 h-4 text-teal-400" />
              <div>
                <span className="text-[10px] uppercase font-mono text-slate-400 block">
                  Selected Starting Point:
                </span>
                <span className="text-sm font-bold font-mono text-teal-300">
                  {parsedShowLoc
                    ? `${parsedShowLoc.nearestBodyName || selectedLoc} (/showlocation)`
                    : selectedLoc || 'None selected'}
                </span>
              </div>
            </div>
          </div>

          {/* Action button */}
          <button
            type="button"
            onClick={handleConfirm}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-purple-600 hover:from-teal-400 hover:to-purple-500 text-white font-mono font-bold tracking-wider uppercase text-xs flex items-center justify-center gap-2 shadow-[0_0_16px_rgba(56,217,185,0.3)] transition-all cursor-pointer"
          >
            <Compass className="w-4 h-4" />
            <span>OPTIMIZE & PLOT ROUTE ON NAV MAP</span>
          </button>
        </div>
      </div>
    </div>
  );
};
