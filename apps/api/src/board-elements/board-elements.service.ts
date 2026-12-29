import { Inject, Injectable } from '@nestjs/common';
import {
  computeCollaboratorColor,
  flattenFokeraContentToText,
  shouldAcceptBoardOp,
  type ActorContext,
  type LogyxKernel,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';
import type { ThoughtsBoardRecord } from '../thoughts-board/thoughts-board.service.js';
import type {
  BoardElementOpInput,
  UpdateBoardPresenceInput,
} from './dto/board-element-op.input.js';
import {
  recordApplyOpsMetric,
  recordPresenceMetric,
  startCollabMetricTimer,
} from './collab-metrics.js';
import type {
  ApplyBoardOpsResult,
  BoardCollaboratorPresence,
  BoardElement,
} from './entities/board-element.entity.js';

export {
  computeCollaboratorColor,
  flattenFokeraContentToText,
  shouldAcceptBoardOp,
};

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
    createdAt: row.createdAt
      ? new Date(row.createdAt as string | number | Date)
      : new Date(),
    updatedAt: row.updatedAt
      ? new Date(row.updatedAt as string | number | Date)
      : new Date(),
  };
}

function createUserActor(
  userId: string,
  name?: string | null,
  email?: string | null,
): ActorContext {
  return {
    userId,
    name: name ?? null,
    email: email ?? null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

function resolveOptionalActor(
  userId?: string,
  actor?: ActorContext | null,
): ActorContext | null {
  if (actor) {
    return actor;
  }
  return userId ? createUserActor(userId) : null;
}

async function runQuery<T>(
  kernel: LogyxKernel,
  name: string,
  input: unknown,
  actor: ActorContext | null,
): Promise<T> {
  try {
    return await kernel.executeQuery<T>(name, input, actor);
  } catch (error) {
    return mapDomainErrorToNest(error);
  }
}

async function runCommand<T>(
  kernel: LogyxKernel,
  name: string,
  input: unknown,
  actor: ActorContext | null,
): Promise<T> {
  try {
    return await kernel.executeCommand<T>(name, input, actor);
  } catch (error) {
    return mapDomainErrorToNest(error);
  }
}

/**
 * BoardElementsService is a thin NestJS facade over `@logyx/core`'s
 * `core.board-elements` plugin commands and queries.
 */
@Injectable()
export class BoardElementsService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  async verifyReadAccess(
    boardId: string,
    userId?: string,
    shareToken?: string,
    actor?: ActorContext | null,
  ): Promise<ThoughtsBoardRecord> {
    return runQuery<ThoughtsBoardRecord>(
      this.kernel,
      'boardElements.verifyReadAccess',
      { boardId, shareToken: shareToken || undefined },
      resolveOptionalActor(userId, actor),
    );
  }

  async getBoardElements(
    boardId: string,
    userId?: string,
    sinceSeq?: number,
    shareToken?: string,
    actor?: ActorContext | null,
  ): Promise<BoardElement[]> {
    return runQuery<BoardElement[]>(
      this.kernel,
      'boardElements.list',
      {
        boardId,
        sinceSeq: typeof sinceSeq === 'number' ? sinceSeq : undefined,
        shareToken: shareToken || undefined,
      },
      resolveOptionalActor(userId, actor),
    );
  }

  async applyBoardOps(
    boardId: string,
    ops: BoardElementOpInput[],
    userId: string,
    actor?: ActorContext | null,
    clientId?: string,
  ): Promise<ApplyBoardOpsResult> {
    const startMs = startCollabMetricTimer();
    try {
      return await runCommand<ApplyBoardOpsResult>(
        this.kernel,
        'boardElements.applyOps',
        { boardId, ops, ...(clientId ? { clientId } : {}) },
        actor ?? createUserActor(userId),
      );
    } finally {
      recordApplyOpsMetric(startMs);
    }
  }

  async buildPresenceEvent(
    input: UpdateBoardPresenceInput,
    user: { id: string; name?: string | null; email?: string | null },
    actor?: ActorContext | null,
  ): Promise<BoardCollaboratorPresence> {
    const startMs = startCollabMetricTimer();
    try {
      return await runCommand<BoardCollaboratorPresence>(
        this.kernel,
        'boardElements.updatePresence',
        {
          boardId: input.boardId,
          ...(input.clientId ? { clientId: input.clientId } : {}),
          ...(typeof input.presenceSeq === 'number'
            ? { presenceSeq: input.presenceSeq }
            : {}),
          cursorX: input.cursorX ?? undefined,
          cursorY: input.cursorY ?? undefined,
          selectedIds: input.selectedIds,
          color: input.color ?? undefined,
          chatMessage: input.chatMessage ?? undefined,
          ...(input.liveTransforms
            ? {
                liveTransforms: input.liveTransforms.map((t) => ({
                  id: t.id,
                  x: t.x,
                  y: t.y,
                  ...(t.width != null ? { width: t.width } : {}),
                  ...(t.height != null ? { height: t.height } : {}),
                  ...(t.angle != null ? { angle: t.angle } : {}),
                })),
              }
            : {}),
        },
        actor ?? createUserActor(user.id, user.name, user.email),
      );
    } finally {
      recordPresenceMetric(startMs);
    }
  }
}
