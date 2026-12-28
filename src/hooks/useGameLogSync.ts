import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { GameLogBridgeChunk, GameLogDraft, GameLogTelemetryState, HaulingContract } from '../types';
import {
  createGameLogParseContext,
  extractHaulingDraftsFromContext,
  GameLogParseContext,
  ingestGameLogChunk,
} from '../utils/gameLogParser';

interface FileSystemFileHandleLike {
  name: string;
  getFile: () => Promise<File>;
}

declare global {
  interface Window {
    showOpenFilePicker?: (options?: {
      multiple?: boolean;
      types?: Array<{
        description?: string;
        accept: Record<string, string[]>;
      }>;
    }) => Promise<FileSystemFileHandleLike[]>;
  }
}

const POLL_INTERVAL_MS = 2000;
const INITIAL_TAIL_BYTES = 262144; // 256 KB tail scan on initial attach
const INITIAL_RECENCY_WINDOW_MS = 90 * 1000;

export function useGameLogSync(existingContracts: HaulingContract[]) {
  const isEmbeddedIframe = useMemo(() => {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  }, []);

  const hasOpenFilePicker =
    typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function';

  const isLiveApiSupported = hasOpenFilePicker && !isEmbeddedIframe;
  const liveBlockReason: 'iframe' | 'browser' | null = isEmbeddedIframe
    ? 'iframe'
    : !hasOpenFilePicker
    ? 'browser'
    : null;

  const [telemetry, setTelemetry] = useState<GameLogTelemetryState>({
    status: 'off',
  });
  const [allDrafts, setAllDrafts] = useState<GameLogDraft[]>([]);
  const [promptQueueIds, setPromptQueueIds] = useState<string[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());

  const contextRef = useRef<GameLogParseContext>(createGameLogParseContext('off'));
  const fileHandleRef = useRef<FileSystemFileHandleLike | null>(null);
  const lastOffsetRef = useRef<number>(0);
  const pollTimerRef = useRef<number | null>(null);
  const isPollingRef = useRef<boolean>(false);
  const bridgeInitializedRef = useRef<boolean>(false);
  const sourceRef = useRef<'browser' | 'snapshot' | 'bridge' | undefined>(undefined);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    isPollingRef.current = false;
  }, []);

  const disconnectLog = useCallback(() => {
    stopPolling();
    fileHandleRef.current = null;
    lastOffsetRef.current = 0;
    bridgeInitializedRef.current = false;
    sourceRef.current = undefined;
    contextRef.current = createGameLogParseContext('off');
    setTelemetry({ status: 'off' });
    setAllDrafts([]);
    setPromptQueueIds([]);
  }, [stopPolling]);

  const clearBridgeLog = useCallback(() => {
    if (sourceRef.current !== 'bridge') return;
    bridgeInitializedRef.current = false;
    sourceRef.current = undefined;
    contextRef.current = createGameLogParseContext('off');
    setTelemetry({ status: 'off' });
    setAllDrafts([]);
    setPromptQueueIds([]);
  }, []);

  const ingestBridgeLogChunk = useCallback(
    (chunk: GameLogBridgeChunk) => {
      if (!chunk || (typeof chunk.text !== 'string' && !chunk.reset)) return;
      stopPolling();
      fileHandleRef.current = null;

      const isFirstBridgeChunk = sourceRef.current !== 'bridge' || !bridgeInitializedRef.current;
      if (isFirstBridgeChunk || chunk.reset) {
        contextRef.current = createGameLogParseContext('live');
        sourceRef.current = 'bridge';
        bridgeInitializedRef.current = true;
      }

      if (chunk.fileName) contextRef.current.telemetry.fileName = chunk.fileName;
      if (typeof chunk.fileSizeBytes === 'number') {
        contextRef.current.telemetry.fileSizeBytes = chunk.fileSizeBytes;
      }

      const { newlyAcceptedMissionIds } = chunk.text
        ? ingestGameLogChunk(contextRef.current, chunk.text)
        : { newlyAcceptedMissionIds: [] as string[] };
      const updatedDrafts = extractHaulingDraftsFromContext(contextRef.current);

      setAllDrafts(updatedDrafts);
      setTelemetry({
        ...contextRef.current.telemetry,
        status: 'live',
        source: 'bridge',
        fileName: chunk.fileName || contextRef.current.telemetry.fileName || 'Game.log',
        fileSizeBytes: chunk.fileSizeBytes ?? contextRef.current.telemetry.fileSizeBytes,
      });

      if (newlyAcceptedMissionIds.length > 0) {
        const nowMs = Date.now();
        const toQueue = isFirstBridgeChunk
          ? newlyAcceptedMissionIds.filter((id) => {
              const d = updatedDrafts.find((item) => item.missionId === id);
              if (!d) return false;
              const ts = new Date(d.detectedAt).getTime();
              return Number.isFinite(ts) && nowMs - ts <= INITIAL_RECENCY_WINDOW_MS;
            })
          : newlyAcceptedMissionIds;

        if (toQueue.length > 0) {
          setPromptQueueIds((prev) => Array.from(new Set([...prev, ...toQueue])));
        }
      }
    },
    [stopPolling]
  );

  const pollConnectedFile = useCallback(async () => {
    const handle = fileHandleRef.current;
    if (!handle || isPollingRef.current) return;
    isPollingRef.current = true;

    try {
      const file = await handle.getFile();
      const prevOffset = lastOffsetRef.current;

      // Star Citizen rotated/restarted Game.log if size shrank
      if (file.size < prevOffset) {
        contextRef.current = createGameLogParseContext('live');
        contextRef.current.telemetry.fileName = file.name;
        lastOffsetRef.current = 0;
      }

      if (file.size > lastOffsetRef.current) {
        const deltaSlice = file.slice(lastOffsetRef.current, file.size);
        const text = await deltaSlice.text();
        lastOffsetRef.current = file.size;

        const { newlyAcceptedMissionIds } = ingestGameLogChunk(contextRef.current, text);
        const updatedDrafts = extractHaulingDraftsFromContext(contextRef.current);

        setAllDrafts(updatedDrafts);
        setTelemetry({
          ...contextRef.current.telemetry,
          status: 'live',
          source: 'browser',
          fileName: file.name,
          fileSizeBytes: file.size,
        });

        if (newlyAcceptedMissionIds.length > 0) {
          setPromptQueueIds((prev) => {
            const next = new Set(prev);
            for (const id of newlyAcceptedMissionIds) next.add(id);
            return Array.from(next);
          });
        }
      } else {
        setTelemetry((prev) =>
          prev.fileSizeBytes === file.size
            ? prev
            : { ...prev, fileSizeBytes: file.size }
        );
      }
    } catch (err) {
      const e = err as Error;
      if (e?.name === 'NotAllowedError') {
        stopPolling();
        fileHandleRef.current = null;
        setTelemetry((prev) => ({
          ...prev,
          status: 'denied',
          errorMessage: 'Browser permission to read Game.log was revoked.',
        }));
      }
    } finally {
      isPollingRef.current = false;
    }
  }, [stopPolling]);

  const connectLiveLog = useCallback(async (): Promise<{
    ok: boolean;
    reason?: 'unsupported' | 'cancelled' | 'denied' | 'error';
  }> => {
    if (isEmbeddedIframe) {
      setTelemetry((prev) => ({
        ...prev,
        status: 'unsupported',
        errorMessage:
          'Browser security blocks live file streaming inside embedded preview frames. Open in a standalone Chrome or Edge tab for Live Game.log, or use Read Snapshot.',
      }));
      return { ok: false, reason: 'unsupported' };
    }

    if (!window.showOpenFilePicker) {
      setTelemetry((prev) => ({
        ...prev,
        status: 'unsupported',
        errorMessage:
          'Live file tailing requires Chrome, Edge, or Chromium (with File System Access API enabled). Use Read Snapshot instead.',
      }));
      return { ok: false, reason: 'unsupported' };
    }

    try {
      setTelemetry((prev) => ({ ...prev, status: 'connecting', errorMessage: undefined }));
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'Star Citizen Game.log',
            accept: { 'text/plain': ['.log', '.txt'] },
          },
        ],
      });

      if (!handle) {
        setTelemetry((prev) => ({ ...prev, status: 'off' }));
        return { ok: false, reason: 'cancelled' };
      }

      stopPolling();
      const file = await handle.getFile();
      const freshCtx = createGameLogParseContext('live');
      freshCtx.telemetry.fileName = file.name;
      freshCtx.telemetry.fileSizeBytes = file.size;

      // Read tail chunk (up to 256 KB) for instant shard/system/station context & active draft list
      const startByte = Math.max(0, file.size - INITIAL_TAIL_BYTES);
      const tailText = await file.slice(startByte, file.size).text();
      const { newlyAcceptedMissionIds } = ingestGameLogChunk(freshCtx, tailText);
      const initialDrafts = extractHaulingDraftsFromContext(freshCtx);

      // Only prompt automatically on initial attach if Contract Accepted happened within the last 90 seconds
      const nowMs = Date.now();
      const recentAccepted = newlyAcceptedMissionIds.filter((id) => {
        const d = initialDrafts.find((item) => item.missionId === id);
        if (!d) return false;
        const ts = new Date(d.detectedAt).getTime();
        return Number.isFinite(ts) && nowMs - ts <= INITIAL_RECENCY_WINDOW_MS;
      });

      contextRef.current = freshCtx;
      fileHandleRef.current = handle;
      lastOffsetRef.current = file.size;
      sourceRef.current = 'browser';
      bridgeInitializedRef.current = false;

      setAllDrafts(initialDrafts);
      setTelemetry({ ...freshCtx.telemetry, status: 'live', source: 'browser' });
      if (recentAccepted.length > 0) {
        setPromptQueueIds((prev) => Array.from(new Set([...prev, ...recentAccepted])));
      }

      pollTimerRef.current = window.setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        void pollConnectedFile();
      }, POLL_INTERVAL_MS);

      return { ok: true };
    } catch (err) {
      const e = err as Error;
      if (e?.name === 'AbortError') {
        setTelemetry((prev) => ({
          ...prev,
          status: fileHandleRef.current ? 'live' : 'off',
        }));
        return { ok: false, reason: 'cancelled' };
      }
      if (e?.name === 'SecurityError') {
        setTelemetry({
          status: 'unsupported',
          errorMessage:
            'Browser blocked native file picker inside this embedded frame. Open in a standalone Chrome/Edge tab for Live streaming.',
        });
        return { ok: false, reason: 'unsupported' };
      }
      if (e?.name === 'NotAllowedError') {
        setTelemetry({
          status: 'denied',
          errorMessage: 'File permission declined. All app features remain active without Game.log.',
        });
        return { ok: false, reason: 'denied' };
      }
      setTelemetry({
        status: 'off',
        errorMessage: 'Could not read selected log file.',
      });
      return { ok: false, reason: 'error' };
    }
  }, [isEmbeddedIframe, pollConnectedFile, stopPolling]);

  const loadSnapshotFile = useCallback(
    async (file: File): Promise<{ ok: boolean; draftCount: number }> => {
      try {
        stopPolling();
        fileHandleRef.current = null;
        lastOffsetRef.current = 0;

        const text = await file.text();
        const freshCtx = createGameLogParseContext('snapshot');
        freshCtx.telemetry.fileName = file.name;
        freshCtx.telemetry.fileSizeBytes = file.size;

        const { newlyAcceptedMissionIds } = ingestGameLogChunk(freshCtx, text);
        const drafts = extractHaulingDraftsFromContext(freshCtx);

        contextRef.current = freshCtx;
        sourceRef.current = 'snapshot';
        bridgeInitializedRef.current = false;
        setAllDrafts(drafts);
        setTelemetry({ ...freshCtx.telemetry, status: 'snapshot', source: 'snapshot' });

        if (newlyAcceptedMissionIds.length > 0) {
          setPromptQueueIds((prev) =>
            Array.from(new Set([...prev, ...newlyAcceptedMissionIds]))
          );
        }

        return { ok: true, draftCount: drafts.length };
      } catch {
        setTelemetry({
          status: 'off',
          errorMessage: 'Failed to parse uploaded log snapshot.',
        });
        return { ok: false, draftCount: 0 };
      }
    },
    [stopPolling]
  );

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden && fileHandleRef.current) {
        void pollConnectedFile();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopPolling();
    };
  }, [pollConnectedFile, stopPolling]);

  const dismissPrompt = useCallback((missionId: string) => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(missionId);
      return next;
    });
    setPromptQueueIds((prev) => prev.filter((id) => id !== missionId));
  }, []);

  const dismissAllPrompts = useCallback(() => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      for (const id of promptQueueIds) next.add(id);
      return next;
    });
    setPromptQueueIds([]);
  }, [promptQueueIds]);

  const markDraftAdded = useCallback((missionId: string) => {
    setPromptQueueIds((prev) => prev.filter((id) => id !== missionId));
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(missionId);
      return next;
    });
  }, []);

  const savedMissionIdsSignature = existingContracts
    .map((c) => c.gameLogMissionId)
    .filter((id): id is string => Boolean(id))
    .sort()
    .join('|');

  const savedMissionIds = useMemo(() => {
    if (!savedMissionIdsSignature) return new Set<string>();
    return new Set<string>(savedMissionIdsSignature.split('|'));
  }, [savedMissionIdsSignature]);

  const pendingPromptDrafts = useMemo(
    () =>
      allDrafts.filter(
        (d) =>
          promptQueueIds.includes(d.missionId) &&
          !savedMissionIds.has(d.missionId) &&
          !dismissedIds.has(d.missionId)
      ),
    [allDrafts, promptQueueIds, savedMissionIds, dismissedIds]
  );

  const availableDrafts = useMemo(
    () => allDrafts.filter((d) => !savedMissionIds.has(d.missionId)),
    [allDrafts, savedMissionIds]
  );

  return {
    isLiveApiSupported,
    liveBlockReason,
    telemetry,
    allDrafts,
    availableDrafts,
    pendingPromptDrafts,
    connectLiveLog,
    loadSnapshotFile,
    ingestBridgeLogChunk,
    clearBridgeLog,
    disconnectLog,
    dismissPrompt,
    dismissAllPrompts,
    markDraftAdded,
  };
}
