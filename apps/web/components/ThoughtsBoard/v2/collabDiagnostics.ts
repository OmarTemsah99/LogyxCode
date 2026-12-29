'use client';

import React, { useEffect, useState } from 'react';

export type DesktopSyncTriggerKind = 'immediate' | 'board-ws-throttled';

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
  readonly snapBackAnomalyCount: number;
  readonly lastSnapBackAnomaly: string | null;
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
  snapBackAnomalyCount: number;
  lastSnapBackAnomaly: string | null;
}

declare global {
  interface Window {
    __LOGYX_COLLAB_DEBUG__?: {
      readonly getSnapshot: () => CollabDebugSnapshot;
      readonly reset: () => void;
    };
  }
}

const STORAGE_KEY = 'logyx_collab_debug';
const HUD_REFRESH_THROTTLE_MS = 150;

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
    snapBackAnomalyCount: 0,
    lastSnapBackAnomaly: null,
  };
}

let state: MutableCollabDebugState = createInitialState();
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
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

export function recordPresenceTx(): void {
  state.presenceTxCount += 1;
  state.lastPresenceTxAt = Date.now();
  notifyListeners();
}

export function recordPresenceRx(): void {
  state.presenceRxCount += 1;
  state.lastPresenceRxAt = Date.now();
  notifyListeners();
}

export function recordPresenceError(error: unknown): void {
  state.presenceErrorCount += 1;
  state.lastPresenceError = formatErrorMessage(error);
  notifyListeners();
}

export function recordOpsTx(count = 1): void {
  state.opsTxCount += count;
  notifyListeners();
}

export function recordOpsRx(count = 1): void {
  state.opsRxCount += count;
  notifyListeners();
}

export function recordOpsResult(
  rttMs: number,
  mergedCount = 0,
  rejectedCount = 0,
): void {
  const safeRtt = Number.isFinite(rttMs) && rttMs >= 0 ? Math.round(rttMs) : 0;
  state.opsResultCount += 1;
  state.lastOpsRttMs = safeRtt;
  state.maxOpsRttMs =
    state.maxOpsRttMs === null ? safeRtt : Math.max(state.maxOpsRttMs, safeRtt);
  state.opsMergedCount += mergedCount;
  state.opsRejectedCount += rejectedCount;
  notifyListeners();
}

export function recordPresenceInterval(intervalMs: number): void {
  const safeMs =
    Number.isFinite(intervalMs) && intervalMs >= 0 ? Math.round(intervalMs) : 0;
  state.lastPresenceIntervalMs = safeMs;
  state.maxPresenceIntervalMs =
    state.maxPresenceIntervalMs === null
      ? safeMs
      : Math.max(state.maxPresenceIntervalMs, safeMs);
  notifyListeners();
}

export function recordPresenceOutOfOrder(): void {
  state.presenceOutOfOrderCount += 1;
  notifyListeners();
}

export function recordCloudOpsRtt(rttMs: number): void {
  const safeRtt = Number.isFinite(rttMs) && rttMs >= 0 ? Math.round(rttMs) : 0;
  state.cloudOpsRttLastMs = safeRtt;
  state.cloudOpsRttMaxMs =
    state.cloudOpsRttMaxMs === null
      ? safeRtt
      : Math.max(state.cloudOpsRttMaxMs, safeRtt);
  notifyListeners();
}

export function recordEchoSuppressed(count = 1): void {
  state.echoSuppressedCount += count;
  notifyListeners();
}

export function recordCatchUp(): void {
  state.catchUpCount += 1;
  notifyListeners();
}

export function recordDesktopSyncTrigger(kind: DesktopSyncTriggerKind): void {
  if (kind === 'board-ws-throttled') {
    state.desktopSyncThrottledCount += 1;
  } else {
    state.desktopSyncImmediateCount += 1;
  }
  notifyListeners();
}

export function recordSnapBackAnomaly(detail: string): void {
  state.snapBackAnomalyCount += 1;
  state.lastSnapBackAnomaly = detail;
  notifyListeners();
}

export function getCollabDebugSnapshot(): CollabDebugSnapshot {
  return { ...state };
}

export function resetCollabDebug(): void {
  state = createInitialState();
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

function attachWindowDebugHandle(): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.__LOGYX_COLLAB_DEBUG__ = {
    getSnapshot: getCollabDebugSnapshot,
    reset: resetCollabDebug,
  };
}

attachWindowDebugHandle();

function renderMetricRow(
  label: string,
  value: string,
): React.ReactElement {
  return React.createElement(
    React.Fragment,
    { key: label },
    React.createElement('dt', { className: 'text-muted-foreground' }, label),
    React.createElement('dd', { className: 'text-right tabular-nums' }, value),
  );
}

export function CollabDebugHud(): React.ReactElement | null {
  const [enabled, setEnabled] = useState(false);
  const [snapshot, setSnapshot] = useState<CollabDebugSnapshot>(() =>
    getCollabDebugSnapshot(),
  );

  useEffect(() => {
    const active = isCollabDebugEnabled();
    setEnabled(active);
    if (!active) {
      return undefined;
    }
    attachWindowDebugHandle();
    setSnapshot(getCollabDebugSnapshot());
    let pendingTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeCollabDebug(() => {
      if (pendingTimer !== null) {
        return;
      }
      pendingTimer = setTimeout(() => {
        pendingTimer = null;
        setSnapshot(getCollabDebugSnapshot());
      }, HUD_REFRESH_THROTTLE_MS);
    });
    return () => {
      unsubscribe();
      if (pendingTimer !== null) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
      }
    };
  }, []);

  if (!enabled) {
    return null;
  }

  const rows: ReadonlyArray<readonly [string, string]> = [
    ['Presence tx/rx', `${snapshot.presenceTxCount}/${snapshot.presenceRxCount}`],
    ['Presence err', String(snapshot.presenceErrorCount)],
    [
      'Pres OOO / maxΔ',
      `${snapshot.presenceOutOfOrderCount}/${snapshot.maxPresenceIntervalMs ?? '-'}ms`,
    ],
    ['Ops tx/rx', `${snapshot.opsTxCount}/${snapshot.opsRxCount}`],
    [
      'Ops RTT last/max',
      `${snapshot.lastOpsRttMs ?? '-'}ms/${snapshot.maxOpsRttMs ?? '-'}ms`,
    ],
    [
      'Cloud RTT',
      `${snapshot.cloudOpsRttLastMs ?? '-'}ms/${snapshot.cloudOpsRttMaxMs ?? '-'}ms`,
    ],
    ['Merged/Rejected', `${snapshot.opsMergedCount}/${snapshot.opsRejectedCount}`],
    [
      'Echo sup / CatchUp',
      `${snapshot.echoSuppressedCount}/${snapshot.catchUpCount}`,
    ],
    [
      'Sync imm/throt',
      `${snapshot.desktopSyncImmediateCount}/${snapshot.desktopSyncThrottledCount}`,
    ],
    ['Snap-backs', String(snapshot.snapBackAnomalyCount)],
  ];

  return React.createElement(
    'aside',
    {
      'data-testid': 'collab-debug-hud',
      'aria-label': 'Collaboration diagnostics',
      className:
        'pointer-events-auto fixed right-4 bottom-4 z-50 w-64 rounded-lg border border-border bg-popover p-2.5 font-mono text-[11px] leading-snug text-popover-foreground shadow-md',
    },
    React.createElement(
      'div',
      {
        className:
          'mb-1.5 flex items-center justify-between border-b border-border pb-1',
      },
      React.createElement(
        'span',
        { className: 'font-semibold tracking-tight' },
        'Collab Debug',
      ),
      React.createElement(
        'button',
        {
          type: 'button',
          onClick: () => resetCollabDebug(),
          className:
            'rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:text-popover-foreground',
        },
        'Reset',
      ),
    ),
    React.createElement(
      'dl',
      { className: 'grid grid-cols-2 gap-x-2 gap-y-0.5' },
      ...rows.map(([label, value]) => renderMetricRow(label, value)),
    ),
  );
}
