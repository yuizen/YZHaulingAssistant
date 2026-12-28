import React from 'react';
import { HaulingContract, ContainerBox } from '../types';
import {
  formatAuec,
  getContainerCountsFromBoxes,
  getContainerSizeCounts,
  getSortedSizeCountEntries,
  getContractDeliverySummary,
} from '../utils/cargoMath';
import { getCargoElevatorType, getCargoElevatorLabel, getCargoElevatorTooltip } from '../data/commoditiesData';
import { getContractShortId } from '../utils/contractFusion';
import { Rocket, Edit3, Trash2, CheckCircle2, RotateCcw, Compass, Box, ChevronDown, ChevronUp } from 'lucide-react';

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
  const [showCrates, setShowCrates] = React.useState(false);
  const {
    totalSCU,
    auecPerSCU,
    collectedCount,
    totalBoxes,
    commodityName,
    pickups,
    destinations,
    collectedSCU,
    deliveredSCU,
    pendingDeliverySCU,
    toCollectSCU,
    inHoldSCU,
    deliveryState,
    deliveredSizeEntries,
    pendingSizeEntries,
    isDone,
    progressPercent,
    contractSizeCounts,
  } = React.useMemo(() => {
    const _totalSCU = contract.payloads.reduce((sum, p) => sum + p.qtySCU, 0);
    const _auecPerSCU = _totalSCU > 0 ? Math.round(contract.payout / _totalSCU) : 0;

    const _collectedCount = contract.containers.filter((b) => b.collected).length;
    const _totalBoxes = contract.containers.length;

    const primaryPayload = contract.payloads[0];
    const _commodityName = primaryPayload?.commodity || 'Cargo';

    const _pickups =
      primaryPayload?.pickups && primaryPayload.pickups.length > 0
        ? primaryPayload.pickups
        : primaryPayload?.origin
        ? [{ id: 'legacy-pickup', location: primaryPayload.origin, scu: _totalSCU, completed: _collectedCount >= _totalBoxes && _totalBoxes > 0, commodity: _commodityName }]
        : [];

    const _destinations =
      primaryPayload?.destinations && primaryPayload.destinations.length > 0
        ? primaryPayload.destinations
        : primaryPayload?.destination
        ? [{ id: 'legacy-destination', location: primaryPayload.destination, scu: _totalSCU, completed: contract.status === 'completed', commodity: _commodityName }]
        : [];

    const summary = getContractDeliverySummary(contract);
    const _collectedSCU = summary.collectedSCU;
    const _deliveredSCU = summary.deliveredSCU;

    const allPickupsDone =
      _pickups.length === 0 ? (_collectedCount >= _totalBoxes && _totalBoxes > 0) : _pickups.every((p) => p.completed);
    const allDestsDone = _destinations.length > 0 && _destinations.every((d) => d.completed);
    const _isDone = contract.status === 'completed' || (allPickupsDone && allDestsDone);
    const totalOps = _totalSCU * 2;
    const currentOps = _collectedSCU + _deliveredSCU;
    const rawProgress = totalOps > 0 ? Math.floor((currentOps / totalOps) * 100) : 0;
    const _progressPercent = _isDone ? 100 : Math.min(99, rawProgress);

    const _contractSizeCounts = getSortedSizeCountEntries(
      contract.containers && contract.containers.length > 0
        ? getContainerCountsFromBoxes(contract.containers)
        : getContainerSizeCounts(_totalSCU, contract.maxBox || 32)
    );

    return {
      totalSCU: _totalSCU,
      auecPerSCU: _auecPerSCU,
      collectedCount: _collectedCount,
      totalBoxes: _totalBoxes,
      commodityName: _commodityName,
      pickups: _pickups,
      destinations: _destinations,
      collectedSCU: _collectedSCU,
      deliveredSCU: _deliveredSCU,
      pendingDeliverySCU: summary.pendingDeliverySCU,
      toCollectSCU: summary.toCollectSCU,
      inHoldSCU: summary.inHoldSCU,
      deliveryState: summary.deliveryState,
      deliveredSizeEntries: getSortedSizeCountEntries(summary.deliveredSizeCounts),
      pendingSizeEntries: getSortedSizeCountEntries(summary.pendingSizeCounts),
      isDone: _isDone,
      progressPercent: _progressPercent,
      contractSizeCounts: _contractSizeCounts,
    };
  }, [contract]);

  return (
    <div className="bg-[#191f26] border border-[#212831] hover:border-[#3b4654] rounded-2xl p-5 md:p-6 transition-all duration-200 shadow-lg space-y-5">
      {/* 1. Header: Title, Payout, and Utility Controls */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#212831]">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-scifi text-lg font-bold text-white tracking-wide flex items-center gap-2 flex-wrap">
              <span>{contract.name}</span>
              <span
                title={`Contract ID: ${contract.telemetryContractId || contract.gameLogMissionId || contract.id}`}
                className="text-[10px] font-mono font-semibold text-slate-400 bg-[#191f26] border border-[#2c3540] px-1.5 py-0.5 rounded tracking-wider"
              >
                #{getContractShortId(contract)}
              </span>
            </h3>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase tracking-wider ${
                isDone
                  ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800/50'
                  : contract.status === 'in_transit' || inHoldSCU > 0 || deliveredSCU > 0
                  ? 'bg-teal-950/70 text-teal-300 border border-teal-800/50'
                  : 'bg-slate-900 text-slate-400 border border-slate-700/60'
              }`}
            >
              {contract.status === 'completed'
                ? 'COMPLETED'
                : isDone
                ? 'READY TO COMPLETE'
                : inHoldSCU > 0 || deliveredSCU > 0
                ? 'IN TRANSIT'
                : 'READY'}
            </span>
            {deliveryState !== 'none' && (
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase tracking-wider ${
                  deliveryState === 'full'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                }`}
              >
                {deliveryState === 'full' ? 'FULLY DELIVERED' : 'PARTIALLY DELIVERED'}
              </span>
            )}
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

          {/* All SCU Container Size Breakdown Pills */}
          {contractSizeCounts.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 flex items-center gap-1 mr-0.5">
                <Box className="w-3 h-3 text-teal-400/80" />
                <span>Crates:</span>
              </span>
              {contractSizeCounts.map(({ size, count }) => (
                <span
                  key={size}
                  className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#191f26] text-teal-200 border border-[#2c3540] tabular-nums"
                >
                  {count} pcs × {size} SCU
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Payout & Quiet Top-Right Utility Actions */}
        <div className="flex items-center sm:items-end justify-between sm:justify-start gap-4 shrink-0">
          <div className="text-left sm:text-right">
            <div className="text-2xl font-bold font-mono text-[#d98a2b] tabular-nums tracking-tight">
              {formatAuec(contract.payout)} <span className="text-xs font-normal text-amber-400/80">aUEC</span>
            </div>
            <div className="text-[10px] uppercase font-mono text-slate-500 tracking-wider">
              Contract Reward
            </div>
          </div>

          <div className="flex items-center gap-1 bg-[#151a20] border border-[#212831] rounded-xl p-1 shrink-0">
            <button
              onClick={() => onResetBoxes(contract.id)}
              title="Reset Cargo & SCU Crates"
              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-[#212831] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={() => onEdit(contract)}
              title="Edit Contract Parameters"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#212831] transition-colors cursor-pointer"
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
                    ? 'bg-[#1c2630] border-teal-500/60 text-teal-200 shadow-sm'
                    : 'bg-[#151a20] border-[#212831] hover:border-teal-500/40 text-slate-300'
                }`}
                title="Click to toggle pickup completion"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                        isDoneStop
                          ? 'bg-teal-400 text-[#12161b]'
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
                  <div className="flex items-center gap-1.5 mt-1 text-[10px] text-slate-400 flex-wrap">
                    <span
                      title={getCargoElevatorTooltip(elevator)}
                      className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase whitespace-nowrap ${
                        elevator === 'external' ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40' : 'bg-amber-950/60 text-amber-400 border border-amber-800/40'
                      }`}
                    >
                      {getCargoElevatorLabel(elevator, 'compact')}
                    </span>
                    <span>· {isDoneStop ? 'Loaded' : 'Pending'}</span>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap mt-1.5">
                    {getSortedSizeCountEntries(
                      getContainerSizeCounts(
                        p.scu,
                        contract.maxBox || 32,
                        pickups.length === 1 ? contract.containers : undefined
                      )
                    ).map(({ size, count }) => (
                      <span
                        key={size}
                        className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-teal-950/70 text-teal-300 border border-teal-800/50"
                      >
                        {count}× {size} SCU
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            );
          })}

          {/* Destinations Sequence */}
          {destinations.map((d, dIdx) => {
            const isDoneStop = d.completed;
            const destDelivered = d.completed ? d.scu : Math.min(d.scu, d.deliveredScu || 0);
            const destPending = Math.max(0, d.scu - destDelivered);
            const isPartialStop = !isDoneStop && destDelivered > 0;
            const elevator = getCargoElevatorType(d.location);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => onToggleLocationStop && onToggleLocationStop(contract.id, d.id)}
                className={`p-3 rounded-xl border text-left font-mono transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                  isDoneStop
                    ? 'bg-[#2a2117] border-purple-500/60 text-purple-200 shadow-sm'
                    : isPartialStop
                    ? 'bg-[#261d12] border-amber-500/60 text-amber-200 shadow-sm'
                    : 'bg-[#151a20] border-[#212831] hover:border-purple-500/40 text-slate-300'
                }`}
                title="Click to toggle delivery completion"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                        isDoneStop
                          ? 'bg-purple-400 text-[#12161b]'
                          : isPartialStop
                          ? 'bg-amber-400 text-[#12161b]'
                          : 'border border-purple-500/50 text-purple-300'
                      }`}
                    >
                      {isDoneStop ? '✓' : isPartialStop ? '◐' : '⤓'}
                    </span>
                    <span className={`text-[10px] uppercase font-bold tracking-wider ${isPartialStop ? 'text-amber-400' : 'text-purple-400'}`}>
                      DELIVERY {destinations.length > 1 ? `#${dIdx + 1}` : 'DESTINATION'}
                    </span>
                  </div>
                  <span className={`text-xs font-bold font-mono ${isDoneStop ? 'text-purple-300' : isPartialStop ? 'text-amber-300' : 'text-purple-400'}`}>
                    {d.scu} SCU
                  </span>
                </div>

                <div>
                  <div className="text-xs font-bold text-white leading-snug">
                    {d.location}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1 text-[10px] text-slate-400 flex-wrap">
                    <span
                      title={getCargoElevatorTooltip(elevator)}
                      className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase whitespace-nowrap ${
                        elevator === 'external' ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40' : 'bg-amber-950/60 text-amber-400 border border-amber-800/40'
                      }`}
                    >
                      {getCargoElevatorLabel(elevator, 'compact')}
                    </span>
                    <span>
                      ·{' '}
                      {isDoneStop
                        ? 'Fully Delivered'
                        : isPartialStop
                        ? `Partially Delivered (${destDelivered}/${d.scu} SCU · ${destPending} pending)`
                        : inHoldSCU > 0
                        ? `${inHoldSCU} SCU in hold`
                        : 'Awaiting cargo'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap mt-1.5">
                    {getSortedSizeCountEntries(
                      getContainerSizeCounts(
                        d.scu,
                        contract.maxBox || 32,
                        destinations.length === 1 ? contract.containers : undefined
                      )
                    ).map(({ size, count }) => (
                      <span
                        key={size}
                        className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-purple-950/70 text-purple-300 border border-purple-800/50"
                      >
                        {count}× {size} SCU
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Delivery Status Breakdown Panel (Partially or Fully Delivered + SCU & Crate Sizes) */}
        {deliveryState !== 'none' && (
          <div
            className={`p-3 rounded-xl border text-xs font-mono space-y-2 ${
              deliveryState === 'full'
                ? 'bg-emerald-950/20 border-emerald-700/50'
                : 'bg-amber-950/20 border-amber-600/50'
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                  deliveryState === 'full'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                }`}
              >
                {deliveryState === 'full' ? 'Fully Delivered' : 'Partially Delivered'}
              </span>
              <span className="text-[11px] font-bold text-slate-200 tabular-nums">
                {deliveredSCU} / {totalSCU} SCU Delivered
                {pendingDeliverySCU > 0 ? ` · ${pendingDeliverySCU} SCU Pending` : ''}
              </span>
            </div>

            {deliveredSizeEntries.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase text-emerald-400 mr-0.5">
                  Delivered ({deliveredSCU} SCU):
                </span>
                {deliveredSizeEntries.map(({ size, count }) => (
                  <span
                    key={`card-del-${size}`}
                    className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-950/70 text-emerald-200 border border-emerald-700/50 tabular-nums"
                  >
                    {count} pcs × {size} SCU
                  </span>
                ))}
              </div>
            )}

            {pendingDeliverySCU > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase text-amber-400 mr-0.5">
                  Pending ({pendingDeliverySCU} SCU
                  {toCollectSCU > 0 ? ` · ${toCollectSCU} to collect` : ''}
                  {inHoldSCU > 0 ? ` · ${inHoldSCU} in hold` : ''}):
                </span>
                {pendingSizeEntries.map(({ size, count }) => (
                  <span
                    key={`card-pen-${size}`}
                    className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-950/70 text-amber-200 border border-amber-700/50 tabular-nums"
                  >
                    {count} pcs × {size} SCU
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Quiet Hairline Progress Bar */}
        <div className="w-full bg-[#151a20] h-1.5 rounded-full overflow-hidden border border-[#212831]">
          <div
            className={`h-full transition-all duration-300 ${
              isDone ? 'bg-[#3ba878]' : 'bg-[#5b9bd5]'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* 3. Collapsible Crate Checklist (collapsed by default to keep cards clean) */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
          <button
            type="button"
            onClick={() => setShowCrates((prev) => !prev)}
            aria-expanded={showCrates}
            className="flex items-center gap-1.5 hover:text-slate-200 transition-colors cursor-pointer"
          >
            {showCrates ? (
              <ChevronUp className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            )}
            <span>
              Crate Checklist: <strong className="text-white font-bold tabular-nums">{collectedCount}/{totalBoxes}</strong> loaded
            </span>
            <span className="text-[10px] text-teal-400/90 hidden sm:inline">
              {showCrates ? 'Hide' : 'Show crates'}
            </span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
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

        {/* Visual Crate Grid (rendered only when expanded) */}
        {showCrates && (
          <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto pr-1 pt-0.5">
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
                      : 'bg-[#151a20] border border-[#212831] text-slate-400 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  {crate.size}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Action Footer: 2 Clean Primary Controls (No Clutter) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#212831]">
        <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
          {isDone ? (
            <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Fully Delivered ({deliveredSCU} SCU)</span>
            </span>
          ) : deliveryState === 'partial' ? (
            <span className="text-amber-300 font-medium">
              Partially Delivered: {deliveredSCU} SCU delivered · {pendingDeliverySCU} SCU pending
              {inHoldSCU > 0 ? ` (${inHoldSCU} SCU in hold)` : toCollectSCU > 0 ? ` (${toCollectSCU} SCU to collect)` : ''}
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
                : 'bg-[#191f26] text-slate-300 hover:text-white hover:bg-[#212831] border border-[#2c3540]'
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
              className="px-4 py-2 rounded-xl text-xs font-mono font-bold bg-[#212831] hover:bg-[#29323d] text-purple-200 hover:text-white border border-purple-500/40 flex items-center gap-2 transition-all cursor-pointer"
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
              className="px-4 py-2 rounded-xl text-xs font-mono font-bold bg-emerald-500 hover:bg-emerald-400 text-[#15251f] border border-emerald-300/60 flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-emerald-500/20"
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

