import { TelemetryQuantumTravel } from '../types';

const SPEED_OF_LIGHT_MPS = 299_792_458;

export interface InterpolatedQtFrame {
  remainingDistanceM: number | null;
  etaSeconds: number | null;
  speedMps: number | null;
  progressPercent: number | null;
  isActive: boolean;
}

/**
 * Formats a Quantum Travel distance in meters with automatic unit scaling:
 * Gm (>= 1e9 m) -> Mm (>= 1e6 m) -> km (>= 1e3 m) -> m.
 */
export function formatQtDistance(meters?: number | null): string {
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return '—';
  const clamped = Math.max(0, meters);
  if (clamped >= 1e9) {
    return `${(clamped / 1e9).toFixed(clamped >= 10e9 ? 1 : 2)} Gm`;
  }
  if (clamped >= 1e6) {
    return `${(clamped / 1e6).toFixed(clamped >= 100e6 ? 0 : 1)} Mm`;
  }
  if (clamped >= 1e3) {
    return `${Math.round(clamped / 1e3).toLocaleString()} km`;
  }
  return `${Math.round(clamped)} m`;
}

/**
 * Formats remaining Quantum Travel ETA in seconds as MM:SS (or H:MM:SS for long jumps).
 */
export function formatQtCountdown(seconds?: number | null): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return '--:--';
  const whole = Math.max(0, Math.ceil(seconds));
  const hrs = Math.floor(whole / 3600);
  const mins = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

/**
 * Formats Quantum Travel velocity in m/s as Mm/s (with % of light speed when >= 0.01c) or km/s.
 */
export function formatQtSpeed(speedMps?: number | null): string {
  if (typeof speedMps !== 'number' || !Number.isFinite(speedMps) || speedMps <= 0) return '';
  if (speedMps >= 1e6) {
    const cPct = (speedMps / SPEED_OF_LIGHT_MPS) * 100;
    const base = `${(speedMps / 1e6).toFixed(1)} Mm/s`;
    return cPct >= 1 ? `${base} (${cPct.toFixed(0)}% c)` : base;
  }
  if (speedMps >= 1e3) {
    return `${Math.round(speedMps / 1e3).toLocaleString()} km/s`;
  }
  return `${Math.round(speedMps)} m/s`;
}

/**
 * Computes a smoothly interpolated QT readout between 1–2 Hz bridge telemetry ticks.
 * Snaps cleanly whenever a fresh packet updates `updatedAtMs`, caps dead-reckoning drift,
 * and clamps remaining distance/ETA to 0.
 */
export function estimateQtFrame(
  qt?: TelemetryQuantumTravel | null,
  nowMs: number = Date.now(),
  measuredSpeedMps?: number | null
): InterpolatedQtFrame {
  if (!qt) {
    return {
      remainingDistanceM: null,
      etaSeconds: null,
      speedMps: null,
      progressPercent: null,
      isActive: false,
    };
  }

  const isActive = qt.state === 'ALIGNING' || qt.state === 'TRAVELING' || qt.state === 'COOLDOWN';
  const hasDist = typeof qt.remainingDistanceM === 'number' && Number.isFinite(qt.remainingDistanceM);
  const hasEta = typeof qt.etaSeconds === 'number' && Number.isFinite(qt.etaSeconds);

  const rawSpeed =
    typeof measuredSpeedMps === 'number' && Number.isFinite(measuredSpeedMps) && measuredSpeedMps > 0
      ? measuredSpeedMps
      : hasDist && hasEta && qt.etaSeconds! > 0 && qt.remainingDistanceM! > 0
      ? qt.remainingDistanceM! / qt.etaSeconds!
      : null;

  let remainingDistanceM: number | null = hasDist ? Math.max(0, qt.remainingDistanceM!) : null;
  let etaSeconds: number | null = hasEta ? Math.max(0, qt.etaSeconds!) : null;

  if (qt.state === 'TRAVELING' && typeof qt.updatedAtMs === 'number' && qt.updatedAtMs > 0) {
    // Cap extrapolation so a stalled/paused bridge never runs wildly past the last frame
    const elapsedSec = Math.max(0, Math.min(30, (nowMs - qt.updatedAtMs) / 1000));
    if (etaSeconds !== null) {
      etaSeconds = Math.max(0, etaSeconds - elapsedSec);
    }
    if (remainingDistanceM !== null && rawSpeed !== null) {
      remainingDistanceM = Math.max(0, remainingDistanceM - rawSpeed * elapsedSec);
    }
  }

  let progressPercent: number | null = null;
  if (
    qt.state === 'TRAVELING' &&
    typeof qt.initialDistanceM === 'number' &&
    qt.initialDistanceM > 0 &&
    remainingDistanceM !== null
  ) {
    const traveled = Math.max(0, qt.initialDistanceM - remainingDistanceM);
    progressPercent = Math.max(0, Math.min(100, (traveled / qt.initialDistanceM) * 100));
  }

  return {
    remainingDistanceM,
    etaSeconds,
    speedMps: qt.state === 'TRAVELING' ? rawSpeed : null,
    progressPercent,
    isActive,
  };
}
