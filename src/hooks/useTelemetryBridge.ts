import { useState, useRef, useCallback, useEffect } from 'react';
import {
  CalibratedLegRecord,
  GameLogBridgeChunk,
  ShowLocationCoord,
  SystemName,
  TelemetryBridgeState,
} from '../types';
import {
  loadCalibratedLegs,
  mapTelemetryLocation,
  mapTelemetryShipId,
  parseTelemetrySnapshot,
  saveCalibratedLeg,
} from '../utils/telemetryMapper';
import { resolveShowLocation } from '../utils/showLocationParser';

export const DEFAULT_BRIDGE_WS_URL = 'ws://127.0.0.1:47821/telemetry';
const BRIDGE_CONFIG_KEY = 'yx_telemetry_bridge_config_v1';

interface StoredBridgeConfig {
  enabled: boolean;
  url: string;
}

function readStoredConfig(): StoredBridgeConfig {
  try {
    const raw = localStorage.getItem(BRIDGE_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          enabled: Boolean(parsed.enabled),
          url:
            typeof parsed.url === 'string' && parsed.url.trim()
              ? parsed.url.trim()
              : DEFAULT_BRIDGE_WS_URL,
        };
      }
    }
  } catch {
    // ignore malformed storage
  }
  return { enabled: false, url: DEFAULT_BRIDGE_WS_URL };
}

function persistConfig(cfg: StoredBridgeConfig) {
  try {
    localStorage.setItem(BRIDGE_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

export interface UseTelemetryBridgeOptions {
  onLocationUpdate?: (locationName: string, system?: SystemName) => void;
  onShowLocationUpdate?: (coord: ShowLocationCoord) => void;
  onShipDetected?: (shipId: string) => void;
  onGameLogChunk?: (chunk: GameLogBridgeChunk) => void;
  onBridgeDisconnect?: () => void;
}

export function useTelemetryBridge(options: UseTelemetryBridgeOptions = {}) {
  const initialCfg = readStoredConfig();

  const [state, setState] = useState<TelemetryBridgeState>({
    status: 'off',
    url: initialCfg.url,
    bridgeConnectedToGame: false,
  });
  const [calibratedLegs, setCalibratedLegs] = useState<Record<string, CalibratedLegRecord>>(() =>
    loadCalibratedLegs()
  );

  const wsRef = useRef<WebSocket | null>(null);
  const enabledRef = useRef<boolean>(initialCfg.enabled);
  const urlRef = useRef<string>(initialCfg.url);
  const reconnectTimerRef = useRef<number | null>(null);
  const backoffMsRef = useRef<number>(1500);
  const lastLocationRef = useRef<string | undefined>(undefined);
  const lastSystemRef = useRef<SystemName | undefined>(undefined);
  const lastShipIdRef = useRef<string | undefined>(undefined);
  const lastShowLocKeyRef = useRef<string | undefined>(undefined);
  const lastMessageAtRef = useRef<string | undefined>(undefined);
  const sessionUecStartRef = useRef<number | undefined>(undefined);
  const lastQtCaptureRef = useRef<{ dest: string; captured: boolean }>({ dest: '', captured: false });
  const optionsRef = useRef<UseTelemetryBridgeOptions>(options);
  optionsRef.current = options;

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const closeSocket = useCallback(() => {
    clearReconnectTimer();
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        ws.close();
      } catch {
        // ignore close errors
      }
    }
  }, [clearReconnectTimer]);

  const openSocket = useCallback(
    (targetUrl: string) => {
      closeSocket();
      const trimmed = targetUrl.trim();
      if (!/^wss?:\/\//i.test(trimmed)) {
        setState((prev) => ({
          ...prev,
          status: 'error',
          url: trimmed,
          errorMessage: 'WebSocket URL must start with ws:// or wss://',
        }));
        return;
      }

      urlRef.current = trimmed;
      setState((prev) => ({
        ...prev,
        status: prev.status === 'reconnecting' ? 'reconnecting' : 'connecting',
        url: trimmed,
        errorMessage: undefined,
      }));

      let ws: WebSocket;
      try {
        ws = new WebSocket(trimmed);
      } catch {
        setState((prev) => ({
          ...prev,
          status: 'error',
          errorMessage: 'Could not open WebSocket connection to desktop bridge.',
        }));
        return;
      }

      wsRef.current = ws;

      ws.onopen = () => {
        backoffMsRef.current = 1500;
        setState((prev) => ({
          ...prev,
          status: 'connected',
          errorMessage: undefined,
        }));
      };

      ws.onmessage = (event) => {
        if (typeof event.data !== 'string') return;
        // Intercept raw Game.log frames before telemetry snapshot validation
        try {
          const maybeLog = JSON.parse(event.data);
          if (maybeLog && typeof maybeLog === 'object' && maybeLog.protocolVersion === 1 && maybeLog.type === 'gameLog') {
            optionsRef.current.onGameLogChunk?.({
              fileName: typeof maybeLog.fileName === 'string' ? maybeLog.fileName : undefined,
              fileSizeBytes: typeof maybeLog.fileSizeBytes === 'number' ? maybeLog.fileSizeBytes : undefined,
              reset: Boolean(maybeLog.reset),
              text: typeof maybeLog.text === 'string' ? maybeLog.text : '',
            });
            lastMessageAtRef.current = new Date().toISOString();
            setState((prev) =>
              prev.status === 'connected'
                ? prev
                : {
                    ...prev,
                    status: 'connected',
                    lastMessageAt: lastMessageAtRef.current,
                  }
            );
            return;
          }
        } catch {
          return;
        }
        const snap = parseTelemetrySnapshot(event.data);
        if (!snap) return;

        const mappedLoc = mapTelemetryLocation(snap.location);
        const effectiveSystem = mappedLoc.system || lastSystemRef.current;
        if (mappedLoc.system) lastSystemRef.current = mappedLoc.system;

        if (mappedLoc.name && mappedLoc.name !== lastLocationRef.current) {
          lastLocationRef.current = mappedLoc.name;
          optionsRef.current.onLocationUpdate?.(mappedLoc.name, effectiveSystem);
        }

        const matchedShipId = mapTelemetryShipId(snap.ship);
        if (matchedShipId && matchedShipId !== lastShipIdRef.current) {
          lastShipIdRef.current = matchedShipId;
          optionsRef.current.onShipDetected?.(matchedShipId);
        }

        let resolvedShowLoc: ShowLocationCoord | undefined;
        if (snap.showLocation) {
          const slKey = `${Math.round(snap.showLocation.x)},${Math.round(snap.showLocation.y)},${Math.round(snap.showLocation.z)}`;
          if (slKey !== lastShowLocKeyRef.current) {
            lastShowLocKeyRef.current = slKey;
            resolvedShowLoc = resolveShowLocation(snap.showLocation, {
              preferredSystem: effectiveSystem,
              raw: snap.showLocation.raw,
            });
            optionsRef.current.onShowLocationUpdate?.(resolvedShowLoc);
          }
        }

        // Capture real in-game QT leg distance once when TRAVELING begins
        const qt = snap.quantumTravel;
        if (qt && qt.state === 'TRAVELING' && qt.destinationName && qt.remainingDistanceM && qt.remainingDistanceM > 0) {
          if (!lastQtCaptureRef.current.captured || lastQtCaptureRef.current.dest !== qt.destinationName) {
            lastQtCaptureRef.current = { dest: qt.destinationName, captured: true };
            const originName = mappedLoc.name || lastLocationRef.current;
            if (originName && originName.toLowerCase() !== qt.destinationName.toLowerCase()) {
              const distGm = qt.remainingDistanceM / 1e9;
              setCalibratedLegs((prev) => saveCalibratedLeg(prev, originName, qt.destinationName!, distGm));
            }
          }
        } else if (!qt || qt.state === 'IDLE' || qt.state === 'OFF') {
          lastQtCaptureRef.current = { dest: '', captured: false };
        }

        // Track session aUEC delta
        let uecDelta: number | undefined;
        if (typeof snap.uecBalance === 'number') {
          if (sessionUecStartRef.current === undefined) {
            sessionUecStartRef.current = snap.uecBalance;
          }
          uecDelta = snap.uecBalance - sessionUecStartRef.current;
        }

        lastMessageAtRef.current = new Date().toISOString();
        setState((prev) => {
          let nextTracked = prev.trackedContract;
          if (snap.trackedContract === null) {
            nextTracked = null;
          } else if (snap.trackedContract !== undefined) {
            const incoming = snap.trackedContract;
            const prevTC = prev.trackedContract;
            const normContractStr = (v?: string) =>
              (v || '')
                .toLowerCase()
                .replace(/[‘’`]/g, "'")
                .replace(/\s*\[[^\]]*\brep\b[^\]]*\]\s*/gi, ' ')
                .replace(/[^a-z0-9]+/g, ' ')
                .trim();
            const idChanged = Boolean(
              incoming.contractId && prevTC?.contractId && incoming.contractId !== prevTC.contractId
            );
            const titleChanged = Boolean(
              incoming.title && prevTC?.title && normContractStr(incoming.title) !== normContractStr(prevTC.title)
            );
            const sameContract =
              Boolean(prevTC) &&
              !idChanged &&
              !titleChanged &&
              incoming.revision === prevTC!.revision;
            const merged = sameContract && prevTC
              ? {
                  revision: incoming.revision,
                  contractId: incoming.contractId ?? prevTC.contractId,
                  title: incoming.title ?? prevTC.title,
                  giverName: incoming.giverName ?? prevTC.giverName,
                  currentObjectiveText: incoming.currentObjectiveText ?? prevTC.currentObjectiveText,
                  objectivesCompleted: incoming.objectivesCompleted ?? prevTC.objectivesCompleted,
                  objectivesTotal: incoming.objectivesTotal ?? prevTC.objectivesTotal,
                  endsAtUnixMs: incoming.endsAtUnixMs ?? prevTC.endsAtUnixMs ?? null,
                  payout: incoming.payout ?? prevTC.payout ?? null,
                }
              : incoming;
            const isIdentical =
              prevTC &&
              prevTC.revision === merged.revision &&
              prevTC.contractId === merged.contractId &&
              prevTC.title === merged.title &&
              prevTC.giverName === merged.giverName &&
              prevTC.currentObjectiveText === merged.currentObjectiveText &&
              prevTC.objectivesCompleted === merged.objectivesCompleted &&
              prevTC.objectivesTotal === merged.objectivesTotal &&
              prevTC.endsAtUnixMs === merged.endsAtUnixMs &&
              prevTC.payout === merged.payout;
            nextTracked = isIdentical ? prevTC : merged;
          }

          const nextSystem = mappedLoc.system ?? prev.currentSystem;
          const nextLocation = mappedLoc.name ?? prev.currentLocation;
          const nextShipId = matchedShipId ?? prev.activeShipId;
          const nextShipName = snap.ship?.name ?? prev.activeShipName;
          const nextUecBalance = snap.uecBalance ?? prev.uecBalance;
          const nextSessionUecStart = sessionUecStartRef.current;
          const nextSessionUecDelta = uecDelta ?? prev.sessionUecDelta;
          const nextShowLocation = resolvedShowLoc ?? prev.showLocation;

          let nextQt = prev.quantumTravel;
          if (snap.quantumTravel !== undefined) {
            const prevQt = prev.quantumTravel;
            const incQt = snap.quantumTravel;
            const qtSame =
              prevQt === incQt ||
              (Boolean(prevQt) &&
                Boolean(incQt) &&
                prevQt!.state === incQt!.state &&
                prevQt!.destinationName === incQt!.destinationName &&
                prevQt!.remainingDistanceM === incQt!.remainingDistanceM &&
                prevQt!.etaSeconds === incQt!.etaSeconds);
            nextQt = qtSame ? prevQt : incQt;
          }

          if (
            prev.status === 'connected' &&
            prev.errorMessage === undefined &&
            prev.bridgeConnectedToGame === snap.bridgeConnectedToGame &&
            prev.currentSystem === nextSystem &&
            prev.currentLocation === nextLocation &&
            prev.activeShipId === nextShipId &&
            prev.activeShipName === nextShipName &&
            prev.uecBalance === nextUecBalance &&
            prev.sessionUecStart === nextSessionUecStart &&
            prev.sessionUecDelta === nextSessionUecDelta &&
            prev.quantumTravel === nextQt &&
            prev.trackedContract === nextTracked &&
            prev.showLocation === nextShowLocation
          ) {
            return prev;
          }

          return {
            ...prev,
            status: 'connected',
            bridgeConnectedToGame: snap.bridgeConnectedToGame,
            lastMessageAt: lastMessageAtRef.current,
            errorMessage: undefined,
            currentSystem: nextSystem,
            currentLocation: nextLocation,
            activeShipId: nextShipId,
            activeShipName: nextShipName,
            uecBalance: nextUecBalance,
            sessionUecStart: nextSessionUecStart,
            sessionUecDelta: nextSessionUecDelta,
            quantumTravel: nextQt,
            trackedContract: nextTracked,
            showLocation: nextShowLocation,
          };
        });
      };

      ws.onerror = () => {
        // Close event handles reconnect/error state cleanly
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (!enabledRef.current) {
          setState((prev) => ({
            ...prev,
            status: 'off',
            bridgeConnectedToGame: false,
          }));
          return;
        }

        const waitMs = backoffMsRef.current;
        backoffMsRef.current = Math.min(backoffMsRef.current * 1.6, 15000);
        setState((prev) => ({
          ...prev,
          status: 'reconnecting',
          bridgeConnectedToGame: false,
          errorMessage: `Bridge unreachable at ${urlRef.current}. Retrying automatically...`,
        }));
        clearReconnectTimer();
        reconnectTimerRef.current = window.setTimeout(() => {
          if (enabledRef.current) {
            openSocket(urlRef.current);
          }
        }, waitMs);
      };
    },
    [clearReconnectTimer, closeSocket]
  );

  const connect = useCallback(
    (customUrl?: string) => {
      const nextUrl = (customUrl ?? urlRef.current).trim() || DEFAULT_BRIDGE_WS_URL;
      enabledRef.current = true;
      urlRef.current = nextUrl;
      backoffMsRef.current = 1500;
      persistConfig({ enabled: true, url: nextUrl });
      openSocket(nextUrl);
    },
    [openSocket]
  );

  const disconnect = useCallback(() => {
    enabledRef.current = false;
    persistConfig({ enabled: false, url: urlRef.current });
    closeSocket();
    sessionUecStartRef.current = undefined;
    lastLocationRef.current = undefined;
    lastShipIdRef.current = undefined;
    optionsRef.current.onBridgeDisconnect?.();
    setState((prev) => ({
      status: 'off',
      url: urlRef.current,
      bridgeConnectedToGame: false,
      errorMessage: undefined,
      showLocation: prev.showLocation,
    }));
  }, [closeSocket]);

  const resetSessionEarnings = useCallback(() => {
    setState((prev) => {
      sessionUecStartRef.current = prev.uecBalance;
      return {
        ...prev,
        sessionUecStart: prev.uecBalance,
        sessionUecDelta: prev.uecBalance !== undefined ? 0 : undefined,
      };
    });
  }, []);

  // Auto-reconnect on load only if user previously opted in
  useEffect(() => {
    if (initialCfg.enabled) {
      openSocket(initialCfg.url);
    }
    return () => {
      closeSocket();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    bridgeState: state,
    calibratedLegs,
    connectBridge: connect,
    disconnectBridge: disconnect,
    resetSessionEarnings,
  };
}
