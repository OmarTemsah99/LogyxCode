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
  resolveBoardCryptoScope,
  shouldAcceptBoardOp,
  type ResolvedBoardCryptoScope,
} from '../thoughts-board/board-helpers.js';
import { ensureBoardMigrated } from '../thoughts-board/board-migration.js';

export const MAX_OPS_PER_BATCH = 500;
export const ACCESS_CACHE_TTL_MS = 30_000;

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
});

const updatePresenceInputSchema = z.object({
  boardId: z.string().min(1),
  cursorX: z.number().optional(),
  cursorY: z.number().optional(),
  selectedIds: z.array(z.string()).optional(),
  color: z.string().optional(),
  chatMessage: z.string().max(140).nullable().optional(),
});

const ensureMigratedInputSchema = z.object({
  boardId: z.string().min(1),
});

interface PendingWrite {
  readonly op: BoardElementOp;
  readonly seq: number;
  readonly exists: boolean;
}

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

async function decryptElementData(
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

function evaluateBatchOps(
  boardId: string,
  ops: readonly BoardElementOp[],
  existingRows: readonly BoardElementEntity[],
  initialSeq: number,
  userId: string,
  now: Date,
): {
  nextSeq: number;
  accepted: BoardElementEntity[];
  rejected: BoardElementEntity[];
  pendingWrites: PendingWrite[];
} {
  const existingById = new Map<string, BoardElementEntity>(
    existingRows.map((row) => [row.id, row]),
  );
  let nextSeq = initialSeq;
  const accepted: BoardElementEntity[] = [];
  const rejected: BoardElementEntity[] = [];
  const pendingWrites: PendingWrite[] = [];

  for (const op of ops) {
    const current = existingById.get(op.id);
    if (current && current.thoughtsBoardId !== boardId) {
      throw new ForbiddenError('Element belongs to a different board');
    }
    if (!shouldAcceptBoardOp(current, op)) {
      if (current) {
        rejected.push(current);
      }
      continue;
    }
    nextSeq += 1;
    const nextEntity: BoardElementEntity = {
      id: op.id,
      thoughtsBoardId: boardId,
      type: op.type,
      parentId: op.parentId ?? null,
      index: op.index,
      data: op.data,
      version: op.version,
      versionNonce: op.versionNonce,
      seq: nextSeq,
      isDeleted: op.isDeleted,
      createdById: current ? (current.createdById ?? userId) : userId,
      createdAt: current ? current.createdAt : now,
      updatedAt: now,
    };
    existingById.set(op.id, nextEntity);
    accepted.push(nextEntity);
    pendingWrites.push({ op, seq: nextSeq, exists: Boolean(current) });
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
  pendingWrites: readonly PendingWrite[],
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

export function createBoardElementsPlugin(): LogyxPlugin {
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
    ],
    setup(ctx: PluginSetupContext): void {
      const { repos, unitOfWork, ids, clock, crypto, events } = ctx.adapters;
      const verifiedAccessUntil = new Map<string, number>();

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
        await assertBoardPermission(repos, boardId, userId, minRole);
        verifiedAccessUntil.set(cacheKey, now + ACCESS_CACHE_TTL_MS);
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
          await ensureBoardMigrated(unitOfWork, repos, ids, board);
          const rows = await repos.boardElements.listByBoard(input.boardId);
          const scope = await resolveBoardCryptoScope(repos, board);
          const mapped = await Promise.all(
            rows.map(async (row) => ({
              ...row,
              data: await decryptElementData(crypto, scope, row.data),
            })),
          );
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

          const { nextSeq, accepted, rejected, pendingWrites } =
            evaluateBatchOps(
              input.boardId,
              input.ops,
              existingRows,
              Number(board.seq ?? 0),
              actor.userId,
              clock.now(),
            );

          if (pendingWrites.length > 0) {
            const scope = await resolveBoardCryptoScope(repos, board);
            await persistBoardElementWrites(
              repos,
              crypto,
              ids,
              input.boardId,
              pendingWrites,
              actor.userId,
              scope,
              nextSeq,
            );
            await Promise.all([
              events.publish('boardOps', {
                boardOps: {
                  boardId: input.boardId,
                  seq: nextSeq,
                  actorId: actor.userId,
                  elements: accepted,
                },
              }),
              publishDocumentUpdated(events, input.boardId, actor),
            ]);
          }

          return { seq: nextSeq, accepted, rejected };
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
          const cachedExpiry = verifiedAccessUntil.get(editCacheKey);
          if (!cachedExpiry || cachedExpiry <= now) {
            await verifyReadAccess(input.boardId, actor.userId);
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
            name: actor.name || actor.email || 'Collaborator',
            color: input.color || computeCollaboratorColor(actor.userId),
            cursor: hasCursor
              ? { x: input.cursorX!, y: input.cursorY! }
              : null,
            selectedIds: input.selectedIds ?? [],
            chatMessage:
              trimmedChat && trimmedChat.length > 0 ? trimmedChat : null,
            updatedAt: now,
          };
          await events.publish('boardPresence', { boardPresence: presence });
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
          return (await repos.thoughtsBoards.findById(input.boardId)) ?? board;
        },
      });
    },
  };
}
