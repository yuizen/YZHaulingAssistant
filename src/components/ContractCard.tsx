import React from 'react';
import { HaulingContract, ContainerBox } from '../types';
import { formatAuec } from '../utils/cargoMath';
import { getCargoElevatorType } from '../data/commoditiesData';
import { Rocket, Edit3, Trash2, CheckCircle2, RotateCcw, MapPin, Check, ArrowRight, Compass, Layers } from 'lucide-react';

interface ContractCardProps {
  contract: HaulingContract;
  onToggleBox: (contractId: string, boxId: string) => void;
  onToggleLocationStop?: (contractId: string, stopId: string) => void;
  onCollectAll: (contractId: string) => void;
  onResetBoxes: (contractId: string) => void;
  onToggleTruck: (contractId: string) => void;
  onPlotOnNavMap?: (contract: HaulingContract) => void;
  onCompleteContract?: (contractId: string) => void;
  onEdit: (contract: HaulingContract) => void;
  onDelete: (contractId: string) => void;
}

export const ContractCard: React.FC<ContractCardProps> = React.memo(({
  contract,
  onToggleBox,
  onToggleLocationStop,
  onCollectAll,
  onResetBoxes,
  onToggleTruck,
  onPlotOnNavMap,
  onCompleteContract,
  onEdit,
  onDelete,
}) => {
  const totalSCU = contract.payloads.reduce((sum, p) => sum + p.qtySCU, 0);
  const auecPerSCU = totalSCU > 0 ? Math.round(contract.payout / totalSCU) : 0;

  const collectedCount = contract.containers.filter((b) => b.collected).length;
  const totalBoxes = contract.containers.length;

  // Primary payload summary
  const primaryPayload = contract.payloads[0];
  const commodityName = primaryPayload?.commodity || 'Cargo';

  const pickups = primaryPayload?.pickups && primaryPayload.pickups.length > 0
    ? primaryPayload.pickups
    : primaryPayload?.origin
    ? [{ id: 'legacy-pickup', location: primaryPayload.origin, scu: totalSCU, completed: collectedCount >= totalBoxes && totalBoxes > 0, commodity: commodityName }]
    : [];

  const destinations = primaryPayload?.destinations && primaryPayload.destinations.length > 0
    ? primaryPayload.destinations
    : primaryPayload?.destination
    ? [{ id: 'legacy-destination', location: primaryPayload.destination, scu: totalSCU, completed: contract.status === 'completed', commodity: commodityName }]
    : [];

  // Split calculations
  const collectedSCU = pickups.filter((p) => p.completed).reduce((s, p) => s + p.scu, 0);
  const deliveredSCU = destinations.filter((d) => d.completed).reduce((s, d) => s + d.scu, 0);
  const toCollectSCU = Math.max(0, totalSCU - collectedSCU);
  const inHoldSCU = Math.max(0, collectedSCU - deliveredSCU);

  const allPickupsDone = pickups.length === 0 ? (collectedCount >= totalBoxes && totalBoxes > 0) : pickups.every((p) => p.completed);
  const allDestsDone = destinations.length > 0 && destinations.every((d) => d.completed);
  const isDone = contract.status === 'completed' || (allPickupsDone && allDestsDone);
  const totalOps = totalSCU * 2;
  const currentOps = collectedSCU + deliveredSCU;
  const rawProgress = totalOps > 0 ? Math.floor((currentOps / totalOps) * 100) : 0;
  const progressPercent = isDone ? 100 : Math.min(99, rawProgress);

  return (
    <div className="bg-[#09101d] border border-[#16253c] hover:border-[#1e3455] rounded-2xl p-5 md:p-6 transition-all duration-200 shadow-lg space-y-5">
      {/* 1. Header: Title, Payout, and Utility Controls */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#14233a]">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-scifi text-lg font-bold text-white tracking-wide">
              {contract.name}
            </h3>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase tracking-wider ${
                isDone
                  ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800/50'
                  : contract.status === 'in_transit' || inHoldSCU > 0
                  ? 'bg-teal-950/70 text-teal-300 border border-teal-800/50'
                  : 'bg-slate-900 text-slate-400 border border-slate-700/60'
              }`}
            >
              {contract.status === 'completed'
                ? 'COMPLETED'
                : isDone
                ? 'READY TO COMPLETE'
                : inHoldSCU > 0
                ? 'IN TRANSIT'
                : 'READY'}
            </span>
          </div>

          {/* Clean Unboxed Metadata */}
          <div className="flex items-center gap-2 text-xs font-mono text-slate-400 flex-wrap">
            <span className="text-teal-300 font-bold">{totalSCU} SCU {commodityName}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>{formatAuec(auecPerSCU)} aUEC/SCU</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>max {contract.maxBox} SCU crate</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-slate-300 font-medium">{contract.system || 'Pyro'}</span>
          </div>
        </div>

        {/* Payout & Quiet Top-Right Utility Actions */}
        <div className="flex items-center sm:items-end justify-between sm:justify-start gap-4 shrink-0">
          <div className="text-left sm:text-right">
            <div className="text-2xl font-bold font-mono text-[#f6b245] tabular-nums tracking-tight">
              {formatAuec(contract.payout)} <span className="text-xs font-normal text-amber-400/80">aUEC</span>
            </div>
            <div className="text-[10px] uppercase font-mono text-slate-500 tracking-wider">
              Contract Reward
            </div>
          </div>

          <div className="flex items-center gap-1 bg-[#060b14] border border-[#14233a] rounded-xl p-1 shrink-0">
            <button
              onClick={() => onResetBoxes(contract.id)}
              title="Reset Cargo & SCU Crates"
              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-[#101b2c] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={() => onEdit(contract)}
              title="Edit Contract Parameters"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#101b2c] transition-colors cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => onDelete(contract.id)}
              title="Delete Contract"
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 2. Unified Flight Leg Stepper: Replaces 3 Duplicate Blocks With One Intuitive Route */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Flight Route & Cargo Flow
          </span>
          <span className="text-teal-300 font-bold tabular-nums">
            {progressPercent}% Complete ({collectedSCU}/{totalSCU} SCU in hold)
          </span>
        </div>

        {/* Unified Flight Route & Cargo Flow Stepper: All Stops Evenly Proportioned */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-stretch">
          {/* Pickups Sequence */}
          {pickups.map((p, idx) => {
            const isDoneStop = p.completed;
            const elevator = getCargoElevatorType(p.location);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onToggleLocationStop && onToggleLocationStop(contract.id, p.id)}
                className={`p-3 rounded-xl border text-left font-mono transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                  isDoneStop
                    ? 'bg-[#092222] border-teal-500/60 text-teal-200 shadow-sm'
                    : 'bg-[#070d18] border-[#16253c] hover:border-teal-500/40 text-slate-300'
                }`}
                title="Click to toggle pickup completion"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                        isDoneStop
                          ? 'bg-teal-400 text-[#05171a]'
                          : 'border border-teal-500/50 text-teal-300'
                      }`}
                    >
                      {isDoneStop ? '✓' : idx + 1}
                    </span>
                    <span className="text-[10px] uppercase font-bold text-teal-400 tracking-wider">
                      PICKUP {pickups.length > 1 ? `#${idx + 1}` : ''}
                    </span>
                  </div>
                  <span className={`text-xs font-bold font-mono ${isDoneStop ? 'text-teal-300' : 'text-teal-400'}`}>
                    {p.scu} SCU
                  </span>
                </div>

                <div>
                  <div className="text-xs font-bold text-white leading-snug">
                    {p.location}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1 text-[10px] text-slate-400">
                    <span
                      className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${
                        elevator === 'external' ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40' : 'bg-amber-950/60 text-amber-400 border border-amber-800/40'
                      }`}
                    >
                      {elevator === 'external' ? 'EXT ELEVATOR' : 'HANGAR ONLY'}
                    </span>
                    <span>· {isDoneStop ? 'Loaded' : 'Pending'}</span>
                  </div>
                </div>
              </button>
            );
          })}

          {/* Destinations Sequence */}
          {destinations.map((d, dIdx) => {
            const isDoneStop = d.completed;
            const elevator = getCargoElevatorType(d.location);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => onToggleLocationStop && onToggleLocationStop(contract.id, d.id)}
                className={`p-3 rounded-xl border text-left font-mono transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                  isDoneStop
                    ? 'bg-[#1c142e] border-purple-500/60 text-purple-200 shadow-sm'
                    : 'bg-[#070d18] border-[#16253c] hover:border-purple-500/40 text-slate-300'
                }`}
                title="Click to toggle delivery completion"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                        isDoneStop
                          ? 'bg-purple-400 text-[#090b14]'
                          : 'border border-purple-500/50 text-purple-300'
                      }`}
                    >
                      {isDoneStop ? '✓' : '⤓'}
                    </span>
                    <span className="text-[10px] uppercase font-bold text-purple-400 tracking-wider">
                      DELIVERY {destinations.length > 1 ? `#${dIdx + 1}` : 'DESTINATION'}
                    </span>
                  </div>
                  <span className={`text-xs font-bold font-mono ${isDoneStop ? 'text-purple-300' : 'text-purple-400'}`}>
                    {d.scu} SCU
                  </span>
                </div>

                <div>
                  <div className="text-xs font-bold text-white leading-snug">
                    {d.location}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1 text-[10px] text-slate-400">
                    <span
                      className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${
                        elevator === 'external' ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40' : 'bg-amber-950/60 text-amber-400 border border-amber-800/40'
                      }`}
                    >
                      {elevator === 'external' ? 'EXT ELEVATOR' : 'HANGAR ONLY'}
                    </span>
                    <span>· {isDoneStop ? 'Delivered' : inHoldSCU > 0 ? `${inHoldSCU} SCU in hold` : 'Awaiting cargo'}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Quiet Hairline Progress Bar */}
        <div className="w-full bg-[#060b14] h-1.5 rounded-full overflow-hidden border border-[#14233a]">
          <div
            className={`h-full transition-all duration-300 ${
              isDone
                ? 'bg-teal-400'
                : 'bg-gradient-to-r from-teal-400 to-purple-400'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* 3. Spacious Cargo Grid: Comfortable 32px Touch Targets with Direct Actions */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>
            Cargo Hold: <strong className="text-white font-bold">{collectedCount}</strong>/{totalBoxes} crates loaded · tap crates or station above
          </span>

          <div className="flex items-center gap-2">
            {collectedCount > 0 ? (
              <button
                type="button"
                onClick={() => onResetBoxes(contract.id)}
                className="text-[10px] font-mono text-slate-400 hover:text-amber-300 underline cursor-pointer"
              >
                Reset Crates
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onCollectAll(contract.id)}
                className="text-[10px] font-mono text-teal-300 hover:text-white underline cursor-pointer"
              >
                Collect All Crates
              </button>
            )}
          </div>
        </div>

        {/* Visual Crate Grid (Touch-friendly 30px tiles with comfortable spacing) */}
        <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto pr-1">
          {contract.containers.map((crate: ContainerBox) => {
            const isChecked = crate.collected;
            return (
              <button
                key={crate.id}
                onClick={() => onToggleBox(contract.id, crate.id)}
                title={`SCU Crate: ${crate.size} SCU (${isChecked ? 'Loaded in hold' : 'Pending loading'})`}
                className={`min-w-8 h-8 px-2 rounded-lg text-xs font-mono font-bold flex items-center justify-center transition-all cursor-pointer ${
                  isChecked
                    ? 'bg-teal-500/25 text-teal-200 border border-teal-500/60 hover:bg-teal-500/35'
                    : 'bg-[#060b14] border border-[#16253c] text-slate-400 hover:border-slate-500 hover:text-white'
                }`}
              >
                {crate.size}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Action Footer: 2 Clean Primary Controls (No Clutter) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#14233a]">
        <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
          {isDone ? (
            <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>All Shipments Delivered</span>
            </span>
          ) : inHoldSCU > 0 ? (
            <span className="text-purple-300 font-medium">
              Ready for delivery: {inHoldSCU} SCU in hold
            </span>
          ) : (
            <span className="text-slate-400">
              Ready for pickup: {toCollectSCU} SCU pending
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {/* Add / Remove from Ship */}
          <button
            onClick={() => onToggleTruck(contract.id)}
            className={`px-4 py-2 rounded-xl text-xs font-mono font-bold flex items-center gap-2 transition-all cursor-pointer ${
              contract.inTruck
                ? 'bg-teal-500/20 text-teal-300 border border-teal-500/50 hover:bg-teal-500/30'
                : 'bg-[#0e1728] text-slate-300 hover:text-white hover:bg-[#14223a] border border-[#1d2f4d]'
            }`}
          >
            <Rocket className="w-4 h-4 text-teal-400" />
            <span>{contract.inTruck ? '✓ IN SHIP' : '+ ADD TO SHIP'}</span>
          </button>

          {/* Plot on Starmap */}
          {onPlotOnNavMap && (
            <button
              onClick={() => {
                if (!contract.inTruck) {
                  onToggleTruck(contract.id);
                }
                onPlotOnNavMap(contract);
              }}
              className="px-4 py-2 rounded-xl text-xs font-mono font-bold bg-[#141b30] hover:bg-[#1a233e] text-purple-200 hover:text-white border border-purple-500/40 flex items-center gap-2 transition-all cursor-pointer"
              title="Optimize route on 3D starmap"
            >
              <Compass className="w-4 h-4 text-purple-400" />
              <span>PLOT ON NAV MAP</span>
            </button>
          )}
          {/* Complete Contract (when all pickups & deliveries are checked) */}
          {isDone && contract.status !== 'completed' && onCompleteContract && (
            <button
              onClick={() => onCompleteContract(contract.id)}
              className="px-4 py-2 rounded-xl text-xs font-mono font-bold bg-emerald-500 hover:bg-emerald-400 text-[#051a14] border border-emerald-300/60 flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-emerald-500/20"
              title="Finalize contract, move to History, and clear from Ship & Nav Map"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>COMPLETE CONTRACT</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

ContractCard.displayName = 'ContractCard';

