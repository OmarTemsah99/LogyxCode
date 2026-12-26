import { projectVisibleElements } from '../hierarchy/hierarchy.js';
import { HistoryStack, type ElementOp } from '../history/history.js';
import { generateNonce, type Camera, type CanvasElement, type Point } from '../model/types.js';
import { reconcileElements, type ReconcileResult } from '../sync/reconcile.js';
import {
  computeContainerAdoptionOps,
  computeDeleteOps,
  computeMoveOps,
  computeToggleCollapseOp,
  getNextTopIndex,
} from './sceneMutations.js';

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
    }
    if (recordHistory) {
      this.history.push(ops, label);
    }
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
    },
  ): CanvasElement[] {
    const recordHistory = options?.recordHistory ?? true;
    const ops: ElementOp[] = [];
    const stored: CanvasElement[] = [];

    for (const item of incoming) {
      const existing = this.elements.get(item.id) ?? null;
      const before = options?.beforeMap ? (options.beforeMap.get(item.id) ?? null) : existing;
      const withIndex =
        existing === null && item.index === 'a0' && this.elements.size > 0
          ? { ...item, index: getNextTopIndex(this.elements) }
          : item;
      const nextItem: CanvasElement =
        existing !== null && existing !== withIndex && withIndex.version <= existing.version
          ? {
              ...withIndex,
              version: existing.version + 1,
              versionNonce: generateNonce(),
              updatedAt: Date.now(),
            }
          : withIndex;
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
    },
  ): void {
    const moveOps =
      delta.x !== 0 || delta.y !== 0 ? computeMoveOps(this.elements, ids, delta) : [];
    for (const op of moveOps) {
      this.elements.set(op.elementId, op.after);
    }
    const adoptOps = options?.adoptContainers
      ? computeContainerAdoptionOps(this.elements, ids)
      : [];
    for (const op of adoptOps) {
      this.elements.set(op.elementId, op.after);
    }
    const historyOps = options?.beforeMap
      ? buildDiffOpsFromSnapshot(options.beforeMap, this.elements)
      : [...moveOps, ...adoptOps];
    if (moveOps.length === 0 && adoptOps.length === 0 && historyOps.length === 0) return;
    if ((options?.recordHistory ?? true) && historyOps.length > 0) {
      this.history.push(historyOps, 'Move elements');
    }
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

  public applyRemoteElements(remoteElements: readonly CanvasElement[]): ReconcileResult {
    const result = reconcileElements(this.elements, remoteElements);
    if (result.accepted.length > 0) {
      for (const el of result.accepted) {
        this.elements.set(el.id, el);
      }
      this.emit();
    }
    return result;
  }

  public stepHistory(direction: 'undo' | 'redo'): boolean {
    const batch =
      direction === 'undo' ? this.history.popUndo() : this.history.popRedo();
    if (!batch) return false;

    const orderedOps =
      direction === 'undo' ? [...batch.ops].reverse() : batch.ops;
    const now = Date.now();
    for (const op of orderedOps) {
      const current = this.elements.get(op.elementId);
      const target = direction === 'undo' ? op.before : op.after;
      if (target === null) {
        if (current) {
          this.elements.set(op.elementId, {
            ...current,
            isDeleted: true,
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
    this.emit();
    return true;
  }
}

