import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { createId } from '@paralleldrive/cuid2';
import { Prisma8Service } from '../prisma8.service.js';
import { TenantCryptoService } from '../common/crypto/tenant-crypto.service.js';
import {
  decryptBoardElementData,
  encryptBoardElementData,
  resolveBoardTenantScope,
  type ResolvedBoardScope,
} from './board-element-crypto.helper.js';
import {
  ThoughtsBoardService,
  toBoardRecord,
  type ThoughtsBoardRecord,
} from '../thoughts-board/thoughts-board.service.js';
import { BoardMigrationService } from './board-migration.service.js';
import type {
  BoardElementOpInput,
  UpdateBoardPresenceInput,
} from './dto/board-element-op.input.js';
import type {
  ApplyBoardOpsResult,
  BoardCollaboratorPresence,
  BoardElement,
} from './entities/board-element.entity.js';

const MAX_OPS_PER_BATCH = 500;
const ACCESS_CACHE_TTL_MS = 30_000;
const COLLAB_COLORS = ['#f43f5e', '#8b5cf6', '#06b6d4', '#f59e0b', '#10b981', '#ec4899', '#3b82f6'];

export function computeCollaboratorColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  }
  return COLLAB_COLORS[Math.abs(hash) % COLLAB_COLORS.length] ?? '#10b981';
}

export function toBoardElementEntity(row: Record<string, unknown>): BoardElement {
  return {
    id: String(row.id),
    thoughtsBoardId: String(row.thoughtsBoardId),
    type: String(row.type),
    parentId: (row.parentId as string | null | undefined) ?? null,
    index: String(row.index),
    data:
      row.data && typeof row.data === 'object'
        ? (row.data as Record<string, unknown>)
        : {},
    version: Number(row.version ?? 1),
    versionNonce: Number(row.versionNonce ?? 0),
    seq: Number(row.seq ?? 0),
    isDeleted: Boolean(row.isDeleted),
    createdById: (row.createdById as string | null | undefined) ?? null,
    createdAt: row.createdAt ? new Date(row.createdAt as string | number | Date) : new Date(),
    updatedAt: row.updatedAt ? new Date(row.updatedAt as string | number | Date) : new Date(),
  };
}

export function shouldAcceptBoardOp(
  existing: { version: number; versionNonce: number } | null | undefined,
  incoming: { version: number; versionNonce: number },
): boolean {
  if (!existing) return true;
  if (incoming.version > existing.version) return true;
  if (incoming.version < existing.version) return false;
  return incoming.versionNonce < existing.versionNonce;
}

@Injectable()
export class BoardElementsService {
  private readonly verifiedAccessUntil = new Map<string, number>();

  constructor(
    private readonly prisma8: Prisma8Service,
    private readonly thoughtsBoardService: ThoughtsBoardService,
    private readonly boardMigrationService: BoardMigrationService,
    @Optional() private readonly tenantCrypto?: TenantCryptoService,
  ) {}

  async verifyReadAccess(
    boardId: string,
    userId?: string,
    shareToken?: string,
  ): Promise<ThoughtsBoardRecord> {
    const rawBoard = await this.prisma8.orm.public.ThoughtsBoard.first({
      id: boardId,
    });
    if (!rawBoard) throw new NotFoundException('Board not found');
    const board = toBoardRecord(rawBoard);

    if (shareToken && board.isPublic && board.shareToken === shareToken) {
      return board;
    }
    if (!userId) {
      throw new ForbiddenException('Authentication required');
    }
    await this.ensureCachedReadPermission(boardId, userId);
    return board;
  }

  private async ensureCachedReadPermission(
    boardId: string,
    userId: string,
  ): Promise<void> {
    const cacheKey = `read:${boardId}:${userId}`;
    const cachedExpiry = this.verifiedAccessUntil.get(cacheKey);
    const now = Date.now();
    if (!cachedExpiry || cachedExpiry <= now) {
      if (typeof this.thoughtsBoardService.checkReadPermission === 'function') {
        await this.thoughtsBoardService.checkReadPermission(boardId, userId);
      } else {
        await this.thoughtsBoardService.checkEditPermission(boardId, userId);
      }
      this.verifiedAccessUntil.set(cacheKey, now + ACCESS_CACHE_TTL_MS);
    }
  }

  private async ensureCachedEditPermission(
    boardId: string,
    userId: string,
  ): Promise<void> {
    const cacheKey = `${boardId}:${userId}`;
    const cachedExpiry = this.verifiedAccessUntil.get(cacheKey);
    const now = Date.now();
    if (!cachedExpiry || cachedExpiry <= now) {
      await this.thoughtsBoardService.checkEditPermission(boardId, userId);
      this.verifiedAccessUntil.set(cacheKey, now + ACCESS_CACHE_TTL_MS);
    }
  }

  async getBoardElements(
    boardId: string,
    userId?: string,
    sinceSeq?: number,
    shareToken?: string,
  ): Promise<BoardElement[]> {
    const board = await this.verifyReadAccess(boardId, userId, shareToken);
    await this.boardMigrationService.ensureBoardMigrated(board);

    const rows = (await this.prisma8.orm.public.BoardElement.where({
      thoughtsBoardId: boardId,
    }).all()) as unknown as Record<string, unknown>[];

    const scope = await resolveBoardTenantScope(this.prisma8, board);
    const mapped = await Promise.all(
      rows.map(async (r) => {
        const entity = toBoardElementEntity(r);
        if (!scope || !this.tenantCrypto) return entity;
        return {
          ...entity,
          data: await decryptBoardElementData(
            this.tenantCrypto,
            scope,
            entity.data,
          ),
        };
      }),
    );
    const filtered =
      typeof sinceSeq === 'number'
        ? mapped.filter((el) => el.seq > sinceSeq)
        : mapped.filter((el) => !el.isDeleted);

    return filtered.sort((a, b) => a.index.localeCompare(b.index));
  }

  async applyBoardOps(
    boardId: string,
    ops: BoardElementOpInput[],
    userId: string,
    onAccepted?: (seq: number, accepted: BoardElement[]) => void | Promise<void>,
  ): Promise<ApplyBoardOpsResult> {
    if (ops.length > MAX_OPS_PER_BATCH) {
      throw new BadRequestException(
        `Batch exceeds maximum of ${MAX_OPS_PER_BATCH} operations`,
      );
    }
    await this.ensureCachedEditPermission(boardId, userId);

    const [rawBoard, initialRows] = await Promise.all([
      this.prisma8.orm.public.ThoughtsBoard.first({ id: boardId }),
      this.prisma8.orm.public.BoardElement.where({
        thoughtsBoardId: boardId,
      }).all(),
    ]);
    if (!rawBoard) throw new NotFoundException('Board not found');
    const board = toBoardRecord(rawBoard);

    let existingRows = initialRows as unknown as Record<string, unknown>[];
    if (board.engineVersion < 2) {
      await this.boardMigrationService.ensureBoardMigrated(board);
      existingRows = (await this.prisma8.orm.public.BoardElement.where({
        thoughtsBoardId: boardId,
      }).all()) as unknown as Record<string, unknown>[];
    }

    const existingById = new Map<string, BoardElement>(
      existingRows.map((r) => {
        const entity = toBoardElementEntity(r);
        return [entity.id, entity];
      }),
    );

    let nextSeq = Number((rawBoard as Record<string, unknown>).seq ?? 0);
    const now = new Date();
    const accepted: BoardElement[] = [];
    const rejected: BoardElement[] = [];
    const pendingWrites: Array<{
      op: BoardElementOpInput;
      seq: number;
      exists: boolean;
    }> = [];

    for (const op of ops) {
      const current = existingById.get(op.id);
      if (current && current.thoughtsBoardId !== boardId) {
        throw new ForbiddenException('Element belongs to a different board');
      }
      if (!shouldAcceptBoardOp(current, op)) {
        if (current) rejected.push(current);
        continue;
      }
      nextSeq += 1;
      const optimisticEntity: BoardElement = {
        id: op.id,
        thoughtsBoardId: boardId,
        type: op.type,
        parentId: op.parentId ?? null,
        index: op.index,
        data: op.data && typeof op.data === 'object' ? op.data : {},
        version: op.version,
        versionNonce: op.versionNonce,
        seq: nextSeq,
        isDeleted: op.isDeleted,
        createdById: current ? current.createdById ?? userId : userId,
        createdAt: current ? current.createdAt : now,
        updatedAt: now,
      };
      existingById.set(op.id, optimisticEntity);
      accepted.push(optimisticEntity);
      pendingWrites.push({
        op,
        seq: nextSeq,
        exists: Boolean(current),
      });
    }

    if (accepted.length > 0 && onAccepted) {
      await onAccepted(nextSeq, accepted);
    }

    if (pendingWrites.length > 0) {
      const scope = await resolveBoardTenantScope(this.prisma8, board);
      await Promise.all([
        this.persistBatchOps(boardId, pendingWrites, userId, scope),
        this.prisma8.orm.public.ThoughtsBoard.where({ id: boardId }).updateFirst({
          seq: nextSeq,
        }),
      ]);
    }

    return { seq: nextSeq, accepted, rejected };
  }

  async buildPresenceEvent(
    input: UpdateBoardPresenceInput,
    user: { id: string; name?: string | null; email?: string | null },
  ): Promise<BoardCollaboratorPresence> {
    const cacheKey = `${input.boardId}:${user.id}`;
    const cachedExpiry = this.verifiedAccessUntil.get(cacheKey);
    if (!cachedExpiry || cachedExpiry <= Date.now()) {
      await this.verifyReadAccess(input.boardId, user.id);
    }
    const hasCursor =
      typeof input.cursorX === 'number' && typeof input.cursorY === 'number';
    return {
      boardId: input.boardId,
      userId: user.id,
      name: user.name || user.email || 'Collaborator',
      color: input.color || computeCollaboratorColor(user.id),
      cursor: hasCursor ? { x: input.cursorX!, y: input.cursorY! } : null,
      selectedIds: input.selectedIds ?? [],
      updatedAt: Date.now(),
    };
  }

  private async persistBatchOps(
    boardId: string,
    pendingWrites: Array<{
      op: BoardElementOpInput;
      seq: number;
      exists: boolean;
    }>,
    userId: string,
    scope: ResolvedBoardScope | null = null,
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const creates = pendingWrites.filter((p) => !p.exists);
    const updates = pendingWrites.filter((p) => p.exists);

    // 1. Batch create new elements
    if (creates.length > 0) {
      const createdRows = await Promise.all(
        creates.map(async ({ op, seq }) => {
          const persistedData = await encryptBoardElementData(
            this.tenantCrypto,
            scope,
            op.data && typeof op.data === 'object' ? op.data : {},
          );
          return {
            id: op.id,
            thoughtsBoardId: boardId,
            type: op.type,
            parentId: op.parentId ?? null,
            index: op.index,
            data: persistedData,
            version: op.version,
            versionNonce: op.versionNonce,
            seq,
            isDeleted: op.isDeleted,
            createdById: userId,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
        }),
      );

      const be = this.prisma8.orm.public.BoardElement as unknown as {
        create: (input: Record<string, unknown>) => Promise<unknown>;
        createAll?: (rows: Record<string, unknown>[]) => Promise<unknown>;
      };
      if (typeof be.createAll === 'function') {
        await be.createAll(createdRows);
      } else {
        await Promise.all(createdRows.map((row) => be.create(row)));
      }
    }

    // 2. Batch update existing elements
    if (updates.length > 0) {
      const updatePayloads = await Promise.all(
        updates.map(async ({ op, seq }) => {
          const persistedData = await encryptBoardElementData(
            this.tenantCrypto,
            scope,
            op.data && typeof op.data === 'object' ? op.data : {},
          );
          return {
            id: op.id,
            patch: {
              type: op.type,
              parentId: op.parentId ?? null,
              index: op.index,
              data: persistedData as never,
              version: op.version,
              versionNonce: op.versionNonce,
              seq,
              isDeleted: op.isDeleted,
              updatedAt: nowIso as never,
            },
          };
        }),
      );

      await Promise.all(
        updatePayloads.map(({ id, patch }) =>
          this.prisma8.orm.public.BoardElement.where({ id }).updateFirst(patch),
        ),
      );
    }

    // 3. Batch sync cards to fokeras
    const cardOps = pendingWrites
      .filter((p) => p.op.type === 'card')
      .map((p) => p.op);

    if (cardOps.length > 0) {
      await this.batchSyncCardsToFokeras(boardId, cardOps);
    }
  }

  private async batchSyncCardsToFokeras(
    boardId: string,
    cardOps: BoardElementOpInput[],
  ): Promise<void> {
    type ExistingFokeraRow = { id: string; elementId?: string | null };
    type FokeraPatchPayload = {
      name: string;
      content: never;
      positionX: number;
      positionY: number;
      width: number;
      height: number;
      updatedAt: never;
    };

    const cardElementIds = cardOps.map((op) => op.id);
    const existingByElementId = new Map<string, ExistingFokeraRow>();

    // Attempt batched lookup
    try {
      const fokeraDelegate = this.prisma8.orm.public.Fokera as unknown as {
        where: (
          fn: (f: { elementId: { in: (ids: string[]) => unknown } }) => unknown,
        ) => { all: () => Promise<ExistingFokeraRow[]> };
      };
      const existingFokeras: ExistingFokeraRow[] =
        (await fokeraDelegate
          .where((f) => f.elementId.in(cardElementIds))
          .all()) || [];
      for (const f of existingFokeras) {
        if (f.elementId) existingByElementId.set(f.elementId, f);
      }
    } catch {
      // Fallback if .in() is not supported on mock
    }

    // Fallback individual check for mocks/environments where elementId.in wasn't matched
    const fokeraFirstDelegate = this.prisma8.orm.public.Fokera as unknown as {
      first?: (filter: { elementId: string }) => Promise<ExistingFokeraRow | null>;
    };
    if (
      existingByElementId.size === 0 &&
      typeof fokeraFirstDelegate.first === 'function'
    ) {
      for (const op of cardOps) {
        const f = await this.prisma8.orm.public.Fokera.first({
          elementId: op.id,
        });
        if (f) existingByElementId.set(op.id, f);
      }
    }

    const toDeleteIds: string[] = [];
    const toUpdate: Array<{ id: string; patch: FokeraPatchPayload }> = [];
    const toCreate: Array<Record<string, unknown>> = [];
    const nowIso = new Date().toISOString();

    for (const op of cardOps) {
      const existingFokera = existingByElementId.get(op.id);
      if (op.isDeleted) {
        if (existingFokera) {
          toDeleteIds.push(existingFokera.id);
        }
        continue;
      }

      const data = op.data ?? {};
      const name = typeof data.title === 'string' ? data.title : 'Untitled Fokera';
      const text = typeof data.text === 'string' ? data.text : '';
      const positionX = typeof data.x === 'number' ? data.x : 0;
      const positionY = typeof data.y === 'number' ? data.y : 0;
      const width = typeof data.width === 'number' ? data.width : 300;
      const height = typeof data.height === 'number' ? data.height : 200;

      if (existingFokera) {
        toUpdate.push({
          id: existingFokera.id,
          patch: {
            name,
            content: text as never,
            positionX,
            positionY,
            width,
            height,
            updatedAt: nowIso as never,
          },
        });
      } else {
        toCreate.push({
          id: createId(),
          thoughtsBoardId: boardId,
          elementId: op.id,
          name,
          content: text,
          positionX,
          positionY,
          width,
          height,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    }

    const deletePromises = toDeleteIds.map((id) =>
      this.prisma8.orm.public.Fokera.where({ id }).deleteFirst(),
    );
    const updatePromises = toUpdate.map(({ id, patch }) =>
      this.prisma8.orm.public.Fokera.where({ id }).updateFirst(patch),
    );
    const createPromises = toCreate.map((row) =>
      (
        this.prisma8.orm.public.Fokera as unknown as {
          create: (input: Record<string, unknown>) => Promise<unknown>;
        }
      ).create(row),
    );

    await Promise.all([
      ...deletePromises,
      ...updatePromises,
      ...createPromises,
    ]);
  }

  private async persistSingleOp(
    boardId: string,
    op: BoardElementOpInput,
    userId: string,
    seq: number,
    exists: boolean,
    scope: ResolvedBoardScope | null = null,
  ): Promise<BoardElement> {
    const nowIso = new Date().toISOString();
    const persistedData = await encryptBoardElementData(
      this.tenantCrypto,
      scope,
      op.data && typeof op.data === 'object' ? op.data : {},
    );
    if (exists) {
      const updated = await this.prisma8.orm.public.BoardElement.where({
        id: op.id,
      }).updateFirst({
        type: op.type,
        parentId: op.parentId ?? null,
        index: op.index,
        data: persistedData as never,
        version: op.version,
        versionNonce: op.versionNonce,
        seq,
        isDeleted: op.isDeleted,
        updatedAt: nowIso as never,
      });
      return toBoardElementEntity(updated as unknown as Record<string, unknown>);
    }

    const created = await (
      this.prisma8.orm.public.BoardElement as unknown as {
        create: (input: Record<string, unknown>) => Promise<Record<string, unknown>>;
      }
    ).create({
      id: op.id,
      thoughtsBoardId: boardId,
      type: op.type,
      parentId: op.parentId ?? null,
      index: op.index,
      data: persistedData,
      version: op.version,
      versionNonce: op.versionNonce,
      seq,
      isDeleted: op.isDeleted,
      createdById: userId,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    return toBoardElementEntity(created);
  }

  private async syncCardToFokera(
    boardId: string,
    op: BoardElementOpInput,
  ): Promise<void> {
    const existingFokera = await this.prisma8.orm.public.Fokera.first({
      elementId: op.id,
    });

    if (op.isDeleted) {
      if (existingFokera) {
        await this.prisma8.orm.public.Fokera.where({ id: existingFokera.id }).deleteFirst();
      }
      return;
    }

    const data = op.data ?? {};
    const name = typeof data.title === 'string' ? data.title : 'Untitled Fokera';
    const text = typeof data.text === 'string' ? data.text : '';
    const positionX = typeof data.x === 'number' ? data.x : 0;
    const positionY = typeof data.y === 'number' ? data.y : 0;
    const width = typeof data.width === 'number' ? data.width : 300;
    const height = typeof data.height === 'number' ? data.height : 200;

    const nowIso = new Date().toISOString();
    if (existingFokera) {
      await this.prisma8.orm.public.Fokera.where({ id: existingFokera.id }).updateFirst({
        name,
        content: text as never,
        positionX,
        positionY,
        width,
        height,
        updatedAt: nowIso as never,
      });
      return;
    }

    await (
      this.prisma8.orm.public.Fokera as unknown as {
        create: (input: Record<string, unknown>) => Promise<unknown>;
      }
    ).create({
      id: createId(),
      thoughtsBoardId: boardId,
      elementId: op.id,
      name,
      content: text,
      positionX,
      positionY,
      width,
      height,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }
}
