import { Inject, Injectable } from '@nestjs/common';
import type {
  ActorContext,
  LogyxKernel,
  ThoughtBubbleEntity,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';

export type ThoughtBubbleRecord = ThoughtBubbleEntity;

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
 * ThoughtBubbleService is a thin NestJS facade over `@logyx/core`'s
 * `core.thought-bubble` plugin commands and queries.
 */
@Injectable()
export class ThoughtBubbleService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  async getById(
    id: string,
    actor: ActorContext | null = null,
  ): Promise<ThoughtBubbleRecord> {
    return runQuery<ThoughtBubbleRecord>(
      this.kernel,
      'thoughtBubble.getById',
      { id },
      actor,
    );
  }

  async createThoughtBubble(
    thoughtsBoardId: string,
    positionX: number,
    positionY: number,
    actor: ActorContext | null = null,
    label?: string | null,
    thoughtBubbleId?: string | null,
  ): Promise<ThoughtBubbleRecord> {
    return runCommand<ThoughtBubbleRecord>(
      this.kernel,
      'thoughtBubble.create',
      {
        thoughtsBoardId,
        positionX,
        positionY,
        label,
        thoughtBubbleId,
      },
      actor,
    );
  }

  async updateThoughtBubble(
    id: string,
    actor: ActorContext | null = null,
    label?: string | null,
    color?: string | null,
    thoughtBubbleId?: string | null,
  ): Promise<ThoughtBubbleRecord> {
    return runCommand<ThoughtBubbleRecord>(
      this.kernel,
      'thoughtBubble.update',
      {
        id,
        ...(label !== undefined ? { label } : {}),
        ...(color !== undefined ? { color } : {}),
        ...(thoughtBubbleId !== undefined ? { thoughtBubbleId } : {}),
      },
      actor,
    );
  }

  async updateThoughtBubblePosition(
    id: string,
    positionX: number,
    positionY: number,
    actor: ActorContext | null = null,
    thoughtBubbleId?: string | null,
  ): Promise<ThoughtBubbleRecord> {
    return runCommand<ThoughtBubbleRecord>(
      this.kernel,
      'thoughtBubble.updatePosition',
      {
        id,
        positionX,
        positionY,
        ...(thoughtBubbleId !== undefined ? { thoughtBubbleId } : {}),
      },
      actor,
    );
  }

  async updateThoughtBubbleSize(
    id: string,
    width: number,
    height: number,
    actor: ActorContext | null = null,
  ): Promise<ThoughtBubbleRecord> {
    return runCommand<ThoughtBubbleRecord>(
      this.kernel,
      'thoughtBubble.updateSize',
      { id, width, height },
      actor,
    );
  }

  async deleteThoughtBubble(
    id: string,
    deleteFokeras: boolean,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'thoughtBubble.delete',
      { id, deleteFokeras },
      actor,
    );
  }

  async deleteThoughtBubbles(
    ids: string[],
    deleteFokeras: boolean,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'thoughtBubble.deleteMany',
      { ids, deleteFokeras },
      actor,
    );
  }
}
