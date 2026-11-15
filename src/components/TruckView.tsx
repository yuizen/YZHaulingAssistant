import React, { useState, useEffect } from 'react';
import { HaulingContract, ShipPreset } from '../types';
import { SHIPS_PRESETS } from '../data/shipsData';
import { formatAuec, calculateElevatorTime } from '../utils/cargoMath';
import { Truck, Shield, Clock, CheckCircle2, Play, Pause, RotateCcw, AlertTriangle } from 'lucide-react';

interface TruckViewProps {
  contracts: HaulingContract[];
  onRemoveFromTruck: (contractId: string) => void;
  onGoToNavMap: () => void;
}

export const TruckView: React.FC<TruckViewProps> = ({
  contracts,
  onRemoveFromTruck,
  onGoToNavMap,
}) => {
  const [selectedShipId, setSelectedShipId] = useState<string>('c2-hercules');
  const selectedShip = SHIPS_PRESETS.find((s) => s.id === selectedShipId) || SHIPS_PRESETS[1];

  const truckContracts = contracts.filter((c) => c.inTruck);

  // Compute total loaded SCU
  const totalTruckSCU = truckContracts.reduce((sum, c) => {
    return sum + c.payloads.reduce((pSum, p) => pSum + p.qtySCU, 0);
  }, 0);

  const totalPayout = truckContracts.reduce((sum, c) => sum + c.payout, 0);
  const isOverloaded = totalTruckSCU > selectedShip.cargoSCU;
  const capacityPercent = Math.min(100, Math.round((totalTruckSCU / selectedShip.cargoSCU) * 100));

  // Freight Elevator Timer Simulator
  const elevatorStats = calculateElevatorTime(totalTruckSCU);
  const [timerRemaining, setTimerRemaining] = useState<number>(elevatorStats.seconds);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);

  useEffect(() => {
    setTimerRemaining(elevatorStats.seconds);
    setIsTimerRunning(false);
  }, [totalTruckSCU]);

  useEffect(() => {
    let interval: any = null;
    if (isTimerRunning && timerRemaining > 0) {
      interval = setInterval(() => {
        setTimerRemaining((prev) => {
          if (prev <= 1) {
            setIsTimerRunning(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isTimerRunning, timerRemaining]);

  const formattedTimer = `${Math.floor(timerRemaining / 60)}:${(timerRemaining % 60)
    .toString()
    .padStart(2, '0')}`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="font-scifi text-2xl font-bold tracking-wider text-slate-100 uppercase">
          TRUCK CARGO BAY & SHIP FIT
        </h1>
        <p className="text-xs tracking-widest text-slate-400 font-mono mt-0.5">
          MANAGE LOADED CONTRACTS & FREIGHT ELEVATOR LOADING
        </p>
      </div>

      {/* Top Ship Selector & Capacity Bar */}
      <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <div>
            <label className="block text-[11px] font-mono text-teal-400 uppercase tracking-wider mb-1">
              Active Hauling Vessel
            </label>
            <select
              value={selectedShipId}
              onChange={(e) => setSelectedShipId(e.target.value)}
              className="w-full bg-[#070c16] border border-[#1d2d48] rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-teal-400"
            >
              {SHIPS_PRESETS.map((ship) => (
                <option key={ship.id} value={ship.id}>
                  {ship.name} ({ship.cargoSCU} SCU)
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
              Manufacturer / Grid Specs
            </div>
            <div className="text-xs font-mono text-slate-200">
              <span className="text-teal-300 font-bold">{selectedShip.manufacturer}</span>
              <div className="text-[11px] text-slate-400 truncate">{selectedShip.gridConfig}</div>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
              Active Truck Payout
            </div>
            <div className="text-xl font-bold font-mono text-[#f6b245] tabular-nums">
              {formatAuec(totalPayout)} aUEC
            </div>
          </div>
        </div>

        {/* Capacity Bar */}
        <div className="space-y-1.5 pt-2 border-t border-[#182740]">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-slate-300">
              Cargo Grid: <strong className="text-white font-bold">{totalTruckSCU}</strong> /{' '}
              {selectedShip.cargoSCU} SCU
            </span>
            <span
              className={`font-bold ${
                isOverloaded
                  ? 'text-red-400'
                  : capacityPercent > 85
                  ? 'text-amber-400'
                  : 'text-teal-400'
              }`}
            >
              {capacityPercent}% capacity
            </span>
          </div>

          <div className="w-full h-3 rounded-full bg-[#070d17] border border-[#1c2e48] overflow-hidden p-0.5">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isOverloaded
                  ? 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.5)]'
                  : 'bg-gradient-to-r from-teal-500 to-[#38d9b9] shadow-[0_0_12px_rgba(56,217,185,0.4)]'
              }`}
              style={{ width: `${capacityPercent}%` }}
            />
          </div>

          {isOverloaded && (
            <div className="flex items-center gap-1.5 text-xs text-red-400 font-mono pt-1">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Warning: Total cargo ({totalTruckSCU} SCU) exceeds {selectedShip.name} grid limit (
                {selectedShip.cargoSCU} SCU)!
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Grid: Loaded Contracts vs Freight Elevator Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Loaded Contracts in Truck (2 cols) */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-scifi text-base font-bold text-white tracking-wider flex items-center gap-2">
              <Truck className="w-4 h-4 text-teal-400" />
              <span>LOADED MANIFEST CONTRACTS ({truckContracts.length})</span>
            </h3>
            <button
              onClick={onGoToNavMap}
              className="px-3 py-1.5 rounded-lg bg-[#112429] hover:bg-[#15343c] border border-[#38d9b9]/40 text-[#38d9b9] font-mono text-xs font-bold transition-colors"
            >
              PLOT ON NAV MAP →
            </button>
          </div>

          {truckContracts.length === 0 ? (
            <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-8 text-center text-xs font-mono text-slate-400">
              No contracts assigned to the truck. In the Hauling tab, click "+ ADD TO TRUCK" on any contract.
            </div>
          ) : (
            truckContracts.map((c) => {
              const contractSCU = c.payloads.reduce((sum, p) => sum + p.qtySCU, 0);
              return (
                <div
                  key={c.id}
                  className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-4 space-y-3 text-xs font-mono"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-bold text-white text-sm">{c.name}</h4>
                      <p className="text-slate-400 text-[11px] mt-0.5">
                        {contractSCU} SCU · {c.payloads.map((p) => p.commodity).join(', ')}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-amber-400 font-bold">{formatAuec(c.payout)} aUEC</div>
                      <button
                        onClick={() => onRemoveFromTruck(c.id)}
                        className="text-[10px] text-slate-500 hover:text-red-400 transition-colors mt-1"
                      >
                        [ Remove from truck ]
                      </button>
                    </div>
                  </div>

                  <div className="bg-[#070c16] border border-[#16243a] rounded-lg p-2.5 flex items-center justify-between text-[11px] text-slate-300">
                    <span>
                      Route:{' '}
                      {c.payloads
                        .map((p) => {
                          const pList = p.pickups?.map((x) => x.location).join(' + ') || p.origin || 'Unknown';
                          const dList = p.destinations?.map((x) => x.location).join(' + ') || p.destination || 'Unknown';
                          return `${pList} → ${dList}`;
                        })
                        .join(' | ')}
                    </span>
                    <span className="text-teal-400 font-bold">{c.containers.length} boxes</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Freight Elevator Loading Simulator (1 col) */}
        <div className="bg-[#0b1220] border border-[#1b2b45] rounded-xl p-4 space-y-4 text-xs font-mono">
          <div className="flex items-center gap-2 text-teal-400 font-bold">
            <Clock className="w-4 h-4" />
            <span>FREIGHT ELEVATOR LOADING SIM</span>
          </div>

          <div className="bg-[#070c16] border border-[#182740] rounded-xl p-4 text-center space-y-2">
            <div className="text-[10px] uppercase text-slate-400 tracking-widest">
              Estimated Auto-Load Duration
            </div>
            <div className="text-3xl font-bold font-mono text-[#38d9b9] tabular-nums">
              {formattedTimer}
            </div>
            <div className="text-[11px] text-slate-400">
              Station Service Fee: <strong className="text-amber-400">{elevatorStats.fee} aUEC</strong>
            </div>

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setIsTimerRunning(!isTimerRunning)}
                className="px-3 py-1.5 rounded-lg bg-[#112429] hover:bg-[#15343c] border border-teal-500/40 text-teal-300 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {isTimerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isTimerRunning ? 'PAUSE' : 'START TIMER'}</span>
              </button>
              <button
                onClick={() => {
                  setIsTimerRunning(false);
                  setTimerRemaining(elevatorStats.seconds);
                }}
                className="p-1.5 rounded-lg bg-[#0d1628] hover:bg-[#14233c] text-slate-400 hover:text-white transition-colors"
                title="Reset timer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-2 text-[11px] text-slate-400 leading-relaxed">
            <p className="font-bold text-slate-300">Star Citizen 3.24+ Tip:</p>
            <p>
              Automated cargo loading takes ~0.5s per SCU with a nominal fee. You can save money and start flying sooner by using your handheld tractor beam or ship tractor beam to manually stack SCU containers onto your cargo grid.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
