import { z } from 'zod';
import type {
  ApplyBoardOpsResult,
  BoardCollaboratorPresence,
  BoardElementEntity,
  BoardElementOp,
  ThoughtsBoardEntity,
} from '../../domain/entities.js';
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../errors/domain-errors.js';
import type { LogyxPlugin, PluginSetupContext } from '../../kernel/types.js';
import type { CreateBoardElementRecordInput } from '../../ports/board-element.repository.js';
import type { CryptoPort } from '../../ports/crypto.port.js';
import type { CreateFokeraRecordInput } from '../../ports/fokera.repository.js';
import type { CoreRepositories } from '../../ports/persistence.port.js';
import type { IdGeneratorPort } from '../../ports/runtime.port.js';
import {
  BOARD_ELEMENT_CRYPTO_FIELD,
  assertBoardPermission,
  assertWritableActor,
  computeCollaboratorColor,
  publishDocumentUpdated,
  reconcileBoardElementOp,
  resolveBoardCryptoScope,
  type ResolvedBoardCryptoScope,
} from '../thoughts-board/board-helpers.js';
import { ensureBoardMigrated } from '../thoughts-board/board-migration.js';
import {
  BoardRoomManager,
  decryptBoardElementData,
  type PendingBoardWrite,
} from './board-room.manager.js';

export const MAX_OPS_PER_BATCH = 500;
export const ACCESS_CACHE_TTL_MS = 120_000;
const CREATE_DELETE_FLUSH_DELAY_MS = 50;
const DEFAULT_ROOM_TTL_MS = 5 * 60_000;

export interface BoardElementsPluginOptions {
  readonly flushDebounceMs?: number;
  readonly roomTtlMs?: number;
}

const verifyReadAccessInputSchema = z.object({
  boardId: z.string().min(1),
  shareToken: z.string().min(1).optional(),
});

const listBoardElementsInputSchema = z.object({
  boardId: z.string().min(1),
  sinceSeq: z.number().int().optional(),
  shareToken: z.string().min(1).optional(),
});

const boardElementOpSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  parentId: z.string().nullable().optional(),
  index: z.string(),
  data: z.record(z.string(), z.unknown()),
  version: z.number().int(),
  versionNonce: z.number().int(),
  isDeleted: z.boolean(),
});

const applyOpsInputSchema = z.object({
  boardId: z.string().min(1),
  ops: z.array(boardElementOpSchema),
  clientId: z.string().max(128).optional(),
});

const boardElementTransformSchema = z.object({
  id: z.string().min(1).max(128),
  x: z.number(),
  y: z.number(),
  width: z.number().optional(),
  height: z.number().optional(),
  angle: z.number().optional(),
});

const updatePresenceInputSchema = z.object({
  boardId: z.string().min(1),
  clientId: z.string().max(128).optional(),
  presenceSeq: z.number().int().min(0).optional(),
  cursorX: z.number().optional(),
  cursorY: z.number().optional(),
  selectedIds: z.array(z.string()).optional(),
  color: z.string().optional(),
  chatMessage: z.string().max(140).nullable().optional(),
  liveTransforms: z.array(boardElementTransformSchema).max(50).optional(),
});

const ensureMigratedInputSchema = z.object({
  boardId: z.string().min(1),
});

async function encryptElementData(
  crypto: CryptoPort,
  scope: ResolvedBoardCryptoScope | null,
  data: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!scope) {
    return data;
  }
  const encrypted = await crypto.encryptJson(
    scope.scope,
    scope.scopeId,
    BOARD_ELEMENT_CRYPTO_FIELD,
    data,
  );
  return encrypted && typeof encrypted === 'object'
    ? (encrypted as Record<string, unknown>)
    : data;
}

function evaluateBatchOps(
  boardId: string,
  ops: readonly BoardElementOp[],
  existingById: Map<string, BoardElementEntity>,
  initialSeq: number,
  userId: string,
  now: Date,
): {
  nextSeq: number;
  accepted: BoardElementEntity[];
  rejected: BoardElementEntity[];
  pendingWrites: PendingBoardWrite[];
} {
  let nextSeq = initialSeq;
  const accepted: BoardElementEntity[] = [];
  const rejected: BoardElementEntity[] = [];
  const pendingWrites: PendingBoardWrite[] = [];

  for (const op of ops) {
    const current = existingById.get(op.id);
    if (current && current.thoughtsBoardId !== boardId) {
      throw new ForbiddenError('Element belongs to a different board');
    }
    const reconciled = reconcileBoardElementOp(current, op);
    if (reconciled.outcome === 'reject') {
      if (current) {
        rejected.push(current);
      }
      continue;
    }
    const resolvedOp: BoardElementOp = reconciled.resolved
      ? {
          id: op.id,
          type: op.type,
          parentId: reconciled.resolved.parentId,
          index: reconciled.resolved.index,
          data: reconciled.resolved.data,
          version: reconciled.resolved.version,
          versionNonce: reconciled.resolved.versionNonce,
          isDeleted: reconciled.resolved.isDeleted,
        }
      : op;
    nextSeq += 1;
    const nextEntity: BoardElementEntity = {
      id: resolvedOp.id,
      thoughtsBoardId: boardId,
      type: resolvedOp.type,
      parentId: resolvedOp.parentId ?? null,
      index: resolvedOp.index,
      data: resolvedOp.data,
      version: resolvedOp.version,
      versionNonce: resolvedOp.versionNonce,
      seq: nextSeq,
      isDeleted: resolvedOp.isDeleted,
      createdById: current ? (current.createdById ?? userId) : userId,
      createdAt: current ? current.createdAt : now,
      updatedAt: now,
    };
    existingById.set(resolvedOp.id, nextEntity);
    accepted.push(nextEntity);
    pendingWrites.push({ op: resolvedOp, seq: nextSeq, exists: Boolean(current) });
  }

  return { nextSeq, accepted, rejected, pendingWrites };
}

function toFokeraPayload(
  boardId: string,
  op: BoardElementOp,
): Omit<CreateFokeraRecordInput, 'id'> {
  const data = op.data;
  return {
    thoughtsBoardId: boardId,
    elementId: op.id,
    name: typeof data.title === 'string' ? data.title : 'Untitled Fokera',
    content: typeof data.text === 'string' ? data.text : '',
    positionX: typeof data.x === 'number' ? data.x : 0,
    positionY: typeof data.y === 'number' ? data.y : 0,
    width: typeof data.width === 'number' ? data.width : 300,
    height: typeof data.height === 'number' ? data.height : 200,
  };
}

async function batchSyncCardsToFokeras(
  repos: CoreRepositories,
  ids: IdGeneratorPort,
  boardId: string,
  cardOps: readonly BoardElementOp[],
): Promise<void> {
  const existing = await repos.fokeras.findByElementIds(cardOps.map((op) => op.id));
  const byElementId = new Map(
    existing
      .filter((f): f is typeof f & { elementId: string } => Boolean(f.elementId))
      .map((f) => [f.elementId, f]),
  );

  const toDeleteIds: string[] = [];
  const toCreate: CreateFokeraRecordInput[] = [];
  const updatePromises: Promise<unknown>[] = [];

  for (const op of cardOps) {
    const current = byElementId.get(op.id);
    if (op.isDeleted) {
      if (current) {
        toDeleteIds.push(current.id);
      }
      continue;
    }
    const payload = toFokeraPayload(boardId, op);
    if (current) {
      updatePromises.push(
        repos.fokeras.update(current.id, {
          name: payload.name,
          content: payload.content,
          positionX: payload.positionX,
          positionY: payload.positionY,
          width: payload.width,
          height: payload.height,
        }),
      );
    } else {
      toCreate.push({ id: ids.cuid(), ...payload });
    }
  }

  const tasks: Promise<unknown>[] = [...updatePromises];
  if (toDeleteIds.length > 0) {
    tasks.push(repos.fokeras.deleteByIds(toDeleteIds));
  }
  if (toCreate.length > 0) {
    tasks.push(repos.fokeras.createMany(toCreate));
  }
  await Promise.all(tasks);
}

async function persistBoardElementWrites(
  repos: CoreRepositories,
  crypto: CryptoPort,
  ids: IdGeneratorPort,
  boardId: string,
  pendingWrites: readonly PendingBoardWrite[],
  userId: string,
  scope: ResolvedBoardCryptoScope | null,
  nextSeq: number,
): Promise<void> {
  const creates = pendingWrites.filter((p) => !p.exists);
  const updates = pendingWrites.filter((p) => p.exists);

  if (creates.length > 0) {
    const rows: CreateBoardElementRecordInput[] = await Promise.all(
      creates.map(async ({ op, seq }) => ({
        id: op.id,
        thoughtsBoardId: boardId,
        type: op.type,
        parentId: op.parentId ?? null,
        index: op.index,
        data: await encryptElementData(crypto, scope, op.data),
        version: op.version,
        versionNonce: op.versionNonce,
        seq,
        isDeleted: op.isDeleted,
        createdById: userId,
      })),
    );
    await repos.boardElements.createMany(rows);
  }

  if (updates.length > 0) {
    await Promise.all(
      updates.map(async ({ op, seq }) =>
        repos.boardElements.update(op.id, {
          type: op.type,
          parentId: op.parentId ?? null,
          index: op.index,
          data: await encryptElementData(crypto, scope, op.data),
          version: op.version,
          versionNonce: op.versionNonce,
          seq,
          isDeleted: op.isDeleted,
        }),
      ),
    );
  }

  await repos.thoughtsBoards.update(boardId, { seq: nextSeq });

  const cardOps = pendingWrites
    .filter((p) => p.op.type === 'card')
    .map((p) => p.op);
  if (cardOps.length > 0) {
    await batchSyncCardsToFokeras(repos, ids, boardId, cardOps);
  }
}

export function createBoardElementsPlugin(
  options: BoardElementsPluginOptions = {},
): LogyxPlugin {
  const flushDebounceMs = options.flushDebounceMs ?? 0;
  const roomTtlMs = options.roomTtlMs ?? DEFAULT_ROOM_TTL_MS;
  let roomManager: BoardRoomManager | null = null;
  let unsubscribeInvalidate: (() => void) | null = null;

  return {
    id: 'core.board-elements',
    name: 'Logyx Board Elements',
    version: '0.1.0',
    permissions: [
      'persistence:thoughts-boards',
      'persistence:board-elements',
      'persistence:fokeras',
      'persistence:thought-bubbles',
      'persistence:projects',
      'persistence:organizations',
      'persistence:uow',
      'crypto',
      'events',
      'outbox',
    ],
    setup(ctx: PluginSetupContext): void {
      const { repos, unitOfWork, ids, clock, crypto, logger, events } =
        ctx.adapters;
      const verifiedAccessUntil = new Map<string, number>();
      const pendingPermissionChecks = new Map<string, Promise<void>>();

      const manager = new BoardRoomManager({
        repos,
        unitOfWork,
        ids,
        crypto,
        logger,
        flushDebounceMs,
        roomTtlMs,
        persistWrites: (boardId, writes, userId, scope, nextSeq) =>
          persistBoardElementWrites(
            repos,
            crypto,
            ids,
            boardId,
            writes,
            userId,
            scope,
            nextSeq,
          ),
        onFlushed: async (boardId, flushedEntities, nextSeq, userId, scope) => {
          if (
            flushDebounceMs <= 0 ||
            !ctx.adapters.outbox ||
            scope?.scope !== 'org' ||
            flushedEntities.length === 0
          ) {
            return;
          }
          await ctx.adapters.outbox.append({
            workspaceId: scope.scopeId,
            entityType: 'boardElement',
            entityId: boardId,
            operation: 'upsert',
            payload: {
              boardId,
              seq: nextSeq,
              elements: flushedEntities,
            },
            actorId: userId,
          });
        },
      });
      roomManager = manager;

      unsubscribeInvalidate = events.subscribe<{
        readonly boardId?: string;
        readonly discardDirty?: boolean;
      }>('boardRoom:invalidate', (payload) => {
        if (payload?.boardId && flushDebounceMs > 0) {
          void manager.invalidate(payload.boardId, Boolean(payload.discardDirty));
        }
      });

      const ensureCachedPermission = async (
        cacheKey: string,
        boardId: string,
        userId: string,
        minRole: 'viewer' | 'member',
      ): Promise<void> => {
        const now = clock.now().getTime();
        const cachedExpiry = verifiedAccessUntil.get(cacheKey);
        if (cachedExpiry && cachedExpiry > now) {
          return;
        }
        const inFlight = pendingPermissionChecks.get(cacheKey);
        if (inFlight) {
          await inFlight;
          return;
        }
        const checkPromise = (async (): Promise<void> => {
          await assertBoardPermission(repos, boardId, userId, minRole);
          const expiresAt = clock.now().getTime() + ACCESS_CACHE_TTL_MS;
          verifiedAccessUntil.set(cacheKey, expiresAt);
          if (minRole === 'member') {
            verifiedAccessUntil.set(`read:${boardId}:${userId}`, expiresAt);
          }
        })().finally(() => {
          pendingPermissionChecks.delete(cacheKey);
        });
        pendingPermissionChecks.set(cacheKey, checkPromise);
        await checkPromise;
      };

      const verifyReadAccess = async (
        boardId: string,
        userId?: string,
        shareToken?: string,
      ): Promise<ThoughtsBoardEntity> => {
        const board = await repos.thoughtsBoards.findById(boardId);
        if (!board) {
          throw new NotFoundError('Board not found');
        }
        if (shareToken && board.isPublic && board.shareToken === shareToken) {
          return board;
        }
        if (!userId) {
          throw new ForbiddenError('Authentication required');
        }
        await ensureCachedPermission(
          `read:${boardId}:${userId}`,
          boardId,
          userId,
          'viewer',
        );
        return board;
      };

      ctx.registerQuery<
        z.infer<typeof verifyReadAccessInputSchema>,
        ThoughtsBoardEntity
      >({
        name: 'boardElements.verifyReadAccess',
        inputSchema: verifyReadAccessInputSchema,
        allowAnonymous: true,
        handler: async (input, actor) =>
          verifyReadAccess(input.boardId, actor?.userId, input.shareToken),
      });

      ctx.registerQuery<
        z.infer<typeof listBoardElementsInputSchema>,
        BoardElementEntity[]
      >({
        name: 'boardElements.list',
        inputSchema: listBoardElementsInputSchema,
        allowAnonymous: true,
        handler: async (input, actor) => {
          const board = await verifyReadAccess(
            input.boardId,
            actor?.userId,
            input.shareToken,
          );
          let mapped: BoardElementEntity[];
          if (flushDebounceMs > 0) {
            mapped = await manager.withBoardLock(input.boardId, async () => {
              const room = await manager.hydrateRoomLocked(board);
              return Array.from(room.elements.values());
            });
          } else {
            await ensureBoardMigrated(unitOfWork, repos, ids, board);
            const rows = await repos.boardElements.listByBoard(input.boardId);
            const scope = await resolveBoardCryptoScope(repos, board);
            mapped = await Promise.all(
              rows.map(async (row) => ({
                ...row,
                data: await decryptBoardElementData(crypto, scope, row.data),
              })),
            );
          }
          const filtered =
            typeof input.sinceSeq === 'number'
              ? mapped.filter((el) => el.seq > input.sinceSeq!)
              : mapped.filter((el) => !el.isDeleted);
          return filtered.sort((a, b) => a.index.localeCompare(b.index));
        },
      });

      ctx.registerCommand<
        z.infer<typeof applyOpsInputSchema>,
        ApplyBoardOpsResult
      >({
        name: 'boardElements.applyOps',
        inputSchema: applyOpsInputSchema,
        syncEntity: 'boardElement',
        syncOperation: 'upsert',
        extractSyncRecord: (input, output) => {
          if (flushDebounceMs > 0) {
            return null;
          }
          if (output.accepted.length === 0) {
            return null;
          }
          if (output.accepted.length === 1) {
            const el = output.accepted[0]!;
            return {
              entityId: el.id,
              operation: el.isDeleted ? 'delete' : 'upsert',
              payload: { ...el },
            };
          }
          return {
            entityId: input.boardId,
            operation: 'upsert',
            payload: {
              boardId: input.boardId,
              seq: output.seq,
              elements: output.accepted,
            },
          };
        },
        handler: async (input, actor) => {
          assertWritableActor(actor);
          if (input.ops.length > MAX_OPS_PER_BATCH) {
            throw new ValidationError(
              `Batch exceeds maximum of ${MAX_OPS_PER_BATCH} operations`,
            );
          }
          await ensureCachedPermission(
            `${input.boardId}:${actor.userId}`,
            input.boardId,
            actor.userId,
            'member',
          );

          const result = await manager.withBoardLock(input.boardId, async () => {
            if (flushDebounceMs > 0) {
              let room = manager.getWarmRoom(input.boardId);
              if (!room) {
                const board = await repos.thoughtsBoards.findById(input.boardId);
                if (!board) {
                  throw new NotFoundError('Board not found');
                }
                room = await manager.hydrateRoomLocked(board);
              }
              const evaluated = evaluateBatchOps(
                input.boardId,
                input.ops,
                room.elements,
                room.seq,
                actor.userId,
                clock.now(),
              );
              if (evaluated.pendingWrites.length > 0) {
                const needsImmediateFlush = manager.stageWritesLocked(
                  room,
                  evaluated.pendingWrites,
                  evaluated.nextSeq,
                  actor.userId,
                );
                if (needsImmediateFlush) {
                  manager.scheduleFlush(
                    input.boardId,
                    CREATE_DELETE_FLUSH_DELAY_MS,
                  );
                } else {
                  manager.scheduleFlush(input.boardId);
                }
              }
              return evaluated;
            }

            const [board, initialRows] = await Promise.all([
              repos.thoughtsBoards.findById(input.boardId),
              repos.boardElements.listByBoard(input.boardId),
            ]);
            if (!board) {
              throw new NotFoundError('Board not found');
            }
            let existingRows = initialRows;
            if (board.engineVersion < 2) {
              await ensureBoardMigrated(unitOfWork, repos, ids, board);
              existingRows = await repos.boardElements.listByBoard(input.boardId);
            }
            const scope = await resolveBoardCryptoScope(repos, board);
            const hasFieldClockOp = input.ops.some(
              (op) =>
                op.data._fieldClocks &&
                typeof op.data._fieldClocks === 'object',
            );
            const opIdSet = new Set(input.ops.map((op) => op.id));
            const preparedRows =
              hasFieldClockOp && scope
                ? await Promise.all(
                    existingRows.map(async (row) =>
                      opIdSet.has(row.id)
                        ? {
                            ...row,
                            data: await decryptBoardElementData(
                              crypto,
                              scope,
                              row.data,
                            ),
                          }
                        : row,
                    ),
                  )
                : existingRows;
            const existingById = new Map<string, BoardElementEntity>(
              preparedRows.map((row) => [row.id, row]),
            );
            const evaluated = evaluateBatchOps(
              input.boardId,
              input.ops,
              existingById,
              Number(board.seq ?? 0),
              actor.userId,
              clock.now(),
            );
            if (evaluated.pendingWrites.length > 0) {
              await persistBoardElementWrites(
                repos,
                crypto,
                ids,
                input.boardId,
                evaluated.pendingWrites,
                actor.userId,
                scope,
                evaluated.nextSeq,
              );
            }
            return evaluated;
          });

          if (result.pendingWrites.length > 0) {
            const opsEventPayload = {
              boardOps: {
                boardId: input.boardId,
                seq: result.nextSeq,
                actorId: actor.userId,
                clientId: input.clientId ?? null,
                elements: result.accepted,
              },
            };
            await Promise.all([
              events.publish(`boardOps:${input.boardId}`, opsEventPayload),
              events.publish('boardOps', opsEventPayload),
              publishDocumentUpdated(events, input.boardId, actor),
            ]);
          }

          return {
            seq: result.nextSeq,
            accepted: result.accepted,
            rejected: result.rejected,
          };
        },
      });

      ctx.registerCommand<
        z.infer<typeof updatePresenceInputSchema>,
        BoardCollaboratorPresence
      >({
        name: 'boardElements.updatePresence',
        inputSchema: updatePresenceInputSchema,
        handler: async (input, actor) => {
          const now = clock.now().getTime();
          const editCacheKey = `${input.boardId}:${actor.userId}`;
          const readCacheKey = `read:${input.boardId}:${actor.userId}`;
          const editExpiry = verifiedAccessUntil.get(editCacheKey) ?? 0;
          const readExpiry = verifiedAccessUntil.get(readCacheKey) ?? 0;
          if (editExpiry <= now && readExpiry <= now) {
            await ensureCachedPermission(
              readCacheKey,
              input.boardId,
              actor.userId,
              'viewer',
            );
          }
          const hasCursor =
            typeof input.cursorX === 'number' &&
            typeof input.cursorY === 'number';
          const trimmedChat =
            typeof input.chatMessage === 'string'
              ? input.chatMessage.trim()
              : null;
          const presence: BoardCollaboratorPresence = {
            boardId: input.boardId,
            userId: actor.userId,
            clientId: input.clientId ?? null,
            presenceSeq: input.presenceSeq ?? null,
            name: actor.name || actor.email || 'Collaborator',
            color: input.color || computeCollaboratorColor(actor.userId),
            cursor: hasCursor
              ? { x: input.cursorX!, y: input.cursorY! }
              : null,
            selectedIds: input.selectedIds ?? [],
            chatMessage:
              trimmedChat && trimmedChat.length > 0 ? trimmedChat : null,
            liveTransforms: input.liveTransforms ?? [],
            updatedAt: now,
          };
          const presencePayload = { boardPresence: presence };
          await Promise.all([
            events.publish(`boardPresence:${input.boardId}`, presencePayload),
            events.publish('boardPresence', presencePayload),
          ]);
          return presence;
        },
      });

      ctx.registerCommand<
        z.infer<typeof ensureMigratedInputSchema>,
        ThoughtsBoardEntity
      >({
        name: 'boardElements.ensureMigrated',
        inputSchema: ensureMigratedInputSchema,
        syncEntity: 'thoughtsBoard',
        syncOperation: 'upsert',
        handler: async (input, actor) => {
          assertWritableActor(actor);
          const board = await assertBoardPermission(
            repos,
            input.boardId,
            actor.userId,
            'viewer',
          );
          await ensureBoardMigrated(unitOfWork, repos, ids, board);
          if (flushDebounceMs > 0) {
            await manager.invalidate(input.boardId);
          }
          return (await repos.thoughtsBoards.findById(input.boardId)) ?? board;
        },
      });
    },
    async onShutdown(): Promise<void> {
      unsubscribeInvalidate?.();
      unsubscribeInvalidate = null;
      if (roomManager) {
        await roomManager.shutdown();
        roomManager = null;
      }
    },
  };
}
