import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createId } from '@paralleldrive/cuid2';
import { Prisma8Service } from '../prisma8.service.js';
import {
  ThoughtsBoardService,
  toBoardRecord,
  type ThoughtsBoardRecord,
} from '../thoughts-board/thoughts-board.service.js';
import { BoardMigrationService } from './board-migration.service.js';
import type { BoardElementOpInput } from './dto/board-element-op.input.js';
import type {
  ApplyBoardOpsResult,
  BoardElement,
} from './entities/board-element.entity.js';

const MAX_OPS_PER_BATCH = 500;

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
  constructor(
    private readonly prisma8: Prisma8Service,
    private readonly thoughtsBoardService: ThoughtsBoardService,
    private readonly boardMigrationService: BoardMigrationService,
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
    await this.thoughtsBoardService.checkEditPermission(boardId, userId);
    return board;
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

    const mapped = rows.map(toBoardElementEntity);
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
  ): Promise<ApplyBoardOpsResult> {
    if (ops.length > MAX_OPS_PER_BATCH) {
      throw new BadRequestException(
        `Batch exceeds maximum of ${MAX_OPS_PER_BATCH} operations`,
      );
    }
    await this.thoughtsBoardService.checkEditPermission(boardId, userId);

    const rawBoard = await this.prisma8.orm.public.ThoughtsBoard.first({
      id: boardId,
    });
    if (!rawBoard) throw new NotFoundException('Board not found');
    const board = toBoardRecord(rawBoard);
    await this.boardMigrationService.ensureBoardMigrated(board);

    const existingRows = (await this.prisma8.orm.public.BoardElement.where({
      thoughtsBoardId: boardId,
    }).all()) as unknown as Record<string, unknown>[];
    const existingById = new Map<string, BoardElement>(
      existingRows.map((r) => {
        const entity = toBoardElementEntity(r);
        return [entity.id, entity];
      }),
    );

    let nextSeq = Number((rawBoard as Record<string, unknown>).seq ?? 0);
    const accepted: BoardElement[] = [];
    const rejected: BoardElement[] = [];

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
      const saved = await this.persistSingleOp(boardId, op, userId, nextSeq, Boolean(current));
      existingById.set(saved.id, saved);
      accepted.push(saved);
      if (op.type === 'card') {
        await this.syncCardToFokera(boardId, op);
      }
    }

    if (accepted.length > 0) {
      await this.prisma8.orm.public.ThoughtsBoard.where({ id: boardId }).update({
        seq: nextSeq,
      });
    }

    return { seq: nextSeq, accepted, rejected };
  }

  private async persistSingleOp(
    boardId: string,
    op: BoardElementOpInput,
    userId: string,
    seq: number,
    exists: boolean,
  ): Promise<BoardElement> {
    const nowIso = new Date().toISOString();
    if (exists) {
      const updated = await this.prisma8.orm.public.BoardElement.where({
        id: op.id,
      }).update({
        type: op.type,
        parentId: op.parentId ?? null,
        index: op.index,
        data: op.data as never,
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
      data: op.data,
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
        await this.prisma8.orm.public.Fokera.where({ id: existingFokera.id }).delete();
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
      await this.prisma8.orm.public.Fokera.where({ id: existingFokera.id }).update({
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
