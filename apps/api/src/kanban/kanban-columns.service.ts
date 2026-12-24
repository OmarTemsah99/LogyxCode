import { Inject, Injectable } from '@nestjs/common';
import type {
  ActorContext,
  KanbanColumnEntity,
  LogyxKernel,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';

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
 * KanbanColumnsService is a thin NestJS facade over `@logyx/core`'s
 * `core.kanban` column queries and commands.
 */
@Injectable()
export class KanbanColumnsService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  async findColumnsByProject(
    projectId: string,
    actor: ActorContext | null = null,
  ): Promise<KanbanColumnEntity[]> {
    return runQuery<KanbanColumnEntity[]>(
      this.kernel,
      'kanban.listColumns',
      { projectId },
      actor,
    );
  }

  async createColumn(
    projectId: string,
    name: string,
    actor: ActorContext | null = null,
  ): Promise<KanbanColumnEntity> {
    return runCommand<KanbanColumnEntity>(
      this.kernel,
      'kanban.createColumn',
      { projectId, name },
      actor,
    );
  }

  async updateColumn(
    id: string,
    name: string,
    color?: string | null,
    actor: ActorContext | null = null,
  ): Promise<KanbanColumnEntity> {
    return runCommand<KanbanColumnEntity>(
      this.kernel,
      'kanban.updateColumn',
      { id, name, ...(color !== undefined ? { color } : {}) },
      actor,
    );
  }

  async deleteColumn(
    id: string,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'kanban.deleteColumn',
      { id },
      actor,
    );
  }

  async moveColumn(
    id: string,
    position: number,
    actor: ActorContext | null = null,
  ): Promise<KanbanColumnEntity> {
    return runCommand<KanbanColumnEntity>(
      this.kernel,
      'kanban.moveColumn',
      { id, position },
      actor,
    );
  }
}
