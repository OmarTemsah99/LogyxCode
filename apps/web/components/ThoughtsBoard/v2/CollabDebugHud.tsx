'use client';

import React, { useEffect, useState } from 'react';
import {
  attachWindowDebugHandle,
  COLLAB_DEBUG_TOGGLE_EVENT,
  detectTraceOsLabel,
  exportCollabTraceJson,
  getCollabDebugSnapshot,
  isCollabDebugEnabled,
  recordLongTask,
  resetCollabDebug,
  setCollabDebugEnabled,
  startCollabRecording,
  stopCollabRecording,
  subscribeCollabDebug,
  type CollabDebugSnapshot,
  type CollabTraceContext,
} from './collabDiagnostics';

export interface CollabDebugHudProps {
  readonly traceContext?: CollabTraceContext;
}

const HUD_REFRESH_THROTTLE_MS = 150;

function formatMs(value: number | null): string {
  return value === null ? '-' : `${value}ms`;
}

function renderMetricRow(label: string, value: string): React.ReactElement {
  return (
    <React.Fragment key={label}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </React.Fragment>
  );
}

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback.
    }
  }
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', 'true');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  textarea.remove();
  return ok;
}

function downloadTraceJson(json: string): void {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return;
  }
  const os = detectTraceOsLabel();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `logyx-collab-trace-${os}-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function isToggleShortcut(e: KeyboardEvent): boolean {
  return (
    (e.metaKey || e.ctrlKey) &&
    e.shiftKey &&
    e.altKey &&
    e.key.toLowerCase() === 'd'
  );
}

export function CollabDebugHud({
  traceContext,
}: CollabDebugHudProps = {}): React.ReactElement | null {
  const [enabled, setEnabled] = useState(false);
  const [copied, setCopied] = useState(false);
  const [snapshot, setSnapshot] = useState<CollabDebugSnapshot>(() =>
    getCollabDebugSnapshot(),
  );

  useEffect(() => {
    setEnabled(isCollabDebugEnabled());
    const handleToggle = (event: Event): void => {
      const detail = (event as CustomEvent<{ readonly enabled?: boolean }>).detail;
      setEnabled(
        typeof detail?.enabled === 'boolean'
          ? detail.enabled
          : isCollabDebugEnabled(),
      );
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (!isToggleShortcut(event)) return;
      event.preventDefault();
      setCollabDebugEnabled(!isCollabDebugEnabled());
    };
    window.addEventListener(COLLAB_DEBUG_TOGGLE_EVENT, handleToggle);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener(COLLAB_DEBUG_TOGGLE_EVENT, handleToggle);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    attachWindowDebugHandle();
    setSnapshot(getCollabDebugSnapshot());
    let pendingTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeCollabDebug(() => {
      if (pendingTimer !== null) return;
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
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !snapshot.isRecording) return undefined;
    if (
      typeof PerformanceObserver === 'undefined' ||
      !PerformanceObserver.supportedEntryTypes?.includes('longtask')
    ) {
      return undefined;
    }
    let observer: PerformanceObserver | null = null;
    try {
      observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          recordLongTask(entry.duration);
        }
      });
      observer.observe({ type: 'longtask', buffered: false });
    } catch {
      observer = null;
    }
    return () => {
      observer?.disconnect();
    };
  }, [enabled, snapshot.isRecording]);

  if (!enabled) {
    return null;
  }

  const handleCopy = async (): Promise<void> => {
    const json = exportCollabTraceJson(traceContext);
    const ok = await copyTextWithFallback(json);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const handleSave = (): void => {
    downloadTraceJson(exportCollabTraceJson(traceContext));
  };

  const handleToggleRecording = (): void => {
    if (snapshot.isRecording) {
      stopCollabRecording();
    } else {
      startCollabRecording();
    }
    setSnapshot(getCollabDebugSnapshot());
  };

  const rows: ReadonlyArray<readonly [string, string]> = [
    ['Drag p95/max', `${formatMs(snapshot.dragFrameP95Ms)}/${formatMs(snapshot.dragFrameMaxMs)}`],
    ['Live tx / stale', `${snapshot.liveTransformTxCount}/${snapshot.staleLiveTransformTxCount}`],
    ['Live rx / dup', `${snapshot.liveTransformRxCount}/${snapshot.duplicateLiveTransformRxCount}`],
    [
      'Rx Δ p50/p95',
      `${formatMs(snapshot.liveTransformRxIntervalP50Ms)}/${formatMs(snapshot.liveTransformRxIntervalP95Ms)}`,
    ],
    ['Jitter / underrun', `${formatMs(snapshot.jitterBufferMs)}/${snapshot.jitterBufferUnderrunCount}`],
    ['RAF max / jumps', `${formatMs(snapshot.rafGapMaxMs)}/${snapshot.remoteJumpCount}`],
    ['LongTasks / max', `${snapshot.longTaskCount}/${formatMs(snapshot.longTaskMaxMs)}`],
    ['Presence tx/rx', `${snapshot.presenceTxCount}/${snapshot.presenceRxCount}`],
    ['Ops RTT last/max', `${formatMs(snapshot.lastOpsRttMs)}/${formatMs(snapshot.maxOpsRttMs)}`],
    ['Cloud RTT', `${formatMs(snapshot.cloudOpsRttLastMs)}/${formatMs(snapshot.cloudOpsRttMaxMs)}`],
    [
      'Refetch run/skip',
      `${snapshot.desktopLiveRefetchExecutedCount}/${snapshot.desktopLiveRefetchSkippedCount}`,
    ],
    ['Events', `${snapshot.recordedEventCount}/500`],
  ];

  return (
    <aside
      data-testid="collab-debug-hud"
      aria-label="Collaboration diagnostics"
      className="pointer-events-auto fixed right-4 bottom-4 z-50 w-72 rounded-lg border border-border bg-popover p-2.5 font-mono text-[11px] leading-snug text-popover-foreground shadow-md"
    >
      <div className="mb-1.5 flex items-center justify-between gap-1 border-b border-border pb-1.5">
        <span className="font-semibold tracking-tight">Collab Debug</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="collab-debug-record"
            onClick={handleToggleRecording}
            className={
              snapshot.isRecording
                ? 'rounded bg-destructive px-1.5 py-0.5 text-[10px] font-medium text-destructive-foreground transition-colors'
                : 'rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-popover-foreground transition-colors hover:bg-accent'
            }
          >
            {snapshot.isRecording ? 'Stop' : 'Rec'}
          </button>
          <button
            type="button"
            data-testid="collab-debug-copy"
            onClick={() => void handleCopy()}
            className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:text-popover-foreground"
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            data-testid="collab-debug-save"
            onClick={handleSave}
            className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:text-popover-foreground"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => resetCollabDebug()}
            className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:text-popover-foreground"
          >
            Reset
          </button>
          <button
            type="button"
            aria-label="Close collaboration diagnostics"
            onClick={() => setCollabDebugEnabled(false)}
            className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:text-popover-foreground"
          >
            ×
          </button>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-2 gap-y-0.5">
        {rows.map(([label, value]) => renderMetricRow(label, value))}
      </dl>
    </aside>
  );
}
