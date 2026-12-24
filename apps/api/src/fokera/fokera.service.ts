import { Inject, Injectable } from '@nestjs/common';
import type { ActorContext, FokeraEntity, LogyxKernel } from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';
import { RedStringInput } from '../thoughts-board/dto/red-string.input.js';

export type FokeraRecord = FokeraEntity;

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

/**
 * FokeraService is a thin NestJS facade over `@logyx/core`'s `core.fokera`
 * plugin commands and queries.
 */
@Injectable()
export class FokeraService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  async listByWorkspace(
    workspaceId: string,
    projectId?: string | null,
    includeContent: boolean = false,
    actor: ActorContext | null = null,
  ): Promise<FokeraRecord[]> {
    const normalizedProjectId =
      typeof projectId === 'string' && projectId.length > 0
        ? projectId
        : undefined;

    return runQuery<FokeraRecord[]>(
      this.kernel,
      'fokera.listByWorkspace',
      {
        workspaceId,
        ...(normalizedProjectId ? { projectId: normalizedProjectId } : {}),
        includeContent,
      },
      actor,
    );
  }

  async createFokera(
    thoughtsBoardId: string,
    positionX: number,
    positionY: number,
    actor: ActorContext | null = null,
    name?: string | null,
  ): Promise<FokeraRecord> {
    return runCommand<FokeraRecord>(
      this.kernel,
      'fokera.create',
      { thoughtsBoardId, positionX, positionY, name },
      actor,
    );
  }

  async updateFokeraName(
    id: string,
    name: string,
    actor: ActorContext | null = null,
  ): Promise<FokeraRecord> {
    return runCommand<FokeraRecord>(
      this.kernel,
      'fokera.updateName',
      { id, name },
      actor,
    );
  }

  async updateFokeraContent(
    id: string,
    content: unknown,
    actor: ActorContext | null = null,
  ): Promise<FokeraRecord> {
    return runCommand<FokeraRecord>(
      this.kernel,
      'fokera.updateContent',
      { id, content },
      actor,
    );
  }

  async updateFokeraPosition(
    id: string,
    positionX: number,
    positionY: number,
    actor: ActorContext | null = null,
    thoughtBubbleId?: string | null,
  ): Promise<FokeraRecord> {
    return runCommand<FokeraRecord>(
      this.kernel,
      'fokera.updatePosition',
      {
        id,
        positionX,
        positionY,
        ...(thoughtBubbleId !== undefined ? { thoughtBubbleId } : {}),
      },
      actor,
    );
  }

  async updateFokeraSize(
    id: string,
    width: number,
    height: number,
    actor: ActorContext | null = null,
  ): Promise<FokeraRecord> {
    return runCommand<FokeraRecord>(
      this.kernel,
      'fokera.updateSize',
      { id, width, height },
      actor,
    );
  }

  async updateFokeraColor(
    id: string,
    color?: string | null,
    actor: ActorContext | null = null,
  ): Promise<FokeraRecord> {
    return runCommand<FokeraRecord>(
      this.kernel,
      'fokera.updateColor',
      { id, color },
      actor,
    );
  }

  async assignFokeraToBubble(
    id: string,
    actor: ActorContext | null = null,
    thoughtBubbleId?: string | null,
  ): Promise<FokeraRecord> {
    return runCommand<FokeraRecord>(
      this.kernel,
      'fokera.assignToBubble',
      { id, thoughtBubbleId },
      actor,
    );
  }

  async deleteFokera(
    id: string,
    boardId: string,
    strings: RedStringInput[],
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'fokera.delete',
      { id, boardId, strings },
      actor,
    );
  }

  async deleteFokeras(
    ids: string[],
    boardId: string,
    strings: RedStringInput[],
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'fokera.deleteMany',
      { ids, boardId, strings },
      actor,
    );
  }
}
