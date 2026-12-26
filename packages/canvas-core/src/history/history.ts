import type { CanvasElement } from '../model/types.js';

export interface ElementOp {
  readonly elementId: string;
  readonly before: CanvasElement | null;
  readonly after: CanvasElement;
}

export interface HistoryBatch {
  readonly id: string;
  readonly label: string;
  readonly timestamp: number;
  readonly ops: readonly ElementOp[];
}

export class HistoryStack {
  private readonly maxDepth: number;
  private undoStack: HistoryBatch[] = [];
  private redoStack: HistoryBatch[] = [];

  public constructor(maxDepth = 100) {
    this.maxDepth = maxDepth;
  }

  public get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public get undoCount(): number {
    return this.undoStack.length;
  }

  public get redoCount(): number {
    return this.redoStack.length;
  }

  public push(ops: readonly ElementOp[], label = 'Edit'): void {
    if (ops.length === 0) return;
    const batch: HistoryBatch = {
      id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      label,
      timestamp: Date.now(),
      ops,
    };
    this.undoStack.push(batch);
    if (this.undoStack.length > this.maxDepth) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  public peekUndo(): HistoryBatch | null {
    return this.undoStack.length > 0
      ? (this.undoStack[this.undoStack.length - 1] ?? null)
      : null;
  }

  public replaceTopUndo(batch: HistoryBatch): void {
    if (this.undoStack.length === 0) {
      this.undoStack.push(batch);
    } else {
      this.undoStack[this.undoStack.length - 1] = batch;
    }
    this.redoStack = [];
  }

  public popUndo(): HistoryBatch | null {
    const batch = this.undoStack.pop() ?? null;
    if (batch) {
      this.redoStack.push(batch);
    }
    return batch;
  }

  public popRedo(): HistoryBatch | null {
    const batch = this.redoStack.pop() ?? null;
    if (batch) {
      this.undoStack.push(batch);
    }
    return batch;
  }

  public clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }
}
