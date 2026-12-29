import { getSubtreeIds, projectVisibleElements } from '../hierarchy/hierarchy.js';
import { HistoryStack, type ElementOp } from '../history/history.js';
import {
  generateNonce,
  type Camera,
  type CanvasElement,
  type FieldClockGroup,
  type Point,
} from '../model/types.js';
import {
  mergeConcurrentElements,
  shouldAcceptRemoteElement,
  type ReconcileResult,
} from '../sync/reconcile.js';
import {
  computeContainerAdoptionOps,
  computeDeleteOps,
  computeMoveOps,
  computeToggleCollapseOp,
  detectChangedFieldGroups,
  getNextTopIndex,
  mergeFieldClocks,
  nextHlcMs,
  observeHlcClocks,
} from './sceneMutations.js';

const REBASE_BUCKET_GROUPS: Readonly<Record<string, readonly FieldClockGroup[]>> = {
  gesture: ['geom'],
  text: ['text'],
};

const REBASE_GROUP_KEYS: Readonly<Record<FieldClockGroup, readonly string[]>> = {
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

function rebaseLocalGroupsOntoRemote(
  local: CanvasElement,
  remote: CanvasElement,
  groups: readonly FieldClockGroup[],
): CanvasElement {
  const base = { ...remote } as Record<string, unknown>;
  const localRec = local as unknown as Record<string, unknown>;
  for (const group of groups) {
    for (const key of REBASE_GROUP_KEYS[group]) {
      if (Object.prototype.hasOwnProperty.call(localRec, key)) {
        base[key] = localRec[key];
      } else {
        delete base[key];
      }
    }
  }
  const tick = nextHlcMs();
  const baseClocks = mergeFieldClocks(remote.fieldClocks, [], tick);
  const rebasedClocks: Partial<Record<FieldClockGroup, number>> = {
    ...baseClocks,
  };
  for (const group of groups) {
    rebasedClocks[group] = Math.max(
      local.fieldClocks?.[group] ?? 0,
      remote.fieldClocks?.[group] ?? 0,
      tick,
    );
  }
  base.fieldClocks = rebasedClocks;
  base.version = Math.max(local.version, remote.version) + 1;
  base.versionNonce = generateNonce();
  base.updatedAt = tick;
  return base as unknown as CanvasElement;
}

export interface SceneStoreState {
  readonly elements: ReadonlyMap<string, CanvasElement>;
  readonly visibleElements: readonly CanvasElement[];
  readonly selectedIds: ReadonlySet<string>;
  readonly camera: Camera;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export type SceneStoreListener = () => void;

function buildDiffOpsFromSnapshot(
  beforeMap: ReadonlyMap<string, CanvasElement>,
  afterMap: ReadonlyMap<string, CanvasElement>,
): ElementOp[] {
  const ops: ElementOp[] = [];
  for (const [id, after] of afterMap) {
    const before = beforeMap.get(id) ?? null;
    if (before !== after) {
      ops.push({ elementId: id, before, after });
    }
  }
  return ops;
}

export class SceneStore {
  private elements = new Map<string, CanvasElement>();
  private selectedIds = new Set<string>();
  private camera: Camera = { scrollX: 0, scrollY: 0, zoom: 1 };
  private readonly history = new HistoryStack();
  private readonly listeners = new Set<SceneStoreListener>();
  private readonly localInteractionBuckets = new Map<string, Set<string>>();
  private readonly deferredRemote = new Map<string, CanvasElement>();
  private readonly unbumpedDirtyIds = new Set<string>();
  private lastRemoteChangedIds = new Set<string>();
  private lastChangeSource: 'local' | 'remote' = 'local';
  private cachedState: SceneStoreState;

  public constructor(initialElements: readonly CanvasElement[] = []) {
    for (const el of initialElements) {
      this.elements.set(el.id, el);
    }
    this.cachedState = {
      elements: new Map(this.elements),
      visibleElements: projectVisibleElements(this.elements),
      selectedIds: new Set(this.selectedIds),
      camera: this.camera,
      canUndo: false,
      canRedo: false,
    };
  }

  private commitOps(
    ops: readonly ElementOp[],
    recordHistory: boolean,
    label = 'Edit',
  ): void {
    if (ops.length === 0) return;
    for (const op of ops) {
      this.elements.set(op.elementId, op.after);
      this.unbumpedDirtyIds.delete(op.elementId);
    }
    if (recordHistory) {
      this.history.push(ops, label);
    }
    this.lastChangeSource = 'local';
    this.lastRemoteChangedIds = new Set();
    this.emit();
  }

  private emit(): void {
    this.cachedState = {
      elements: new Map(this.elements),
      visibleElements: projectVisibleElements(this.elements),
      selectedIds: new Set(this.selectedIds),
      camera: this.camera,
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
    };
    for (const listener of this.listeners) {
      listener();
    }
  }

  public getState(): SceneStoreState {
    return this.cachedState;
  }

  public getLastChangeSource(): 'local' | 'remote' {
    return this.lastChangeSource;
  }

  public getLastRemoteChangedIds(): ReadonlySet<string> {
    return this.lastRemoteChangedIds;
  }

  public getActiveLocalIds(): ReadonlySet<string> {
    const union = new Set<string>();
    for (const bucket of this.localInteractionBuckets.values()) {
      for (const id of bucket) {
        union.add(id);
      }
    }
    return union;
  }

  public setLocalInteraction(
    bucket: string,
    ids: readonly string[],
  ): ReconcileResult {
    const prevActive = this.getActiveLocalIds();
    if (ids.length === 0) {
      this.localInteractionBuckets.delete(bucket);
    } else {
      this.localInteractionBuckets.set(bucket, new Set(ids));
    }
    const nextActive = this.getActiveLocalIds();
    const pendingToFlush: CanvasElement[] = [];
    for (const id of prevActive) {
      if (!nextActive.has(id)) {
        const deferred = this.deferredRemote.get(id);
        if (deferred) {
          this.deferredRemote.delete(id);
          pendingToFlush.push(deferred);
        }
      }
    }
    if (pendingToFlush.length === 0) {
      return { accepted: [], rejected: [], merged: [] };
    }
    const rebaseGroups = REBASE_BUCKET_GROUPS[bucket];
    if (!rebaseGroups) {
      return this.reconcileIncoming(pendingToFlush, nextActive);
    }
    const remaining: CanvasElement[] = [];
    const merged: CanvasElement[] = [];
    const accepted: CanvasElement[] = [];
    const rejected: CanvasElement[] = [];
    for (const deferred of pendingToFlush) {
      observeHlcClocks(deferred.fieldClocks);
      const local = this.elements.get(deferred.id);
      if (!local || local.isDeleted || deferred.isDeleted) {
        remaining.push(deferred);
        continue;
      }
      const changedLocal = detectChangedFieldGroups(deferred, local);
      const localTouchedBucket = changedLocal.some((g) => rebaseGroups.includes(g));
      if (!localTouchedBucket) {
        remaining.push(deferred);
        continue;
      }
      const rebased = rebaseLocalGroupsOntoRemote(local, deferred, rebaseGroups);
      this.elements.set(rebased.id, rebased);
      this.unbumpedDirtyIds.delete(rebased.id);
      merged.push(rebased);
    }
    if (remaining.length > 0) {
      const rest = this.reconcileIncoming(remaining, nextActive);
      accepted.push(...rest.accepted);
      rejected.push(...rest.rejected);
      if (rest.merged) merged.push(...rest.merged);
    }
    if (merged.length > 0) {
      this.lastChangeSource = 'local';
      this.lastRemoteChangedIds = new Set();
      this.emit();
    }
    return { accepted, rejected, merged };
  }

  public bumpElementsVersion(
    ids: readonly string[],
    groups: readonly FieldClockGroup[] = ['geom'],
  ): CanvasElement[] {
    const now = nextHlcMs();
    const bumped: CanvasElement[] = [];
    for (const id of ids) {
      const current = this.elements.get(id);
      if (!current || current.isDeleted) continue;
      const next: CanvasElement = {
        ...current,
        fieldClocks: mergeFieldClocks(current.fieldClocks, groups, now),
        version: current.version + 1,
        versionNonce: generateNonce(),
        updatedAt: now,
      };
      this.elements.set(id, next);
      this.unbumpedDirtyIds.delete(id);
      bumped.push(next);
    }
    if (bumped.length > 0) {
      this.lastChangeSource = 'local';
      this.lastRemoteChangedIds = new Set();
      this.emit();
    }
    return bumped;
  }

  public subscribe(listener: SceneStoreListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public upsertElements(
    incoming: readonly CanvasElement[],
    options?: {
      readonly recordHistory?: boolean;
      readonly label?: string;
      readonly beforeMap?: ReadonlyMap<string, CanvasElement>;
      readonly coalesceCreationId?: string;
      readonly bumpVersion?: boolean;
    },
  ): CanvasElement[] {
    const recordHistory = options?.recordHistory ?? true;
    const shouldBump = options?.bumpVersion ?? true;
    const now = nextHlcMs();
    const ops: ElementOp[] = [];
    const stored: CanvasElement[] = [];

    for (const item of incoming) {
      const existing = this.elements.get(item.id) ?? null;
      const before = options?.beforeMap
        ? (options.beforeMap.get(item.id) ?? null)
        : existing;
      const withIndex =
        existing === null && item.index === 'a0' && this.elements.size > 0
          ? { ...item, index: getNextTopIndex(this.elements) }
          : item;

      let nextItem: CanvasElement = withIndex;
      if (existing !== null && !shouldBump) {
        const changedGroups = detectChangedFieldGroups(existing, withIndex);
        if (changedGroups.length > 0) {
          nextItem = {
            ...withIndex,
            fieldClocks: mergeFieldClocks(
              withIndex.fieldClocks ?? existing.fieldClocks,
              changedGroups,
              now,
            ),
            updatedAt: now,
          };
          this.unbumpedDirtyIds.add(nextItem.id);
        }
      } else if (existing !== null && shouldBump) {
        const changedGroups = detectChangedFieldGroups(
          before ?? existing,
          withIndex,
        );
        const needsBump =
          (existing !== withIndex && withIndex.version <= existing.version) ||
          this.unbumpedDirtyIds.has(withIndex.id);
        if (needsBump) {
          nextItem = {
            ...withIndex,
            ...(changedGroups.length > 0
              ? {
                  fieldClocks: mergeFieldClocks(
                    withIndex.fieldClocks ?? existing.fieldClocks,
                    changedGroups,
                    now,
                  ),
                }
              : {}),
            version: existing.version + 1,
            versionNonce: generateNonce(),
            updatedAt: now,
          };
        }
        this.unbumpedDirtyIds.delete(nextItem.id);
      } else {
        const createdGroups = withIndex.fieldClocks
          ? []
          : (['geom', 'style', 'text', 'layout'] as const);
        if (createdGroups.length > 0) {
          nextItem = {
            ...withIndex,
            fieldClocks: mergeFieldClocks(undefined, createdGroups, now),
          };
        }
        this.unbumpedDirtyIds.delete(nextItem.id);
      }

      this.elements.set(nextItem.id, nextItem);
      if (before !== nextItem) {
        ops.push({ elementId: nextItem.id, before, after: nextItem });
      }
      stored.push(nextItem);
    }

    if (recordHistory && ops.length > 0) {
      const coalesceId = options?.coalesceCreationId;
      const top = coalesceId ? this.history.peekUndo() : null;
      if (
        coalesceId &&
        ops.length === 1 &&
        ops[0]?.elementId === coalesceId &&
        top &&
        top.ops.length === 1 &&
        top.ops[0]?.elementId === coalesceId &&
        top.ops[0].before === null
      ) {
        this.history.replaceTopUndo({
          ...top,
          ops: [{ elementId: coalesceId, before: null, after: ops[0].after }],
        });
      } else {
        this.history.push(ops, options?.label ?? 'Upsert elements');
      }
    }
    this.lastChangeSource = 'local';
    this.lastRemoteChangedIds = new Set();
    this.emit();
    return stored;
  }

  public moveElements(
    ids: readonly string[],
    delta: Point,
    options?: {
      readonly adoptContainers?: boolean;
      readonly recordHistory?: boolean;
      readonly beforeMap?: ReadonlyMap<string, CanvasElement>;
      readonly bumpVersion?: boolean;
    },
  ): void {
    const shouldBump = options?.bumpVersion ?? true;
    const moveOps =
      delta.x !== 0 || delta.y !== 0
        ? computeMoveOps(this.elements, ids, delta, { bumpVersion: shouldBump })
        : [];
    for (const op of moveOps) {
      this.elements.set(op.elementId, op.after);
      if (!shouldBump) {
        this.unbumpedDirtyIds.add(op.elementId);
      } else {
        this.unbumpedDirtyIds.delete(op.elementId);
      }
    }
    const adoptOps = options?.adoptContainers
      ? computeContainerAdoptionOps(this.elements, ids)
      : [];
    for (const op of adoptOps) {
      this.elements.set(op.elementId, op.after);
      this.unbumpedDirtyIds.delete(op.elementId);
    }

    let bumpedFinalizeCount = 0;
    if (shouldBump && options?.beforeMap) {
      const now = nextHlcMs();
      const targetIds = new Set<string>();
      for (const id of ids) {
        targetIds.add(id);
        const el = this.elements.get(id);
        if (
          el &&
          (el.type === 'container' ||
            el.type === 'rect' ||
            el.type === 'ellipse' ||
            el.type === 'diamond')
        ) {
          for (const childId of getSubtreeIds(this.elements, id)) {
            targetIds.add(childId);
          }
        }
      }
      for (const id of targetIds) {
        if (!this.unbumpedDirtyIds.has(id)) continue;
        const current = this.elements.get(id);
        this.unbumpedDirtyIds.delete(id);
        if (!current || current.isDeleted) continue;
        const next: CanvasElement = {
          ...current,
          fieldClocks: mergeFieldClocks(current.fieldClocks, ['geom'], now),
          version: current.version + 1,
          versionNonce: generateNonce(),
          updatedAt: now,
        };
        this.elements.set(id, next);
        bumpedFinalizeCount += 1;
      }
    }

    const historyOps = options?.beforeMap
      ? buildDiffOpsFromSnapshot(options.beforeMap, this.elements)
      : [...moveOps, ...adoptOps];
    if (
      moveOps.length === 0 &&
      adoptOps.length === 0 &&
      bumpedFinalizeCount === 0 &&
      historyOps.length === 0
    ) {
      return;
    }
    if ((options?.recordHistory ?? true) && historyOps.length > 0) {
      this.history.push(historyOps, 'Move elements');
    }
    this.lastChangeSource = 'local';
    this.lastRemoteChangedIds = new Set();
    this.emit();
  }

  public toggleContainerCollapse(containerId: string): boolean {
    const op = computeToggleCollapseOp(this.elements, containerId);
    if (!op) return false;
    this.commitOps([op], true, 'Toggle bubble collapse');
    return true;
  }

  public deleteElements(ids: readonly string[]): void {
    const ops = computeDeleteOps(this.elements, ids);
    if (ops.length === 0) return;
    for (const op of ops) {
      this.selectedIds.delete(op.elementId);
    }
    this.commitOps(ops, true, 'Delete elements');
  }

  public setSelection(ids: readonly string[]): void {
    this.selectedIds = new Set(ids);
    this.emit();
  }

  public setCamera(nextCamera: Camera): void {
    this.camera = nextCamera;
    this.emit();
  }

  private reconcileIncoming(
    remoteElements: readonly CanvasElement[],
    activeIds: ReadonlySet<string>,
  ): ReconcileResult {
    const accepted: CanvasElement[] = [];
    const rejected: CanvasElement[] = [];
    const merged: CanvasElement[] = [];

    for (const remote of remoteElements) {
      observeHlcClocks(remote.fieldClocks);
      if (activeIds.has(remote.id)) {
        const existingDeferred = this.deferredRemote.get(remote.id);
        if (shouldAcceptRemoteElement(existingDeferred, remote)) {
          this.deferredRemote.set(remote.id, remote);
        }
        continue;
      }
      const local = this.elements.get(remote.id);
      if (!local) {
        this.elements.set(remote.id, remote);
        this.unbumpedDirtyIds.delete(remote.id);
        accepted.push(remote);
        continue;
      }
      const res = mergeConcurrentElements(local, remote);
      if (res.acceptedRemote) {
        this.elements.set(remote.id, res.merged);
        this.unbumpedDirtyIds.delete(remote.id);
        accepted.push(res.merged);
      } else if (res.changed) {
        this.elements.set(remote.id, res.merged);
        this.unbumpedDirtyIds.delete(remote.id);
        merged.push(res.merged);
      } else {
        rejected.push(remote);
      }
    }

    if (accepted.length > 0 || merged.length > 0) {
      const changedIds = new Set<string>();
      for (const el of accepted) changedIds.add(el.id);
      for (const el of merged) changedIds.add(el.id);
      this.lastRemoteChangedIds = changedIds;
      this.lastChangeSource = 'remote';
      this.emit();
    }
    return { accepted, rejected, merged };
  }

  public applyRemoteElements(
    remoteElements: readonly CanvasElement[],
  ): ReconcileResult {
    return this.reconcileIncoming(remoteElements, this.getActiveLocalIds());
  }

  public stepHistory(direction: 'undo' | 'redo'): boolean {
    const batch =
      direction === 'undo' ? this.history.popUndo() : this.history.popRedo();
    if (!batch) return false;

    const orderedOps =
      direction === 'undo' ? [...batch.ops].reverse() : batch.ops;
    const now = nextHlcMs();
    for (const op of orderedOps) {
      const current = this.elements.get(op.elementId);
      const target = direction === 'undo' ? op.before : op.after;
      this.unbumpedDirtyIds.delete(op.elementId);
      if (target === null) {
        if (current) {
          this.elements.set(op.elementId, {
            ...current,
            isDeleted: true,
            fieldClocks: mergeFieldClocks(
              current.fieldClocks,
              ['geom', 'style', 'text', 'layout'],
              now,
            ),
            version: current.version + 1,
            versionNonce: generateNonce(),
            updatedAt: now,
          });
        }
        this.selectedIds.delete(op.elementId);
      } else {
        const nextVersion = Math.max(current?.version ?? 0, target.version) + 1;
        const nextEl: CanvasElement = {
          ...target,
          fieldClocks: mergeFieldClocks(
            current?.fieldClocks ?? target.fieldClocks,
            ['geom', 'style', 'text', 'layout'],
            now,
          ),
          version: nextVersion,
          versionNonce: generateNonce(),
          updatedAt: now,
        };
        this.elements.set(op.elementId, nextEl);
        if (nextEl.isDeleted) {
          this.selectedIds.delete(op.elementId);
        }
      }
    }
    this.lastChangeSource = 'local';
    this.lastRemoteChangedIds = new Set();
    this.emit();
    return true;
  }
}
