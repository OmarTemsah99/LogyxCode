'use client';

export type DesktopSyncTriggerKind = 'immediate' | 'board-ws-throttled';
export type DesktopLiveRefetchAction = 'executed' | 'skipped-board-ws';

export interface RemoteTransformTickMetrics {
  readonly rafGapMs: number;
  readonly underruns: number;
  readonly jumps: number;
  readonly jitterBufferMs: number;
}

export interface CollabTraceContext {
  readonly boardId?: string;
  readonly isDesktop?: boolean;
  readonly elementCount?: number;
  readonly arrowCount?: number;
}

export interface CollabTraceEvent {
  readonly tMs: number;
  readonly type: string;
  readonly data?: Readonly<Record<string, unknown>>;
}

export interface CollabTraceExport {
  readonly schemaVersion: 1;
  readonly exportedAt: string;
  readonly environment: {
    readonly os: string;
    readonly userAgent: string;
    readonly devicePixelRatio: number | null;
    readonly isDesktop: boolean;
    readonly boardId: string | null;
    readonly elementCount: number | null;
    readonly arrowCount: number | null;
  };
  readonly summary: CollabDebugSnapshot;
  readonly events: readonly CollabTraceEvent[];
}

export interface CollabDebugSnapshot {
  readonly presenceTxCount: number;
  readonly presenceRxCount: number;
  readonly presenceErrorCount: number;
  readonly presenceOutOfOrderCount: number;
  readonly lastPresenceIntervalMs: number | null;
  readonly maxPresenceIntervalMs: number | null;
  readonly lastPresenceError: string | null;
  readonly lastPresenceTxAt: number | null;
  readonly lastPresenceRxAt: number | null;
  readonly opsTxCount: number;
  readonly opsRxCount: number;
  readonly opsResultCount: number;
  readonly lastOpsRttMs: number | null;
  readonly maxOpsRttMs: number | null;
  readonly cloudOpsRttLastMs: number | null;
  readonly cloudOpsRttMaxMs: number | null;
  readonly opsMergedCount: number;
  readonly opsRejectedCount: number;
  readonly echoSuppressedCount: number;
  readonly catchUpCount: number;
  readonly desktopSyncImmediateCount: number;
  readonly desktopSyncThrottledCount: number;
  readonly desktopLiveRefetchExecutedCount: number;
  readonly desktopLiveRefetchSkippedCount: number;
  readonly snapBackAnomalyCount: number;
  readonly lastSnapBackAnomaly: string | null;
  readonly dragFrameCount: number;
  readonly dragFrameLastMs: number | null;
  readonly dragFrameP95Ms: number | null;
  readonly dragFrameMaxMs: number | null;
  readonly liveTransformTxCount: number;
  readonly staleLiveTransformTxCount: number;
  readonly liveTransformRxCount: number;
  readonly duplicateLiveTransformRxCount: number;
  readonly liveTransformRxIntervalP50Ms: number | null;
  readonly liveTransformRxIntervalP95Ms: number | null;
  readonly liveTransformRxIntervalMaxMs: number | null;
  readonly jitterBufferMs: number | null;
  readonly jitterBufferUnderrunCount: number;
  readonly rafGapMaxMs: number | null;
  readonly remoteJumpCount: number;
  readonly longTaskCount: number;
  readonly longTaskMaxMs: number | null;
  readonly isRecording: boolean;
  readonly recordedEventCount: number;
}

interface MutableCollabDebugState {
  presenceTxCount: number;
  presenceRxCount: number;
  presenceErrorCount: number;
  presenceOutOfOrderCount: number;
  lastPresenceIntervalMs: number | null;
  maxPresenceIntervalMs: number | null;
  lastPresenceError: string | null;
  lastPresenceTxAt: number | null;
  lastPresenceRxAt: number | null;
  opsTxCount: number;
  opsRxCount: number;
  opsResultCount: number;
  lastOpsRttMs: number | null;
  maxOpsRttMs: number | null;
  cloudOpsRttLastMs: number | null;
  cloudOpsRttMaxMs: number | null;
  opsMergedCount: number;
  opsRejectedCount: number;
  echoSuppressedCount: number;
  catchUpCount: number;
  desktopSyncImmediateCount: number;
  desktopSyncThrottledCount: number;
  desktopLiveRefetchExecutedCount: number;
  desktopLiveRefetchSkippedCount: number;
  snapBackAnomalyCount: number;
  lastSnapBackAnomaly: string | null;
  dragFrameCount: number;
  dragFrameLastMs: number | null;
  dragFrameMaxMs: number | null;
  liveTransformTxCount: number;
  staleLiveTransformTxCount: number;
  liveTransformRxCount: number;
  duplicateLiveTransformRxCount: number;
  liveTransformRxIntervalMaxMs: number | null;
  jitterBufferMs: number | null;
  jitterBufferUnderrunCount: number;
  rafGapMaxMs: number | null;
  remoteJumpCount: number;
  longTaskCount: number;
  longTaskMaxMs: number | null;
}

declare global {
  interface Window {
    __LOGYX_COLLAB_DEBUG__?: {
      readonly getSnapshot: () => CollabDebugSnapshot;
      readonly reset: () => void;
      readonly setEnabled: (enabled: boolean) => void;
      readonly startRecording: () => void;
      readonly stopRecording: () => void;
      readonly exportTraceJson: (context?: CollabTraceContext) => string;
    };
  }
}

export const COLLAB_DEBUG_TOGGLE_EVENT = 'logyx:collab-debug-toggle';

const STORAGE_KEY = 'logyx_collab_debug';
const MAX_PERCENTILE_SAMPLES = 120;
const MAX_TRACE_EVENTS = 500;

function createInitialState(): MutableCollabDebugState {
  return {
    presenceTxCount: 0,
    presenceRxCount: 0,
    presenceErrorCount: 0,
    presenceOutOfOrderCount: 0,
    lastPresenceIntervalMs: null,
    maxPresenceIntervalMs: null,
    lastPresenceError: null,
    lastPresenceTxAt: null,
    lastPresenceRxAt: null,
    opsTxCount: 0,
    opsRxCount: 0,
    opsResultCount: 0,
    lastOpsRttMs: null,
    maxOpsRttMs: null,
    cloudOpsRttLastMs: null,
    cloudOpsRttMaxMs: null,
    opsMergedCount: 0,
    opsRejectedCount: 0,
    echoSuppressedCount: 0,
    catchUpCount: 0,
    desktopSyncImmediateCount: 0,
    desktopSyncThrottledCount: 0,
    desktopLiveRefetchExecutedCount: 0,
    desktopLiveRefetchSkippedCount: 0,
    snapBackAnomalyCount: 0,
    lastSnapBackAnomaly: null,
    dragFrameCount: 0,
    dragFrameLastMs: null,
    dragFrameMaxMs: null,
    liveTransformTxCount: 0,
    staleLiveTransformTxCount: 0,
    liveTransformRxCount: 0,
    duplicateLiveTransformRxCount: 0,
    liveTransformRxIntervalMaxMs: null,
    jitterBufferMs: null,
    jitterBufferUnderrunCount: 0,
    rafGapMaxMs: null,
    remoteJumpCount: 0,
    longTaskCount: 0,
    longTaskMaxMs: null,
  };
}

let state: MutableCollabDebugState = createInitialState();
let dragFrameSamples: number[] = [];
let liveTransformRxIntervalSamples: number[] = [];
let traceEvents: CollabTraceEvent[] = [];
let recording = false;
let recordingStartedAt = 0;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function pushSample(samples: number[], value: number): void {
  samples.push(value);
  if (samples.length > MAX_PERCENTILE_SAMPLES) {
    samples.shift();
  }
}

function computePercentile(samples: readonly number[], p: number): number | null {
  if (samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return Math.round(sorted[idx]! * 10) / 10;
}

function roundMs(value: number, decimals = 1): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function pushTraceEvent(type: string, data?: Readonly<Record<string, unknown>>): void {
  if (!recording) return;
  const tMs = Math.max(0, Date.now() - recordingStartedAt);
  traceEvents.push(data ? { tMs, type, data } : { tMs, type });
  if (traceEvents.length > MAX_TRACE_EVENTS) {
    traceEvents.shift();
  }
}

function formatErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

export function detectTraceOsLabel(): string {
  if (typeof navigator === 'undefined') return 'unknown';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac')) return 'macos';
  if (ua.includes('linux')) return 'linux';
  return 'web';
}

export function recordPresenceTx(hasTransforms = false): void {
  state.presenceTxCount += 1;
  state.lastPresenceTxAt = Date.now();
  if (hasTransforms) {
    pushTraceEvent('presence_tx', { hasTransforms: true });
  }
  notifyListeners();
}

export function recordPresenceRx(hasTransforms = false): void {
  state.presenceRxCount += 1;
  state.lastPresenceRxAt = Date.now();
  if (hasTransforms) {
    pushTraceEvent('presence_rx', { hasTransforms: true });
  }
  notifyListeners();
}

export function recordPresenceError(error: unknown): void {
  state.presenceErrorCount += 1;
  state.lastPresenceError = formatErrorMessage(error);
  pushTraceEvent('presence_error', { message: state.lastPresenceError });
  notifyListeners();
}

export function recordOpsTx(count = 1): void {
  state.opsTxCount += count;
  pushTraceEvent('ops_tx', { count });
  notifyListeners();
}

export function recordOpsRx(count = 1): void {
  state.opsRxCount += count;
  pushTraceEvent('ops_rx', { count });
  notifyListeners();
}

export function recordOpsResult(
  rttMs: number,
  mergedCount = 0,
  rejectedCount = 0,
): void {
  const safeRtt = roundMs(rttMs, 0);
  state.opsResultCount += 1;
  state.lastOpsRttMs = safeRtt;
  state.maxOpsRttMs =
    state.maxOpsRttMs === null ? safeRtt : Math.max(state.maxOpsRttMs, safeRtt);
  state.opsMergedCount += mergedCount;
  state.opsRejectedCount += rejectedCount;
  pushTraceEvent('ops_result', { rttMs: safeRtt, mergedCount, rejectedCount });
  notifyListeners();
}

export function recordPresenceInterval(intervalMs: number): void {
  const safeMs = roundMs(intervalMs, 0);
  state.lastPresenceIntervalMs = safeMs;
  state.maxPresenceIntervalMs =
    state.maxPresenceIntervalMs === null
      ? safeMs
      : Math.max(state.maxPresenceIntervalMs, safeMs);
  notifyListeners();
}

export function recordPresenceOutOfOrder(): void {
  state.presenceOutOfOrderCount += 1;
  pushTraceEvent('presence_ooo');
  notifyListeners();
}

export function recordCloudOpsRtt(rttMs: number): void {
  const safeRtt = roundMs(rttMs, 0);
  state.cloudOpsRttLastMs = safeRtt;
  state.cloudOpsRttMaxMs =
    state.cloudOpsRttMaxMs === null
      ? safeRtt
      : Math.max(state.cloudOpsRttMaxMs, safeRtt);
  pushTraceEvent('cloud_ops_rtt', { rttMs: safeRtt });
  notifyListeners();
}

export function recordEchoSuppressed(count = 1): void {
  state.echoSuppressedCount += count;
  notifyListeners();
}

export function recordCatchUp(): void {
  state.catchUpCount += 1;
  pushTraceEvent('catch_up');
  notifyListeners();
}

export function recordDesktopSyncTrigger(kind: DesktopSyncTriggerKind): void {
  if (kind === 'board-ws-throttled') {
    state.desktopSyncThrottledCount += 1;
  } else {
    state.desktopSyncImmediateCount += 1;
  }
  pushTraceEvent('desktop_sync_trigger', { kind });
  notifyListeners();
}

export function recordDesktopLiveRefetch(
  action: DesktopLiveRefetchAction,
  entityTypes?: readonly string[],
): void {
  if (action === 'skipped-board-ws') {
    state.desktopLiveRefetchSkippedCount += 1;
  } else {
    state.desktopLiveRefetchExecutedCount += 1;
  }
  pushTraceEvent('desktop_refetch', { action, entityTypes: entityTypes ?? [] });
  notifyListeners();
}

export function recordSnapBackAnomaly(detail: string): void {
  state.snapBackAnomalyCount += 1;
  state.lastSnapBackAnomaly = detail;
  pushTraceEvent('snap_back', { detail });
  notifyListeners();
}

export function recordDragFrame(frameMs: number, movedCount: number): void {
  const safeMs = roundMs(frameMs, 2);
  state.dragFrameCount += 1;
  state.dragFrameLastMs = safeMs;
  state.dragFrameMaxMs =
    state.dragFrameMaxMs === null ? safeMs : Math.max(state.dragFrameMaxMs, safeMs);
  pushSample(dragFrameSamples, safeMs);
  if (safeMs >= 4 || state.dragFrameCount % 5 === 0) {
    pushTraceEvent('drag_frame', { frameMs: safeMs, movedCount });
  }
  notifyListeners();
}

export function recordLiveTransformTx(count: number, stale: boolean): void {
  state.liveTransformTxCount += 1;
  if (stale) {
    state.staleLiveTransformTxCount += 1;
  }
  pushTraceEvent('live_transform_tx', { count, stale });
  notifyListeners();
}

export function recordLiveTransformRx(
  intervalMs: number | null,
  duplicate: boolean,
): void {
  state.liveTransformRxCount += 1;
  if (duplicate) {
    state.duplicateLiveTransformRxCount += 1;
  }
  if (intervalMs !== null) {
    const safeMs = roundMs(intervalMs, 0);
    state.liveTransformRxIntervalMaxMs =
      state.liveTransformRxIntervalMaxMs === null
        ? safeMs
        : Math.max(state.liveTransformRxIntervalMaxMs, safeMs);
    pushSample(liveTransformRxIntervalSamples, safeMs);
  }
  if (duplicate || (intervalMs !== null && intervalMs >= 50) || state.liveTransformRxCount % 5 === 0) {
    pushTraceEvent('live_transform_rx', {
      intervalMs: intervalMs !== null ? roundMs(intervalMs, 0) : null,
      duplicate,
    });
  }
  notifyListeners();
}

export function recordRemoteTransformTick(metrics: RemoteTransformTickMetrics): void {
  const safeGap = roundMs(metrics.rafGapMs, 1);
  state.jitterBufferMs = roundMs(metrics.jitterBufferMs, 0);
  state.jitterBufferUnderrunCount += metrics.underruns;
  state.remoteJumpCount += metrics.jumps;
  state.rafGapMaxMs =
    state.rafGapMaxMs === null ? safeGap : Math.max(state.rafGapMaxMs, safeGap);
  if (metrics.underruns > 0 || metrics.jumps > 0 || safeGap >= 40) {
    pushTraceEvent('remote_tick_anomaly', {
      rafGapMs: safeGap,
      underruns: metrics.underruns,
      jumps: metrics.jumps,
      jitterBufferMs: state.jitterBufferMs,
    });
  }
  notifyListeners();
}

export function recordLongTask(durationMs: number): void {
  const safeMs = roundMs(durationMs, 1);
  state.longTaskCount += 1;
  state.longTaskMaxMs =
    state.longTaskMaxMs === null ? safeMs : Math.max(state.longTaskMaxMs, safeMs);
  pushTraceEvent('long_task', { durationMs: safeMs });
  notifyListeners();
}

export function startCollabRecording(): void {
  traceEvents = [];
  recording = true;
  recordingStartedAt = Date.now();
  pushTraceEvent('recording_started');
  notifyListeners();
}

export function stopCollabRecording(): void {
  if (recording) {
    pushTraceEvent('recording_stopped');
    recording = false;
    notifyListeners();
  }
}

export function isCollabRecording(): boolean {
  return recording;
}

export function getCollabDebugSnapshot(): CollabDebugSnapshot {
  return {
    ...state,
    dragFrameP95Ms: computePercentile(dragFrameSamples, 95),
    liveTransformRxIntervalP50Ms: computePercentile(liveTransformRxIntervalSamples, 50),
    liveTransformRxIntervalP95Ms: computePercentile(liveTransformRxIntervalSamples, 95),
    isRecording: recording,
    recordedEventCount: traceEvents.length,
  };
}

export function exportCollabTraceJson(context: CollabTraceContext = {}): string {
  const payload: CollabTraceExport = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    environment: {
      os: detectTraceOsLabel(),
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
      devicePixelRatio:
        typeof window !== 'undefined' && typeof window.devicePixelRatio === 'number'
          ? window.devicePixelRatio
          : null,
      isDesktop: Boolean(context.isDesktop),
      boardId: context.boardId ?? null,
      elementCount: context.elementCount ?? null,
      arrowCount: context.arrowCount ?? null,
    },
    summary: getCollabDebugSnapshot(),
    events: [...traceEvents],
  };
  return JSON.stringify(payload, null, 2);
}

export function resetCollabDebug(): void {
  state = createInitialState();
  dragFrameSamples = [];
  liveTransformRxIntervalSamples = [];
  traceEvents = [];
  recording = false;
  recordingStartedAt = 0;
  notifyListeners();
}

export function subscribeCollabDebug(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isCollabDebugEnabled(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('collabDebug') === '1') {
      return true;
    }
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setCollabDebugEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (enabled) {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted webviews.
  }
  window.dispatchEvent(
    new CustomEvent(COLLAB_DEBUG_TOGGLE_EVENT, { detail: { enabled } }),
  );
}

export function attachWindowDebugHandle(): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.__LOGYX_COLLAB_DEBUG__ = {
    getSnapshot: getCollabDebugSnapshot,
    reset: resetCollabDebug,
    setEnabled: setCollabDebugEnabled,
    startRecording: startCollabRecording,
    stopRecording: stopCollabRecording,
    exportTraceJson: exportCollabTraceJson,
  };
}

attachWindowDebugHandle();

export { CollabDebugHud, type CollabDebugHudProps } from './CollabDebugHud';
