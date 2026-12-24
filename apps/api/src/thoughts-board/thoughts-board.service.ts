import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type {
  ActorContext,
  LogyxKernel,
  ThoughtsBoardEntity,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';
import type { WorkspaceRole } from '../organizations/workspace-roles.js';
import { RedStringInput } from './dto/red-string.input.js';

export type ThoughtsBoardRecord = ThoughtsBoardEntity;

export function toBoardRecord(record: ThoughtsBoardEntity): ThoughtsBoardRecord {
  return {
    ...record,
    updatedAt:
      record.updatedAt instanceof Date
        ? record.updatedAt
        : new Date(record.updatedAt),
  };
}

function createUserActor(userId: string): ActorContext {
  return {
    userId,
    name: null,
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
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
 * ThoughtsBoardService is a thin NestJS facade over `@logyx/core`'s
 * `core.thoughts-board` plugin commands and queries.
 */
@Injectable()
export class ThoughtsBoardService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  async getOrCreateBoard(
    projectId: string,
    actor?: ActorContext | null,
  ): Promise<ThoughtsBoardRecord> {
    return runQuery<ThoughtsBoardRecord>(
      this.kernel,
      'thoughtsBoard.getOrCreateTeam',
      { projectId },
      actor ?? null,
    );
  }

  async getOrCreatePersonalBoard(
    userId: string,
    actor?: ActorContext | null,
  ): Promise<ThoughtsBoardRecord> {
    return runQuery<ThoughtsBoardRecord>(
      this.kernel,
      'thoughtsBoard.getOrCreatePersonal',
      {},
      actor ?? createUserActor(userId),
    );
  }

  async findByShareToken(
    shareToken: string,
  ): Promise<ThoughtsBoardRecord | null> {
    return runQuery<ThoughtsBoardRecord | null>(
      this.kernel,
      'thoughtsBoard.findByShareToken',
      { shareToken },
      null,
    );
  }

  public async checkReadPermission(
    boardId: string,
    userId: string,
  ): Promise<void> {
    return this.checkEditPermission(boardId, userId, 'viewer');
  }

  public async checkEditPermission(
    boardId: string,
    userId: string,
    minRole: WorkspaceRole = 'member',
  ): Promise<void> {
    await runQuery<boolean>(
      this.kernel,
      'thoughtsBoard.checkPermission',
      { boardId, minRole },
      createUserActor(userId),
    );
  }

  async toggleBoardPublic(
    boardId: string,
    userId: string,
    isPublic: boolean,
    actor?: ActorContext | null,
  ): Promise<ThoughtsBoardRecord> {
    return runCommand<ThoughtsBoardRecord>(
      this.kernel,
      'thoughtsBoard.togglePublic',
      { boardId, isPublic },
      actor ?? createUserActor(userId),
    );
  }

  async importFromPersonalBoard(
    userId: string,
    targetProjectId: string,
    fokeraIds?: string[],
    bubbleIds?: string[],
    actor?: ActorContext | null,
  ): Promise<ThoughtsBoardRecord> {
    return runCommand<ThoughtsBoardRecord>(
      this.kernel,
      'thoughtsBoard.importFromPersonal',
      { targetProjectId, fokeraIds, bubbleIds },
      actor ?? createUserActor(userId),
    );
  }

  async getBoardByProject(
    projectId: string,
    actor?: ActorContext | null,
  ): Promise<ThoughtsBoardRecord | null> {
    return runQuery<ThoughtsBoardRecord | null>(
      this.kernel,
      'thoughtsBoard.getByProject',
      { projectId },
      actor ?? null,
    );
  }

  async updateStrings(
    boardId: string,
    strings: RedStringInput[],
    actorId?: string,
    actor?: ActorContext | null,
  ): Promise<ThoughtsBoardRecord> {
    if (!actor && !actorId) {
      throw new ForbiddenException('Authentication required');
    }
    return runCommand<ThoughtsBoardRecord>(
      this.kernel,
      'thoughtsBoard.updateStrings',
      { boardId, strings },
      actor ?? createUserActor(actorId!),
    );
  }

  async clearBoard(
    boardId: string,
    actorId?: string,
    actor?: ActorContext | null,
  ): Promise<boolean> {
    if (!actor && !actorId) {
      throw new ForbiddenException('Authentication required');
    }
    return runCommand<boolean>(
      this.kernel,
      'thoughtsBoard.clear',
      { boardId },
      actor ?? createUserActor(actorId!),
    );
  }
}
