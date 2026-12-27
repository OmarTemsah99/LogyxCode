import type { Bounds, CanvasElement, Point } from '../model/types.js';
import type { CollaboratorPresence } from '../sync/reconcile.js';

export interface SyncEnvelope {
  readonly boardId: string;
  readonly seq: number;
  readonly elements: readonly CanvasElement[];
}

export interface ApplyOpsResult {
  readonly seq: number;
  readonly acceptedIds: readonly string[];
  readonly acceptedElements?: readonly CanvasElement[];
  readonly rejectedElements: readonly CanvasElement[];
}

export interface PersistenceAdapter {
  loadBoard(boardId: string, sinceSeq?: number): Promise<SyncEnvelope>;
  applyOps(
    boardId: string,
    elements: readonly CanvasElement[],
    clientId?: string,
  ): Promise<ApplyOpsResult>;
}

export type CollabMessage =
  | {
      readonly type: 'ops';
      readonly seq: number;
      readonly clientId?: string | null;
      readonly elements: readonly CanvasElement[];
    }
  | { readonly type: 'presence'; readonly collaborator: CollaboratorPresence };

export interface CollabTransport {
  connect(boardId: string): Promise<void>;
  disconnect(): void;
  sendOps(elements: readonly CanvasElement[]): void;
  sendPresence(presence: CollaboratorPresence): void;
  onMessage(handler: (message: CollabMessage) => void): () => void;
}

export interface AssetStore {
  upload(file: Blob, filename: string): Promise<{ readonly assetId: string; readonly url: string }>;
  resolveUrl(assetId: string): string | null;
}

export interface ElementTypePlugin<TElement extends CanvasElement = CanvasElement> {
  readonly type: string;
  getBounds(element: TElement): Bounds;
  hitTest(element: TElement, worldPoint: Point): boolean;
  render(ctx: CanvasRenderingContext2D, element: TElement): void;
}
