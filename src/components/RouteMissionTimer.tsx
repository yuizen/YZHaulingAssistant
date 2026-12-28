import React, { useState, useEffect, useCallback } from 'react';
import { Clock, Play, Pause, Square, RotateCcw } from 'lucide-react';
import { formatDurationHMS } from '../utils/cargoMath';

export const NAV_TIMER_STORAGE_KEY = 'yx_nav_timer_state_v2';

export interface NavTimerState {
  status: 'idle' | 'running' | 'paused' | 'stopped';
  accumulatedMs: number;
  segmentStartedAt: number | null;
  manualAction: 'paused' | 'stopped' | 'started' | null;
  startedEpochMs: number | null;
}

const DEFAULT_TIMER_STATE: NavTimerState = {
  status: 'idle',
  accumulatedMs: 0,
  segmentStartedAt: null,
  manualAction: null,
  startedEpochMs: null,
};

export function computeTimerElapsedMs(state: NavTimerState, now: number = Date.now()): number {
  if (state.status === 'running' && state.segmentStartedAt !== null) {
    return Math.max(0, state.accumulatedMs + Math.max(0, now - state.segmentStartedAt));
  }
  return Math.max(0, state.accumulatedMs);
}

export function loadNavTimerState(): NavTimerState {
  try {
    const raw = localStorage.getItem(NAV_TIMER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.status === 'string') {
        return {
          status: parsed.status,
          accumulatedMs: Number(parsed.accumulatedMs) || 0,
          segmentStartedAt: parsed.segmentStartedAt ? Number(parsed.segmentStartedAt) : null,
          manualAction: parsed.manualAction || null,
          startedEpochMs: parsed.startedEpochMs ? Number(parsed.startedEpochMs) : null,
        };
      }
    }
    // Migrate legacy v1 keys if present
    const legacyStart = localStorage.getItem('yx_nav_timer_start');
    const legacyEnd = localStorage.getItem('yx_nav_timer_end');
    if (legacyStart) {
      const startMs = Number(legacyStart);
      if (legacyEnd) {
        const endMs = Number(legacyEnd);
        return {
          status: 'stopped',
          accumulatedMs: Math.max(0, endMs - startMs),
          segmentStartedAt: null,
          manualAction: null,
          startedEpochMs: startMs,
        };
      }
      return {
        status: 'running',
        accumulatedMs: 0,
        segmentStartedAt: startMs,
        manualAction: null,
        startedEpochMs: startMs,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { ...DEFAULT_TIMER_STATE };
}

export function getStoredNavTimerElapsedSec(): number | undefined {
  const state = loadNavTimerState();
  if (state.status === 'idle' && state.accumulatedMs === 0) return undefined;
  return Math.max(1, Math.round(computeTimerElapsedMs(state) / 1000));
}

export function getStoredNavTimerStartIso(): string | undefined {
  const state = loadNavTimerState();
  if (state.startedEpochMs) {
    return new Date(state.startedEpochMs).toISOString();
  }
  return undefined;
}

export function resetStoredNavTimer(): void {
  try {
    localStorage.removeItem(NAV_TIMER_STORAGE_KEY);
    localStorage.removeItem('yx_nav_timer_start');
    localStorage.removeItem('yx_nav_timer_end');
  } catch {
    // Ignore storage errors
  }
}

interface RouteMissionTimerProps {
  hasAnyCompleted: boolean;
  isAllRouteCompleted: boolean;
  completedWaypointsCount: number;
  totalWaypointsCount: number;
  totalRouteGm: number;
  resetTrigger: number;
}

export const RouteMissionTimer: React.FC<RouteMissionTimerProps> = React.memo(({
  hasAnyCompleted,
  isAllRouteCompleted,
  completedWaypointsCount,
  totalWaypointsCount,
  totalRouteGm,
  resetTrigger,
}) => {
  const [timer, setTimer] = useState<NavTimerState>(loadNavTimerState);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const persistTimer = useCallback((next: NavTimerState) => {
    try {
      localStorage.setItem(NAV_TIMER_STORAGE_KEY, JSON.stringify(next));
      localStorage.removeItem('yx_nav_timer_start');
      localStorage.removeItem('yx_nav_timer_end');
    } catch {
      // Ignore storage write errors
    }
  }, []);

  // Reset when parent finalizes a mission
  useEffect(() => {
    if (resetTrigger > 0) {
      const fresh = { ...DEFAULT_TIMER_STATE };
      setTimer(fresh);
      resetStoredNavTimer();
    }
  }, [resetTrigger]);

  // Automatic start/stop/resume behavior (respects manual Pause/Stop overrides)
  useEffect(() => {
    setTimer((prev) => {
      const now = Date.now();

      // Auto-start when first pickup/stop is marked collected while idle
      if (hasAnyCompleted && prev.status === 'idle' && prev.manualAction === null) {
        const next: NavTimerState = {
          status: 'running',
          accumulatedMs: 0,
          segmentStartedAt: now,
          manualAction: null,
          startedEpochMs: now,
        };
        persistTimer(next);
        setNowTick(now);
        return next;
      }

      // Auto-stop when all route legs are completed while running
      if (isAllRouteCompleted && prev.status === 'running') {
        const elapsed = computeTimerElapsedMs(prev, now);
        const next: NavTimerState = {
          status: 'stopped',
          accumulatedMs: elapsed,
          segmentStartedAt: null,
          manualAction: null,
          startedEpochMs: prev.startedEpochMs || now - elapsed,
        };
        persistTimer(next);
        setNowTick(now);
        return next;
      }

      // If user unmarks a stop after auto-completion, resume automatically
      if (!isAllRouteCompleted && prev.status === 'stopped' && prev.manualAction === null && totalWaypointsCount > 0) {
        const next: NavTimerState = {
          status: 'running',
          accumulatedMs: prev.accumulatedMs,
          segmentStartedAt: now,
          manualAction: null,
          startedEpochMs: prev.startedEpochMs || now - prev.accumulatedMs,
        };
        persistTimer(next);
        setNowTick(now);
        return next;
      }

      return prev;
    });
  }, [hasAnyCompleted, isAllRouteCompleted, totalWaypointsCount, persistTimer]);

  // Tick interval ONLY runs when status === 'running' and pauses while the tab is hidden
  useEffect(() => {
    if (timer.status !== 'running') return;
    setNowTick(Date.now());
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setNowTick(Date.now());
    }, 1000);
    const handleVisibility = () => {
      if (!document.hidden) setNowTick(Date.now());
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [timer.status]);

  // Manual controls
  const handleStart = () => {
    const now = Date.now();
    setTimer((prev) => {
      const isResuming = prev.status === 'paused';
      const next: NavTimerState = {
        status: 'running',
        accumulatedMs: isResuming ? prev.accumulatedMs : 0,
        segmentStartedAt: now,
        manualAction: 'started',
        startedEpochMs: isResuming ? (prev.startedEpochMs || now - prev.accumulatedMs) : now,
      };
      persistTimer(next);
      setNowTick(now);
      return next;
    });
  };

  const handlePause = () => {
    const now = Date.now();
    setTimer((prev) => {
      if (prev.status !== 'running') return prev;
      const elapsed = computeTimerElapsedMs(prev, now);
      const next: NavTimerState = {
        status: 'paused',
        accumulatedMs: elapsed,
        segmentStartedAt: null,
        manualAction: 'paused',
        startedEpochMs: prev.startedEpochMs || now - elapsed,
      };
      persistTimer(next);
      setNowTick(now);
      return next;
    });
  };

  const handleStop = () => {
    const now = Date.now();
    setTimer((prev) => {
      if (prev.status === 'idle' || prev.status === 'stopped') return prev;
      const elapsed = computeTimerElapsedMs(prev, now);
      const next: NavTimerState = {
        status: 'stopped',
        accumulatedMs: elapsed,
        segmentStartedAt: null,
        manualAction: 'stopped',
        startedEpochMs: prev.startedEpochMs || now - elapsed,
      };
      persistTimer(next);
      setNowTick(now);
      return next;
    });
  };

  const handleReset = () => {
    const fresh = { ...DEFAULT_TIMER_STATE };
    setTimer(fresh);
    resetStoredNavTimer();
  };

  const elapsedSec = Math.floor(computeTimerElapsedMs(timer, nowTick) / 1000);
  const elapsedDisplay = formatDurationHMS(elapsedSec);
  const isRunning = timer.status === 'running';
  const isPaused = timer.status === 'paused';
  const isStopped = timer.status === 'stopped';

  return (
    <div className="bg-[#191f26] border border-[#2c3540] rounded-2xl p-4 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4 font-mono">
      <div className="flex items-center gap-3">
        <div
          className={`p-2.5 rounded-xl border ${
            isAllRouteCompleted || isStopped
              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
              : isRunning
              ? 'bg-teal-950/60 border-teal-500/50 text-teal-300'
              : isPaused
              ? 'bg-amber-950/60 border-amber-500/50 text-amber-300'
              : 'bg-[#212831] border-[#2c3540] text-slate-400'
          }`}
        >
          <Clock className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-scifi font-bold text-xs uppercase tracking-wider text-white">
              ROUTE MISSION TIMER
            </h4>
            <span
              className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                isAllRouteCompleted
                  ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60'
                  : isRunning
                  ? 'bg-teal-950/80 text-teal-300 border border-teal-800/60'
                  : isPaused
                  ? 'bg-amber-950/80 text-amber-300 border border-amber-800/60'
                  : isStopped
                  ? 'bg-slate-800 text-emerald-300 border border-emerald-700/50'
                  : 'bg-slate-900 text-slate-400 border border-slate-700/60'
              }`}
            >
              {isAllRouteCompleted
                ? 'COMPLETED'
                : isRunning
                ? 'ACTIVE RUN'
                : isPaused
                ? 'PAUSED'
                : isStopped
                ? 'STOPPED'
                : 'STANDBY'}
            </span>
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">
            {isAllRouteCompleted
              ? 'All route legs completed! Total mission flight time recorded.'
              : isRunning
              ? 'Stopwatch running. Auto-stops on final drop-off or use controls.'
              : isPaused
              ? 'Timer paused. Click Start/Resume to continue tracking this run.'
              : isStopped
              ? 'Run stopped. Time locked until Start or Reset.'
              : 'Auto-starts on first pickup collected, or click Start manually.'}
          </p>
        </div>
      </div>

      {/* Clock Readout & Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="bg-[#151a20] border border-[#2c3540] rounded-xl px-4 py-2 flex items-baseline gap-2">
          <span
            className={`font-mono text-2xl font-bold tracking-widest tabular-nums ${
              isAllRouteCompleted || isStopped
                ? 'text-emerald-400'
                : isRunning
                ? 'text-teal-300'
                : isPaused
                ? 'text-amber-300'
                : 'text-slate-400'
            }`}
          >
            {elapsedDisplay}
          </span>
          <span className="text-[10px] text-slate-500 uppercase">Elapsed</span>
        </div>

        <div className="text-right text-[11px] text-slate-400 hidden xl:block pr-1">
          <div>
            Waypoints:{' '}
            <span className="text-teal-300 font-bold">
              {completedWaypointsCount} / {totalWaypointsCount}
            </span>
          </div>
          <div className="text-[10px] text-slate-500">
            {isAllRouteCompleted ? '100% Delivered' : `${totalRouteGm} GM Route`}
          </div>
        </div>

        {/* Manual Transport Controls: Start / Pause / Stop / Reset */}
        <div className="flex items-center gap-1.5">
          {!isRunning ? (
            <button
              type="button"
              onClick={handleStart}
              title={isPaused ? 'Resume timer' : 'Start timer'}
              className="px-3 py-2 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border border-teal-500/50 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isPaused ? 'Resume' : 'Start'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePause}
              title="Pause timer"
              className="px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/50 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5 fill-current" />
              <span>Pause</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleStop}
            disabled={timer.status === 'idle' || isStopped}
            title="Stop timer"
            className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-rose-300 border border-rose-500/40 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Stop</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            disabled={timer.status === 'idle' && timer.accumulatedMs === 0}
            title="Reset flight mission timer"
            className="p-2 rounded-xl bg-[#191f26] hover:bg-[#212831] disabled:opacity-40 disabled:cursor-not-allowed text-slate-400 hover:text-white border border-[#2c3540] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
});

RouteMissionTimer.displayName = 'RouteMissionTimer';
