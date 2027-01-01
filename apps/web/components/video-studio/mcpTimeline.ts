import { ease, easeInOutQuart, kf, seg } from './timeline';

// Exact linear-fit beat grid for Mixkit #732 ("Pop Track 06", trimmed from 31.039s).
// 124.0 BPM, period = 60 / 124 = 0.483871s. Beat 4 = 1.935s (exact kick drop).
export const MCP_BPM = 124.0;
export const MCP_PERIOD = 60 / MCP_BPM;
export const MB = (n: number): number => n * MCP_PERIOD;
export const MCP_TOTAL_BEATS = 80;
export const MCP_DURATION = Number((MCP_TOTAL_BEATS * MCP_PERIOD).toFixed(3)); // 38.710s

export type WorkspaceViewId = 'graph' | 'editor' | 'canvas' | 'kanban';

export interface McpSplitCameraState {
  readonly scale: number;
  readonly tx: number;
  readonly ty: number;
  readonly tilt: number;
}

export interface DividerSeamGlowState {
  readonly active: boolean;
  readonly intensity: number;
  readonly y: number;
  readonly color: string;
}

export interface McpSyncPillState {
  readonly visible: boolean;
  readonly label: string;
  readonly opacity: number;
  readonly color: string;
}

export const SPLIT_PROMPT_TEXT =
  'Checkout p99 spiked to 420ms. Trace the blast radius in our graph, patch the Edge Gateway RFC with the Redis + circuit-breaker fix, update Team Thoughts, and move ENG-142 to In Review.';

export const MCP_AGENT_SUMMARY_TEXT =
  'Incident mitigation complete — traced 4 dependencies in Knowledge Graph, patched Edge Gateway RFC (Refs 7→9), wired Redis + Circuit Breaker on Team Thoughts, and moved ENG-142 to In Review.';

const camScale = kf([
  [MB(0), 1.0],
  [MB(4.2), 1.0, ease],
  [MB(6.4), 1.07, easeInOutQuart],
  [MB(9.5), 1.07, ease],
  [MB(12.2), 1.01, easeInOutQuart],
  [MB(22.0), 1.02, easeInOutQuart],
  [MB(34.5), 1.02, easeInOutQuart],
  [MB(49.0), 1.02, easeInOutQuart],
  [MB(62.5), 1.01, easeInOutQuart],
  [MB(69.2), 0.9, easeInOutQuart],
  [MB(80.0), 0.9, ease],
]);

const camTx = kf([
  [MB(0), 0],
  [MB(4.2), 0, ease],
  [MB(6.4), 44, easeInOutQuart],
  [MB(9.5), 44, ease],
  [MB(12.2), -8, easeInOutQuart],
  [MB(22.0), -12, easeInOutQuart],
  [MB(34.5), -12, easeInOutQuart],
  [MB(49.0), -14, easeInOutQuart],
  [MB(62.5), -10, easeInOutQuart],
  [MB(69.2), 0, easeInOutQuart],
  [MB(80.0), 0, ease],
]);

const camTy = kf([
  [MB(0), 0],
  [MB(4.2), 0, ease],
  [MB(6.4), -28, easeInOutQuart],
  [MB(9.5), -28, ease],
  [MB(12.2), 0, easeInOutQuart],
  [MB(62.5), 0, ease],
  [MB(69.2), 4, easeInOutQuart],
  [MB(80.0), 4, ease],
]);

const camTilt = kf([
  [MB(0), 0],
  [MB(62.5), 0, ease],
  [MB(69.2), 7, easeInOutQuart],
  [MB(80.0), 7, ease],
]);

export function getMcpSplitCamera(t: number): McpSplitCameraState {
  return {
    scale: camScale(t),
    tx: camTx(t),
    ty: camTy(t),
    tilt: camTilt(t),
  };
}

export function getActiveWorkspaceView(t: number): WorkspaceViewId {
  if (t < MB(22.5)) return 'graph';
  if (t < MB(35.0)) return 'editor';
  if (t < MB(49.5)) return 'canvas';
  return 'kanban';
}

interface SeamWindow {
  readonly start: number;
  readonly end: number;
  readonly y: number;
  readonly color: string;
}

const SEAM_WINDOWS: readonly SeamWindow[] = [
  { start: MB(12.0), end: MB(19.0), y: 330, color: '#6155F5' },
  { start: MB(23.5), end: MB(31.2), y: 410, color: '#10B981' },
  { start: MB(36.0), end: MB(46.0), y: 490, color: '#38BDF8' },
  { start: MB(50.5), end: MB(59.5), y: 560, color: '#A855F7' },
];

export function getDividerSeamGlow(t: number): DividerSeamGlowState {
  for (const win of SEAM_WINDOWS) {
    if (t >= win.start && t <= win.end) {
      const fadeIn = seg(t, win.start, win.start + 0.45);
      const fadeOut = 1 - seg(t, win.end - 0.55, win.end);
      const breathe = 0.72 + 0.28 * Math.sin((t - win.start) * 5.2);
      return {
        active: true,
        intensity: Math.min(fadeIn, fadeOut) * breathe,
        y: win.y,
        color: win.color,
      };
    }
  }
  return {
    active: false,
    intensity: 0,
    y: 410,
    color: '#6155F5',
  };
}

const SYNC_WINDOWS: readonly {
  readonly start: number;
  readonly end: number;
  readonly label: string;
  readonly color: string;
}[] = [
  { start: MB(11.8), end: MB(19.2), label: 'get_document_backlinks', color: '#8B85F9' },
  { start: MB(23.0), end: MB(31.6), label: 'update_document', color: '#34D399' },
  { start: MB(35.6), end: MB(46.4), label: 'upsert_board_elements', color: '#38BDF8' },
  { start: MB(50.0), end: MB(59.4), label: 'move_ticket + comment', color: '#C084FC' },
];

export function getActiveMcpSyncLabel(t: number): McpSyncPillState {
  for (const win of SYNC_WINDOWS) {
    if (t >= win.start && t <= win.end) {
      const fadeIn = seg(t, win.start, win.start + 0.35);
      const fadeOut = 1 - seg(t, win.end - 0.45, win.end);
      return {
        visible: true,
        label: win.label,
        opacity: Math.min(fadeIn, fadeOut),
        color: win.color,
      };
    }
  }
  return { visible: false, label: '', opacity: 0, color: '#8B85F9' };
}
