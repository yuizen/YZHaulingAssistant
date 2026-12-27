import React, { useEffect, useRef, useState } from 'react';
import { TelemetryQuantumTravel } from '../types';
import {
  estimateQtFrame,
  formatQtCountdown,
  formatQtDistance,
  formatQtSpeed,
} from '../utils/qtTelemetry';
import { Navigation, Clock, Gauge } from 'lucide-react';

interface QuantumTravelHudProps {
  quantumTravel?: TelemetryQuantumTravel | null;
}

/**
 * Compact global HUD bar shown while Quantum Travel is ALIGNING, TRAVELING, or COOLDOWN.
 * Smoothly ticks ETA countdown and decreasing distance at 10 Hz between 1–2 Hz bridge frames.
 */
export const QuantumTravelHud: React.FC<QuantumTravelHudProps> = ({ quantumTravel }) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const prevSampleRef = useRef<{ dest: string; distM: number; atMs: number; speedMps: number | null }>({
    dest: '',
    distM: 0,
    atMs: 0,
    speedMps: null,
  });

  // Derive empirical speed across consecutive bridge frames when both distance and timestamp advance
  useEffect(() => {
    if (
      !quantumTravel ||
      quantumTravel.state !== 'TRAVELING' ||
      typeof quantumTravel.remainingDistanceM !== 'number' ||
      typeof quantumTravel.updatedAtMs !== 'number'
    ) {
      prevSampleRef.current = { dest: '', distM: 0, atMs: 0, speedMps: null };
      return;
    }

    const dest = (quantumTravel.destinationName || '').trim().toLowerCase();
    const prev = prevSampleRef.current;
    if (prev.dest === dest && prev.atMs > 0 && quantumTravel.updatedAtMs > prev.atMs) {
      const dtSec = (quantumTravel.updatedAtMs - prev.atMs) / 1000;
      const dDist = prev.distM - quantumTravel.remainingDistanceM;
      if (dtSec >= 0.1 && dDist > 0) {
        const instantSpeed = dDist / dtSec;
        prev.speedMps = prev.speedMps ? prev.speedMps * 0.4 + instantSpeed * 0.6 : instantSpeed;
      }
      prev.distM = quantumTravel.remainingDistanceM;
      prev.atMs = quantumTravel.updatedAtMs;
    } else if (prev.dest !== dest || prev.atMs === 0) {
      prevSampleRef.current = {
        dest,
        distM: quantumTravel.remainingDistanceM,
        atMs: quantumTravel.updatedAtMs,
        speedMps: null,
      };
    }
    setNowMs(Date.now());
  }, [quantumTravel]);

  // Run lightweight 100ms ticker ONLY while actively TRAVELING
  const isTraveling = quantumTravel?.state === 'TRAVELING';
  useEffect(() => {
    if (!isTraveling) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [isTraveling]);

  if (
    !quantumTravel ||
    (quantumTravel.state !== 'ALIGNING' &&
      quantumTravel.state !== 'TRAVELING' &&
      quantumTravel.state !== 'COOLDOWN')
  ) {
    return null;
  }

  const frame = estimateQtFrame(quantumTravel, nowMs, prevSampleRef.current.speedMps);
  const speedText = formatQtSpeed(frame.speedMps);
  const pct = frame.progressPercent;

  const badgeStyles =
    quantumTravel.state === 'TRAVELING'
      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50'
      : quantumTravel.state === 'ALIGNING'
      ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
      : 'bg-slate-700/40 text-slate-300 border-slate-500/50';

  const statusLabel =
    quantumTravel.state === 'TRAVELING'
      ? 'QUANTUM TRAVEL'
      : quantumTravel.state === 'ALIGNING'
      ? 'QT ALIGNING'
      : 'QT COOLDOWN';

  return (
    <div className="mb-4 rounded-2xl bg-[#071422]/95 border border-cyan-500/40 shadow-lg px-4 py-2.5 font-mono overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border shrink-0 ${badgeStyles}`}>
            <Navigation className={`w-3 h-3 ${isTraveling ? 'animate-pulse' : ''}`} />
            {statusLabel}
          </span>
          <span className="text-sm font-bold text-white truncate">
            {quantumTravel.destinationName || 'Quantum Destination'}
          </span>
        </div>

        <div className="flex items-center gap-4 text-xs tabular-nums shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-slate-400 uppercase">DIST</span>
            <span className="text-teal-300 font-bold min-w-[72px] text-right">
              {formatQtDistance(frame.remainingDistanceM)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-amber-300 font-bold min-w-[46px] text-right">
              {formatQtCountdown(frame.etaSeconds)}
            </span>
          </div>

          {speedText && (
            <div className="hidden sm:flex items-center gap-1 text-[10px] text-slate-400">
              <Gauge className="w-3 h-3 text-cyan-400" />
              <span>{speedText}</span>
            </div>
          )}
        </div>
      </div>

      {isTraveling && pct !== null && (
        <div className="mt-2 flex items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full bg-[#0e2238] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-teal-400 via-cyan-400 to-amber-300 transition-[width] duration-100 ease-linear"
              style={{ width: `${pct.toFixed(1)}%` }}
            />
          </div>
          <span className="text-[10px] text-cyan-300 font-bold tabular-nums min-w-[34px] text-right">
            {Math.round(pct)}%
          </span>
        </div>
      )}
    </div>
  );
};
