import React, { useState } from 'react';
import { TelemetryBridgeState } from '../types';
import { DEFAULT_BRIDGE_WS_URL } from '../hooks/useTelemetryBridge';
import {
  Radio,
  X,
  CheckCircle2,
  AlertCircle,
  PlugZap,
  Unplug,
  RefreshCw,
} from 'lucide-react';

interface TelemetryBridgeModalProps {
  isOpen: boolean;
  onClose: () => void;
  bridgeState: TelemetryBridgeState;
  calibratedLegCount: number;
  onConnect: (url: string) => void;
  onDisconnect: () => void;
  onResetSessionEarnings: () => void;
}

export const TelemetryBridgeModal: React.FC<TelemetryBridgeModalProps> = ({
  isOpen,
  onClose,
  bridgeState,
  calibratedLegCount,
  onConnect,
  onDisconnect,
  onResetSessionEarnings,
}) => {
  const [urlInput, setUrlInput] = useState(bridgeState.url || DEFAULT_BRIDGE_WS_URL);

  if (!isOpen) return null;

  const isConnected = bridgeState.status === 'connected';
  const isActive = isConnected || bridgeState.status === 'connecting' || bridgeState.status === 'reconnecting';

  const handleToggleConnect = () => {
    if (isActive) {
      onDisconnect();
    } else {
      onConnect(urlInput.trim() || DEFAULT_BRIDGE_WS_URL);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="relative w-full max-w-lg bg-[#0b1322] border border-[#1e3455] rounded-2xl shadow-2xl p-6 text-slate-200 space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between pb-3 border-b border-[#182740]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-teal-300">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-scifi text-lg font-bold tracking-wider text-white">
                5.0 TELEMETRY BRIDGE
              </h2>
              <p className="text-[11px] font-mono text-slate-400">
                Optional local WebSocket feed · App works fully without it
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#16253d] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Feature summary (hauling-only) */}
        <div className="bg-[#070d18] border border-[#182842] rounded-xl p-3.5 space-y-1.5 text-[11px] font-mono text-slate-300">
          <div className="text-[10px] uppercase tracking-wider text-teal-400 font-bold mb-1">
            Hauling Fields Tracked (v1 Protocol)
          </div>
          <p>• <strong className="text-white">Location &amp; `/showlocation`</strong> — auto-updates current station/coords and re-sorts your route.</p>
          <p>• <strong className="text-white">Active Ship</strong> — syncs bay capacity &amp; cargo fit checks to the ship you&apos;re flying.</p>
          <p>• <strong className="text-white">Quantum Travel</strong> — shows live distance/ETA and caches real Gm legs.</p>
          <p>• <strong className="text-white">Tracked Contract</strong> — live objective progress, giver &amp; deadline countdown.</p>
          <p>• <strong className="text-white">aUEC Balance</strong> — tracks net hauling earnings for the current session.</p>
        </div>

        {/* Endpoint config */}
        <div>
          <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
            Local Bridge WebSocket URL
          </label>
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder={DEFAULT_BRIDGE_WS_URL}
            className="w-full bg-[#070c16] border border-[#1e314f] focus:border-teal-400 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none"
          />
          <p className="text-[10px] font-mono text-slate-500 mt-1">
            Your desktop bridge holds the SC Comms passphrase locally. The browser never receives it.
          </p>
        </div>

        {/* Status box */}
        <div className="p-3 rounded-xl bg-[#070d18] border border-[#182842] text-xs font-mono space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Status</span>
            {isConnected ? (
              <span className="flex items-center gap-1.5 text-emerald-300 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {bridgeState.bridgeConnectedToGame ? 'LIVE · IN-GAME' : 'BRIDGE OK · WAITING FOR SC'}
              </span>
            ) : bridgeState.status === 'reconnecting' || bridgeState.status === 'connecting' ? (
              <span className="flex items-center gap-1.5 text-amber-300 font-bold">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                {bridgeState.status.toUpperCase()}
              </span>
            ) : bridgeState.status === 'error' ? (
              <span className="flex items-center gap-1.5 text-rose-300 font-bold">
                <AlertCircle className="w-3.5 h-3.5" />
                ERROR
              </span>
            ) : (
              <span className="text-slate-400 font-bold">OFF (MANUAL / OCR MODE)</span>
            )}
          </div>

          {bridgeState.errorMessage && (
            <p className="text-[10px] text-amber-300/90 leading-snug">
              {bridgeState.errorMessage}
            </p>
          )}

          {isConnected && (
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#15243b] text-[11px]">
              <div>
                <span className="text-[9px] text-slate-500 block uppercase">Location</span>
                <span className="text-teal-300 font-bold truncate block">
                  {bridgeState.currentLocation || '—'}
                </span>
              </div>
              <div>
                <span className="text-[9px] text-slate-500 block uppercase">Ship</span>
                <span className="text-slate-200 font-bold truncate block">
                  {bridgeState.activeShipName || '—'}
                </span>
              </div>
              <div>
                <span className="text-[9px] text-slate-500 block uppercase">Session aUEC</span>
                <div className="flex items-center gap-2">
                  <span className="text-amber-300 font-bold">
                    {bridgeState.sessionUecDelta !== undefined
                      ? `${bridgeState.sessionUecDelta >= 0 ? '+' : ''}${bridgeState.sessionUecDelta.toLocaleString()}`
                      : '—'}
                  </span>
                  {bridgeState.uecBalance !== undefined && (
                    <button
                      type="button"
                      onClick={onResetSessionEarnings}
                      className="text-[9px] text-slate-400 hover:text-white underline cursor-pointer"
                    >
                      reset
                    </button>
                  )}
                </div>
              </div>
              <div>
                <span className="text-[9px] text-slate-500 block uppercase">Calibrated Legs</span>
                <span className="text-purple-300 font-bold">{calibratedLegCount} cached</span>
              </div>
              <div className="col-span-2 pt-2 border-t border-[#15243b]">
                <span className="text-[9px] text-slate-500 block uppercase">Tracked Contract (Telemetry)</span>
                {bridgeState.trackedContract ? (
                  <div className="mt-1 space-y-0.5 text-[10px]">
                    <div className="text-teal-200 font-bold truncate">
                      {bridgeState.trackedContract.title || bridgeState.trackedContract.contractId || 'Untitled contract'}
                    </div>
                    <div className="text-slate-400 flex flex-wrap items-center gap-x-2">
                      {bridgeState.trackedContract.giverName && (
                        <span>{bridgeState.trackedContract.giverName}</span>
                      )}
                      {typeof bridgeState.trackedContract.objectivesTotal === 'number' &&
                        bridgeState.trackedContract.objectivesTotal > 0 && (
                          <span className="text-cyan-300">
                            Obj {bridgeState.trackedContract.objectivesCompleted ?? 0}/{bridgeState.trackedContract.objectivesTotal}
                          </span>
                        )}
                      {bridgeState.trackedContract.revision > 0 && (
                        <span className="text-slate-500">rev {bridgeState.trackedContract.revision}</span>
                      )}
                    </div>
                    {bridgeState.trackedContract.currentObjectiveText && (
                      <div className="text-slate-300 truncate" title={bridgeState.trackedContract.currentObjectiveText}>
                        {bridgeState.trackedContract.currentObjectiveText}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-[10px] text-slate-500">No active trackedContract frame received yet</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#111e33] hover:bg-[#182a46] border border-[#213657] text-slate-300 font-mono text-xs font-bold cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleToggleConnect}
            className={`px-4 py-2 rounded-xl font-mono text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
              isActive
                ? 'bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200'
                : 'bg-teal-500 hover:bg-teal-400 text-slate-950'
            }`}
          >
            {isActive ? <Unplug className="w-3.5 h-3.5" /> : <PlugZap className="w-3.5 h-3.5" />}
            <span>{isActive ? 'Disconnect Bridge' : 'Connect Bridge'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
