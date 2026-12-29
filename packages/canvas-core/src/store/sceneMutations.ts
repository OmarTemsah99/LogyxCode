import {
  canSetParent,
  findContainingContainer,
  getSubtreeIds,
} from '../hierarchy/hierarchy.js';
import type { ElementOp } from '../history/history.js';
import {
  COMPACT_CONTAINER_SIZE,
  generateNonce,
  type ArrowElement,
  type CanvasElement,
  type ContainerElement,
  type FieldClockGroup,
  type FieldClocks,
  type Point,
} from '../model/types.js';
import { compareFractionalIndex, generateKeyBetween } from '../ordering/fractionalIndex.js';

const GROUP_KEYS_MAP: Readonly<Record<FieldClockGroup, readonly string[]>> = {
  geom: [
    'x',
    'y',
    'width',
    'height',
    'angle',
    'points',
    'controlPoint',
    'startBinding',
    'endBinding',
    'routing',
    'pressures',
  ],
  style: ['style'],
  text: ['title', 'text', 'label'],
  layout: ['parentId', 'index', 'collapsed', 'expandedSize', 'locked'],
};

const ALL_FIELD_GROUPS: readonly FieldClockGroup[] = [
  'geom',
  'style',
  'text',
  'layout',
];

export function detectChangedFieldGroups(
  before: CanvasElement,
  patch: Partial<CanvasElement>,
): FieldClockGroup[] {
  const bRec = before as unknown as Record<string, unknown>;
  const pRec = patch as unknown as Record<string, unknown>;
  const changed: FieldClockGroup[] = [];
  for (const group of ALL_FIELD_GROUPS) {
    const keys = GROUP_KEYS_MAP[group];
    const hasDiff = keys.some(
      (key) => Object.prototype.hasOwnProperty.call(pRec, key) && pRec[key] !== bRec[key],
    );
    if (hasDiff) {
      changed.push(group);
    }
  }
  return changed;
}

let lastHlcMs = 0;
const HLC_FUTURE_CAP_MS = 60_000;

export function nextHlcMs(observedMax = 0): number {
  const physicalNow = Date.now();
  const safeObserved =
    Number.isFinite(observedMax) && observedMax > 0
      ? Math.min(observedMax, physicalNow + HLC_FUTURE_CAP_MS)
      : 0;
  lastHlcMs = Math.max(physicalNow, safeObserved + 1, lastHlcMs + 1);
  return lastHlcMs;
}

export function observeHlcClocks(clocks: FieldClocks | undefined): void {
  if (!clocks) return;
  const maxSafe = Date.now() + HLC_FUTURE_CAP_MS;
  for (const group of ALL_FIELD_GROUPS) {
    const val = clocks[group];
    if (typeof val === 'number' && Number.isFinite(val) && val > lastHlcMs) {
      lastHlcMs = Math.min(val, maxSafe);
    }
  }
}

export function resetHlcForTests(): void {
  lastHlcMs = 0;
}

export function mergeFieldClocks(
  existing: FieldClocks | undefined,
  groups: readonly FieldClockGroup[],
  nowMs?: number,
): FieldClocks {
  const next: Partial<Record<FieldClockGroup, number>> = existing ? { ...existing } : {};
  let observedMax = nowMs ?? 0;
  if (existing) {
    for (const group of ALL_FIELD_GROUPS) {
      const val = existing[group];
      if (typeof val === 'number' && Number.isFinite(val) && val > observedMax) {
        observedMax = val;
      }
    }
  }
  const tick = nowMs !== undefined ? Math.max(nowMs, observedMax) : nextHlcMs(observedMax);
  for (const group of groups) {
    next[group] = Math.max(next[group] ?? 0, tick);
  }
  return next;
}

export interface BumpElementVersionOptions {
  readonly bumpVersion?: boolean;
  readonly groups?: readonly FieldClockGroup[];
}

export function bumpElementVersion<T extends CanvasElement>(
  element: T,
  patch: Partial<T>,
  options?: BumpElementVersionOptions,
): T {
  const shouldBump = options?.bumpVersion ?? true;
  const groups = options?.groups ?? detectChangedFieldGroups(element, patch);
  const now = nextHlcMs();
  const nextFieldClocks =
    groups.length > 0 ? mergeFieldClocks(element.fieldClocks, groups, now) : element.fieldClocks;
  return {
    ...element,
    ...patch,
    ...(nextFieldClocks ? { fieldClocks: nextFieldClocks } : {}),
    version: shouldBump ? element.version + 1 : element.version,
    versionNonce: shouldBump ? generateNonce() : element.versionNonce,
    updatedAt: now,
  };
}

export function getNextTopIndex(elements: ReadonlyMap<string, CanvasElement>): string {
  let highest: string | null = null;
  for (const el of elements.values()) {
    if (el.isDeleted) continue;
    if (highest === null || compareFractionalIndex(el.index, highest) > 0) {
      highest = el.index;
    }
  }
  return generateKeyBetween(highest, null);
}

export function computeMoveOps(
  elements: ReadonlyMap<string, CanvasElement>,
  ids: readonly string[],
  delta: Point,
  options?: { readonly bumpVersion?: boolean },
): ElementOp[] {
  if (delta.x === 0 && delta.y === 0) return [];
  const moveSet = new Set<string>();
  for (const id of ids) {
    const el = elements.get(id);
    if (!el || el.isDeleted || el.locked) continue;
    moveSet.add(id);
    if (
      el.type === 'container' ||
      el.type === 'rect' ||
      el.type === 'ellipse' ||
      el.type === 'diamond'
    ) {
      for (const childId of getSubtreeIds(elements, id)) {
        moveSet.add(childId);
      }
    }
  }

  const ops: ElementOp[] = [];
  for (const id of moveSet) {
    const before = elements.get(id);
    if (!before || before.isDeleted) continue;
    const after = bumpElementVersion(
      before,
      {
        x: before.x + delta.x,
        y: before.y + delta.y,
      },
      { bumpVersion: options?.bumpVersion ?? true, groups: ['geom'] },
    );
    ops.push({ elementId: id, before, after });
  }
  return ops;
}

export function computeToggleCollapseOp(
  elements: ReadonlyMap<string, CanvasElement>,
  containerId: string,
): ElementOp | null {
  const target = elements.get(containerId);
  if (!target || target.isDeleted || target.type !== 'container') {
    return null;
  }

  const container = target as ContainerElement;
  const nextCollapsed = !container.collapsed;
  const nextWidth = nextCollapsed
    ? COMPACT_CONTAINER_SIZE.width
    : (container.expandedSize?.width ?? 560);
  const nextHeight = nextCollapsed
    ? COMPACT_CONTAINER_SIZE.height
    : (container.expandedSize?.height ?? 420);
  const nextExpandedSize = nextCollapsed
    ? { width: container.width, height: container.height }
    : null;

  const after = bumpElementVersion<ContainerElement>(container, {
    collapsed: nextCollapsed,
    width: nextWidth,
    height: nextHeight,
    expandedSize: nextExpandedSize,
  });

  return { elementId: containerId, before: container, after };
}

export function computeReparentOp(
  elements: ReadonlyMap<string, CanvasElement>,
  elementId: string,
  newParentId: string | null,
): ElementOp | null {
  const current = elements.get(elementId);
  if (!current || current.isDeleted || current.parentId === newParentId) {
    return null;
  }
  if (!canSetParent(elements, elementId, newParentId)) {
    return null;
  }
  const after = bumpElementVersion(current, { parentId: newParentId });
  return { elementId, before: current, after };
}

export function computeContainerAdoptionOps(
  elements: ReadonlyMap<string, CanvasElement>,
  ids: readonly string[],
): ElementOp[] {
  const ops: ElementOp[] = [];
  for (const id of ids) {
    const el = elements.get(id);
    if (!el || el.isDeleted || el.locked) continue;
    if (el.type === 'arrow' || el.type === 'line' || el.type === 'draw') continue;
    const currentParent = el.parentId ? elements.get(el.parentId) : null;
    if (
      el.type === 'text' &&
      currentParent &&
      !currentParent.isDeleted &&
      (currentParent.type === 'rect' ||
        currentParent.type === 'ellipse' ||
        currentParent.type === 'diamond')
    ) {
      continue;
    }
    const containing = findContainingContainer(elements, el);
    const op = computeReparentOp(elements, id, containing?.id ?? null);
    if (op) ops.push(op);
  }
  return ops;
}

export function computeArrowControlPointOp(
  elements: ReadonlyMap<string, CanvasElement>,
  arrowId: string,
  controlPoint: Point | null,
): ElementOp | null {
  const target = elements.get(arrowId);
  if (!target || target.isDeleted || target.type !== 'arrow') {
    return null;
  }
  const arrow = target as ArrowElement;
  const after = bumpElementVersion<ArrowElement>(arrow, {
    controlPoint,
    routing: 'curved',
  });
  return { elementId: arrowId, before: arrow, after };
}

export function computeDeleteOps(
  elements: ReadonlyMap<string, CanvasElement>,
  ids: readonly string[],
): ElementOp[] {
  const deleteSet = new Set<string>();
  for (const id of ids) {
    const el = elements.get(id);
    if (!el || el.isDeleted) continue;
    deleteSet.add(id);
    if (
      el.type === 'container' ||
      el.type === 'rect' ||
      el.type === 'ellipse' ||
      el.type === 'diamond'
    ) {
      for (const childId of getSubtreeIds(elements, id)) {
        deleteSet.add(childId);
      }
    }
  }

  const ops: ElementOp[] = [];
  for (const id of deleteSet) {
    const before = elements.get(id);
    if (!before || before.isDeleted) continue;
    const after = bumpElementVersion(before, { isDeleted: true });
    ops.push({ elementId: id, before, after });
  }
  return ops;
}

export type LayerOrderAction = 'front' | 'back' | 'forward' | 'backward';

function computeTargetIndexRange(
  sorted: readonly CanvasElement[],
  targetSet: ReadonlySet<string>,
  action: LayerOrderAction,
): { readonly lower: string | null; readonly upper: string | null } {
  const nonTargets = sorted.filter((el) => !targetSet.has(el.id));
  if (nonTargets.length === 0) return { lower: null, upper: null };
  if (action === 'front') {
    return { lower: nonTargets[nonTargets.length - 1]!.index, upper: null };
  }
  if (action === 'back') {
    return { lower: null, upper: nonTargets[0]!.index };
  }
  if (action === 'forward') {
    let lastTargetIdx = -1;
    for (let i = 0; i < sorted.length; i += 1) {
      if (targetSet.has(sorted[i]!.id)) lastTargetIdx = i;
    }
    const nextAbove = sorted.slice(lastTargetIdx + 1).find((el) => !targetSet.has(el.id));
    if (!nextAbove) return { lower: nonTargets[nonTargets.length - 1]!.index, upper: null };
    const abovePos = nonTargets.findIndex((el) => el.id === nextAbove.id);
    const upper = nonTargets.slice(abovePos + 1).find((el) => el.index > nextAbove.index)?.index ?? null;
    return { lower: nextAbove.index, upper };
  }
  const firstTargetIdx = sorted.findIndex((el) => targetSet.has(el.id));
  const prevBelow = [...sorted.slice(0, Math.max(0, firstTargetIdx))]
    .reverse()
    .find((el) => !targetSet.has(el.id));
  if (!prevBelow) return { lower: null, upper: nonTargets[0]!.index };
  const belowPos = nonTargets.findIndex((el) => el.id === prevBelow.id);
  const lower = [...nonTargets.slice(0, belowPos)]
    .reverse()
    .find((el) => el.index < prevBelow.index)?.index ?? null;
  return { lower, upper: prevBelow.index };
}

export function computeLayerOrderOps(
  elements: ReadonlyMap<string, CanvasElement>,
  ids: readonly string[],
  action: LayerOrderAction,
): ElementOp[] {
  const sorted = Array.from(elements.values())
    .filter((el) => !el.isDeleted)
    .sort((a, b) => compareFractionalIndex(a.index, b.index) || a.id.localeCompare(b.id));
  const targetSet = new Set(ids);
  const targets = sorted.filter((el) => targetSet.has(el.id) && !el.locked);
  if (targets.length === 0) return [];

  const { lower, upper } = computeTargetIndexRange(sorted, targetSet, action);
  let cursor = lower;
  const ops: ElementOp[] = [];
  for (const target of targets) {
    const nextIndex = generateKeyBetween(cursor, upper);
    cursor = nextIndex;
    if (nextIndex !== target.index) {
      ops.push({
        elementId: target.id,
        before: target,
        after: bumpElementVersion(target, { index: nextIndex }),
      });
    }
  }
  return ops;
}

