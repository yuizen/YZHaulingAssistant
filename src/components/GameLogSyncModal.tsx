import React, { useRef } from 'react';
import { GameLogDraft, GameLogTelemetryState } from '../types';
import {
  Activity,
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderOpen,
  Layers,
  MapPin,
  Plus,
  Radio,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';

interface GameLogSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLiveApiSupported: boolean;
  liveBlockReason?: 'iframe' | 'browser' | null;
  telemetry: GameLogTelemetryState;
  availableDrafts: GameLogDraft[];
  onConnectLive: () => Promise<{ ok: boolean; reason?: string }>;
  onLoadSnapshot: (file: File) => Promise<{ ok: boolean; draftCount: number }>;
  onDisconnect: () => void;
  onSelectDraftToAdd: (draft: GameLogDraft) => void;
}

export const GameLogSyncModal: React.FC<GameLogSyncModalProps> = ({
  isOpen,
  onClose,
  isLiveApiSupported,
  liveBlockReason,
  telemetry,
  availableDrafts,
  onConnectLive,
  onLoadSnapshot,
  onDisconnect,
  onSelectDraftToAdd,
}) => {
  const snapshotInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const isLive = telemetry.status === 'live';
  const isSnapshot = telemetry.status === 'snapshot';
  const isConnected = isLive || isSnapshot;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-xl bg-[#191f26] border border-[#2c3540] rounded-2xl shadow-2xl p-5 sm:p-6 text-slate-200 my-8 space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#2c3540]">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Radio
                className={`w-4 h-4 ${
                  isLive
                    ? 'text-emerald-400 animate-pulse'
                    : isSnapshot
                    ? 'text-sky-400'
                    : 'text-teal-400'
                }`}
              />
              <h2 className="font-scifi text-lg font-bold tracking-wider text-white uppercase">
                OPTIONAL GAME.LOG LIVE SYNC
              </h2>
            </div>
            <p className="text-[11px] font-mono text-slate-400">
              READ-ONLY LOCAL INTEGRATION · STARCITIZEN/LIVE/GAME.LOG
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#212831] transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Feature Overview */}
        <div className="bg-[#151a20] border border-[#2c3540] rounded-xl p-4 space-y-2.5 text-xs font-mono">
          <div className="text-[11px] uppercase tracking-wider text-teal-400 font-bold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>What Allowing Browser Game.log Read Unlocks</span>
          </div>

          <ul className="space-y-2 text-[11px] text-slate-300 leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-white">Auto-Prompt Accepted Contracts:</strong> When you accept a hauling contract in-game, a banner asks to add it—opening <strong className="text-teal-300">Add Contract</strong> pre-filled with mission name, commodity, SCU &amp; known stations so you only add missing details (aUEC payout, Max SCU crate).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Layers className="w-3.5 h-3.5 text-teal-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-white">OCR Cross-Check Protection:</strong> Uploading or pasting a mobiGlas screenshot keeps verified <code className="text-teal-300">Game.log</code> fields locked and only fills missing details from OCR.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-white">Shard &amp; Station Telemetry:</strong> Shows active shard, star system, last station inventory check, and freight elevator state.
              </span>
            </li>
          </ul>

          <div className="pt-2 border-t border-[#212831] flex items-center gap-2 text-[11px] text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong className="text-slate-200">100% Optional &amp; Local:</strong> Your log never leaves this browser. Clicking &quot;Not Now&quot; keeps all manual entry and OCR features working normally.
            </span>
          </div>
        </div>

        {/* Status / Availability Notice */}
        {!isLiveApiSupported && liveBlockReason && (
          <div className="px-3.5 py-2.5 rounded-xl bg-amber-950/35 border border-amber-500/40 text-[11px] font-mono text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span>
              {liveBlockReason === 'iframe'
                ? 'Live Game.log streaming is blocked inside embedded preview frames by browser security. Open in a standalone Chrome or Edge tab for Live streaming, or use Read Snapshot below.'
                : 'Live Game.log streaming requires Chrome or Edge (in Brave, enable brave://flags/#file-system-access-api). Read Snapshot still works here.'}
            </span>
            {liveBlockReason === 'iframe' && typeof window !== 'undefined' && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-bold text-[10px] inline-flex items-center gap-1 shrink-0 transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Open New Tab</span>
              </a>
            )}
          </div>
        )}

        {telemetry.errorMessage && (
          <div className="px-3.5 py-2.5 rounded-xl bg-amber-950/35 border border-amber-500/40 text-[11px] font-mono text-amber-200">
            {telemetry.errorMessage}
          </div>
        )}

        {/* Active Telemetry Card when Connected */}
        {isConnected && (
          <div className="bg-[#191f26] border border-emerald-500/30 rounded-xl p-3.5 space-y-2.5 font-mono text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-[11px] uppercase tracking-wider">
                <Activity className="w-3.5 h-3.5" />
                <span>
                  {isLive ? 'Live Tail Active' : 'Snapshot Loaded'} · {telemetry.fileName || 'Game.log'}
                </span>
              </div>
              {telemetry.buildVersion && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-[#191f26] border border-[#2c3540] text-slate-300">
                  {telemetry.buildVersion}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="bg-[#151a20] border border-[#212831] rounded-lg px-2.5 py-1.5">
                <span className="text-[9px] text-slate-500 uppercase block">Pilot</span>
                <span className="text-slate-100 truncate block">{telemetry.playerName || '—'}</span>
              </div>
              <div className="bg-[#151a20] border border-[#212831] rounded-lg px-2.5 py-1.5">
                <span className="text-[9px] text-slate-500 uppercase block">Shard</span>
                <span className="text-teal-300 truncate block" title={telemetry.shardId}>
                  {telemetry.shardId || '—'}
                </span>
              </div>
              <div className="bg-[#151a20] border border-[#212831] rounded-lg px-2.5 py-1.5">
                <span className="text-[9px] text-slate-500 uppercase block">System</span>
                <span className="text-amber-300 truncate block">{telemetry.currentSystem || '—'}</span>
              </div>
              <div className="bg-[#151a20] border border-[#212831] rounded-lg px-2.5 py-1.5">
                <span className="text-[9px] text-slate-500 uppercase block">Location</span>
                <span className="text-slate-100 truncate block" title={telemetry.currentLocation}>
                  {telemetry.currentLocation || '—'}
                </span>
              </div>
            </div>

            {telemetry.lastFreightEvent && (
              <div className="text-[10px] text-slate-400">
                Latest: <span className="text-teal-300">{telemetry.lastFreightEvent}</span>
              </div>
            )}
          </div>
        )}

        {/* Detected Contracts inside Attached Log */}
        {isConnected && availableDrafts.length > 0 && (
          <div className="bg-[#191f26] border border-[#2c3540] rounded-xl p-3.5 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-300 font-bold flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-teal-400" />
                <span>Detected in Log ({availableDrafts.length})</span>
              </span>
              <span className="text-[10px] font-normal text-slate-500">Click to pre-fill Add Contract</span>
            </div>
            <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
              {availableDrafts.map((draft) => (
                <div
                  key={draft.missionId}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#151a20] border border-[#212831] text-xs font-mono"
                >
                  <div className="min-w-0">
                    <div className="text-white font-semibold truncate">{draft.name}</div>
                    <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-x-2">
                      {draft.system && <span className="text-amber-300">{draft.system}</span>}
                      {draft.commodity && <span className="text-teal-300">{draft.commodity}</span>}
                      {draft.totalSCU ? <span>{draft.totalSCU} SCU</span> : <span>SCU pending</span>}
                      {draft.destinations.some((d) => d.location) && (
                        <span>
                          → {draft.destinations.filter((d) => d.location).map((d) => d.location).join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDraftToAdd(draft);
                      onClose();
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#12161b] font-bold text-[11px] flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#2c3540]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await onConnectLive();
              }}
              disabled={!isLiveApiSupported}
              title={
                isLiveApiSupported
                  ? 'Continuously stream Star Citizen Game.log updates every 2s'
                  : liveBlockReason === 'iframe'
                  ? 'Open app in a standalone Chrome/Edge tab to enable Live streaming'
                  : 'Requires Chrome/Edge top-level tab with File System Access API'
              }
              className={`px-3.5 py-2 rounded-xl font-mono font-bold text-xs flex items-center gap-1.5 transition-colors ${
                isLiveApiSupported
                  ? 'bg-teal-400 hover:bg-teal-300 text-[#12161b] cursor-pointer'
                  : 'bg-[#191f26] border border-[#2c3540] text-slate-500 cursor-not-allowed opacity-75'
              }`}
            >
              <FolderOpen className="w-4 h-4" />
              <span>{isLive ? 'Switch Game.log' : 'Enable Live Game.log'}</span>
            </button>

            <input
              ref={snapshotInputRef}
              type="file"
              accept=".log,.txt,text/plain"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void onLoadSnapshot(file);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => snapshotInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-[#212831] hover:bg-[#2c3540] border border-[#3b4654] text-slate-200 font-mono font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              title="One-time read of Game.log (works in all browsers)"
            >
              <Upload className="w-3.5 h-3.5 text-teal-400" />
              <span>Read Snapshot</span>
            </button>

            {isConnected && (
              <button
                type="button"
                onClick={onDisconnect}
                className="px-3 py-2 rounded-xl bg-red-950/35 hover:bg-red-950/60 border border-red-700/40 text-red-300 font-mono text-xs transition-colors cursor-pointer"
              >
                Disconnect
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-[#191f26] hover:bg-[#212831] border border-[#2c3540] text-slate-400 hover:text-white font-mono text-xs transition-colors cursor-pointer"
          >
            {isConnected ? 'Done' : 'Not Now'}
          </button>
        </div>
      </div>
    </div>
  );
};
