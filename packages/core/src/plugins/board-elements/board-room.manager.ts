import type {
  BoardElementEntity,
  BoardElementOp,
  ThoughtsBoardEntity,
} from '../../domain/entities.js';
import type { CryptoPort } from '../../ports/crypto.port.js';
import type { LoggerPort } from '../../ports/runtime.port.js';
import type {
  CoreRepositories,
  UnitOfWork,
} from '../../ports/persistence.port.js';
import type { IdGeneratorPort } from '../../ports/runtime.port.js';
import {
  BOARD_ELEMENT_CRYPTO_FIELD,
  resolveBoardCryptoScope,
  shouldAcceptBoardOp,
  type ResolvedBoardCryptoScope,
} from '../thoughts-board/board-helpers.js';
import { ensureBoardMigrated } from '../thoughts-board/board-migration.js';

export interface PendingBoardWrite {
  readonly op: BoardElementOp;
  readonly seq: number;
  readonly exists: boolean;
}

export interface BoardRoomState {
  board: ThoughtsBoardEntity;
  scope: ResolvedBoardCryptoScope | null;
  seq: number;
  elements: Map<string, BoardElementEntity>;
  dirtyWrites: Map<string, PendingBoardWrite>;
  flushTimer: ReturnType<typeof setTimeout> | null;
  flushScheduledAt: number | null;
  flushDelayMs: number | null;
  lastAccessedAt: number;
}

interface FlushSnapshot {
  readonly boardId: string;
  readonly snapshot: Map<string, PendingBoardWrite>;
  readonly seq: number;
  readonly userId: string;
  readonly scope: ResolvedBoardCryptoScope | null;
  readonly flushedEntities: readonly BoardElementEntity[];
}

export interface BoardRoomManagerDeps {
  readonly repos: CoreRepositories;
  readonly unitOfWork: UnitOfWork;
  readonly ids: IdGeneratorPort;
  readonly crypto: CryptoPort;
  readonly logger: LoggerPort;
  readonly flushDebounceMs: number;
  readonly roomTtlMs: number;
  readonly persistWrites: (
    boardId: string,
    writes: readonly PendingBoardWrite[],
    userId: string,
    scope: ResolvedBoardCryptoScope | null,
    nextSeq: number,
  ) => Promise<void>;
  readonly onFlushed?: (
    boardId: string,
    flushedElements: readonly BoardElementEntity[],
    nextSeq: number,
    userId: string,
    scope: ResolvedBoardCryptoScope | null,
  ) => Promise<void>;
}

export async function decryptBoardElementData(
  crypto: CryptoPort,
  scope: ResolvedBoardCryptoScope | null,
  rawData: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!scope) {
    return rawData;
  }
  const decrypted = await crypto.decryptJson<Record<string, unknown>>(
    scope.scope,
    scope.scopeId,
    BOARD_ELEMENT_CRYPTO_FIELD,
    rawData,
  );
  return decrypted && typeof decrypted === 'object' ? decrypted : {};
}

export class BoardRoomManager {
  private readonly locks = new Map<string, Promise<void>>();
  private readonly flushChains = new Map<string, Promise<void>>();
  private readonly rooms = new Map<string, BoardRoomState>();
  private readonly lastWriterByBoard = new Map<string, string>();
  private readonly deps: BoardRoomManagerDeps;

  public constructor(deps: BoardRoomManagerDeps) {
    this.deps = deps;
  }

  public getWarmRoom(boardId: string): BoardRoomState | undefined {
    const existing = this.rooms.get(boardId);
    if (existing) {
      existing.lastAccessedAt = Date.now();
    }
    return existing;
  }

  public async withBoardLock<T>(
    boardId: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    const prev = this.locks.get(boardId) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const nextChain = prev.then(() => gate);
    this.locks.set(boardId, nextChain);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(boardId) === nextChain) {
        this.locks.delete(boardId);
      }
    }
  }

  public async hydrateRoomLocked(
    board: ThoughtsBoardEntity,
  ): Promise<BoardRoomState> {
    this.evictIdleRooms();
    const existing = this.rooms.get(board.id);
    if (existing) {
      existing.lastAccessedAt = Date.now();
      return existing;
    }

    await ensureBoardMigrated(
      this.deps.unitOfWork,
      this.deps.repos,
      this.deps.ids,
      board,
    );
    const [freshBoard, rows, scope] = await Promise.all([
      this.deps.repos.thoughtsBoards.findById(board.id),
      this.deps.repos.boardElements.listByBoard(board.id),
      resolveBoardCryptoScope(this.deps.repos, board),
    ]);
    const activeBoard = freshBoard ?? board;
    const elements = new Map<string, BoardElementEntity>();
    const decryptedRows = await Promise.all(
      rows.map(async (row) => ({
        ...row,
        data: await decryptBoardElementData(this.deps.crypto, scope, row.data),
      })),
    );
    for (const row of decryptedRows) {
      elements.set(row.id, row);
    }
    const maxRowSeq = decryptedRows.reduce(
      (max, row) => Math.max(max, Number(row.seq ?? 0)),
      0,
    );
    const state: BoardRoomState = {
      board: activeBoard,
      scope,
      seq: Math.max(Number(activeBoard.seq ?? 0), maxRowSeq),
      elements,
      dirtyWrites: new Map(),
      flushTimer: null,
      flushScheduledAt: null,
      flushDelayMs: null,
      lastAccessedAt: Date.now(),
    };
    this.rooms.set(board.id, state);
    return state;
  }

  public stageWritesLocked(
    room: BoardRoomState,
    writes: readonly PendingBoardWrite[],
    nextSeq: number,
    userId: string,
  ): boolean {
    room.seq = nextSeq;
    room.lastAccessedAt = Date.now();
    this.lastWriterByBoard.set(room.board.id, userId);

    let needsImmediateFlush = false;
    for (const write of writes) {
      const prior = room.dirtyWrites.get(write.op.id);
      room.dirtyWrites.set(write.op.id, {
        op: write.op,
        seq: write.seq,
        exists: prior ? prior.exists : write.exists,
      });
      if (!write.exists || write.op.isDeleted) {
        needsImmediateFlush = true;
      }
    }
    return needsImmediateFlush;
  }

  public scheduleFlush(boardId: string, overrideDelayMs?: number): void {
    const room = this.rooms.get(boardId);
    if (!room || room.dirtyWrites.size === 0) {
      return;
    }
    const desiredDelay = overrideDelayMs ?? this.deps.flushDebounceMs;
    if (room.flushTimer !== null) {
      const remaining =
        room.flushScheduledAt !== null && room.flushDelayMs !== null
          ? room.flushScheduledAt + room.flushDelayMs - Date.now()
          : Infinity;
      if (overrideDelayMs === undefined || remaining <= desiredDelay) {
        return;
      }
      clearTimeout(room.flushTimer);
      room.flushTimer = null;
    }
    room.flushScheduledAt = Date.now();
    room.flushDelayMs = desiredDelay;
    room.flushTimer = setTimeout(() => {
      room.flushTimer = null;
      room.flushScheduledAt = null;
      room.flushDelayMs = null;
      void this.triggerAsyncFlush(boardId);
    }, desiredDelay);
  }

  private takeDirtySnapshotLocked(boardId: string): FlushSnapshot | null {
    const room = this.rooms.get(boardId);
    if (!room) return null;
    if (room.flushTimer !== null) {
      clearTimeout(room.flushTimer);
      room.flushTimer = null;
      room.flushScheduledAt = null;
      room.flushDelayMs = null;
    }
    if (room.dirtyWrites.size === 0) return null;

    const snapshot = new Map(room.dirtyWrites);
    room.dirtyWrites.clear();
    const flushedEntities: BoardElementEntity[] = [];
    for (const write of snapshot.values()) {
      const entity = room.elements.get(write.op.id);
      if (entity) {
        flushedEntities.push(entity);
      }
    }
    return {
      boardId,
      snapshot,
      seq: room.seq,
      userId: this.lastWriterByBoard.get(boardId) ?? '',
      scope: room.scope,
      flushedEntities,
    };
  }

  private async runFlushSnapshot(
    snap: FlushSnapshot,
    guardAgainstDb: boolean,
  ): Promise<void> {
    let writes = Array.from(snap.snapshot.values());
    if (guardAgainstDb) {
      const dbRows = await this.deps.repos.boardElements.listByBoard(snap.boardId);
      const dbById = new Map(dbRows.map((r) => [r.id, r]));
      writes = writes.filter((w) => shouldAcceptBoardOp(dbById.get(w.op.id), w.op));
    }
    if (writes.length === 0) return;

    try {
      await this.deps.persistWrites(
        snap.boardId,
        writes,
        snap.userId,
        snap.scope,
        snap.seq,
      );
      const room = this.rooms.get(snap.boardId);
      if (room && snap.seq > Number(room.board.seq ?? 0)) {
        room.board = { ...room.board, seq: snap.seq };
      }
    } catch (error) {
      await this.withBoardLock(snap.boardId, async () => {
        const room = this.rooms.get(snap.boardId);
        if (!room) return;
        for (const [id, entry] of snap.snapshot) {
          if (!room.dirtyWrites.has(id)) {
            room.dirtyWrites.set(id, entry);
          }
        }
      });
      this.deps.logger.error('Failed to flush board room writes', {
        boardId: snap.boardId,
        error: error instanceof Error ? error.message : String(error),
      });
      return;
    }

    if (!this.deps.onFlushed) {
      return;
    }
    try {
      await this.deps.onFlushed(
        snap.boardId,
        snap.flushedEntities,
        snap.seq,
        snap.userId,
        snap.scope,
      );
    } catch (error) {
      this.deps.logger.error('Failed to run onFlushed hook for board room', {
        boardId: snap.boardId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private enqueueFlush(
    boardId: string,
    snap: FlushSnapshot,
    guardAgainstDb: boolean,
  ): Promise<void> {
    const prev = this.flushChains.get(boardId) ?? Promise.resolve();
    const next = prev
      .catch(() => undefined)
      .then(() => this.runFlushSnapshot(snap, guardAgainstDb));
    this.flushChains.set(boardId, next);
    const cleanup = (): void => {
      if (this.flushChains.get(boardId) === next) {
        this.flushChains.delete(boardId);
      }
    };
    next.then(cleanup, cleanup);
    return next;
  }

  public async triggerAsyncFlush(
    boardId: string,
    guardAgainstDb = false,
  ): Promise<void> {
    const snap = await this.withBoardLock(boardId, async () =>
      this.takeDirtySnapshotLocked(boardId),
    );
    if (!snap) {
      const pending = this.flushChains.get(boardId);
      if (pending) await pending;
      return;
    }
    await this.enqueueFlush(boardId, snap, guardAgainstDb);
  }

  public async flushRoomLocked(
    boardId: string,
    guardAgainstDb = false,
  ): Promise<void> {
    const snap = this.takeDirtySnapshotLocked(boardId);
    if (!snap) {
      const pending = this.flushChains.get(boardId);
      if (pending) await pending;
      return;
    }
    await this.enqueueFlush(boardId, snap, guardAgainstDb);
  }

  public async invalidate(
    boardId: string,
    discardDirty = false,
  ): Promise<void> {
    const holder: { flush: Promise<void> | null } = { flush: null };
    await this.withBoardLock(boardId, async () => {
      const room = this.rooms.get(boardId);
      if (!room) {
        holder.flush = this.flushChains.get(boardId) ?? null;
        return;
      }
      if (room.flushTimer !== null) {
        clearTimeout(room.flushTimer);
        room.flushTimer = null;
        room.flushScheduledAt = null;
        room.flushDelayMs = null;
      }
      if (!discardDirty && room.dirtyWrites.size > 0) {
        const snap = this.takeDirtySnapshotLocked(boardId);
        if (snap) {
          holder.flush = this.enqueueFlush(boardId, snap, true);
        }
      } else {
        room.dirtyWrites.clear();
        holder.flush = this.flushChains.get(boardId) ?? null;
      }
      this.rooms.delete(boardId);
    });
    if (holder.flush) {
      await holder.flush;
    }
  }

  public async shutdown(): Promise<void> {
    const boardIds = new Set<string>([
      ...this.rooms.keys(),
      ...this.flushChains.keys(),
    ]);
    await Promise.all(
      Array.from(boardIds).map((boardId) => this.triggerAsyncFlush(boardId)),
    );
    this.rooms.clear();
  }

  private evictIdleRooms(): void {
    const cutoff = Date.now() - this.deps.roomTtlMs;
    for (const [boardId, room] of this.rooms) {
      if (
        room.dirtyWrites.size === 0 &&
        room.flushTimer === null &&
        !this.flushChains.has(boardId) &&
        room.lastAccessedAt < cutoff
      ) {
        this.rooms.delete(boardId);
      }
    }
  }
}
