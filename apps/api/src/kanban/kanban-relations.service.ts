import { Inject, Injectable } from '@nestjs/common';
import type {
  ActorContext,
  LogyxKernel,
  TicketCommentWithAuthor,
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

/**
 * KanbanRelationsService is a thin NestJS facade over `@logyx/core`'s
 * `core.kanban` comment, link, attachment, and watcher commands.
 */
@Injectable()
export class KanbanRelationsService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  async addComment(
    ticketId: string,
    content: string,
    actor: ActorContext | null = null,
  ): Promise<TicketCommentWithAuthor> {
    return runCommand<TicketCommentWithAuthor>(
      this.kernel,
      'kanban.addComment',
      { ticketId, content },
      actor,
    );
  }

  async deleteComment(
    id: string,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'kanban.deleteComment',
      { id },
      actor,
    );
  }

  async linkDocument(
    ticketId: string,
    documentId: string,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'kanban.linkDocument',
      { ticketId, documentId },
      actor,
    );
  }

  async unlinkDocument(
    ticketId: string,
    documentId: string,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'kanban.unlinkDocument',
      { ticketId, documentId },
      actor,
    );
  }

  async linkFokera(
    ticketId: string,
    fokeraId: string,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'kanban.linkFokera',
      { ticketId, fokeraId },
      actor,
    );
  }

  async unlinkFokera(
    ticketId: string,
    fokeraId: string,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'kanban.unlinkFokera',
      { ticketId, fokeraId },
      actor,
    );
  }

  async addAttachment(
    ticketId: string,
    uploadId: string,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'kanban.addAttachment',
      { ticketId, uploadId },
      actor,
    );
  }

  async removeAttachment(
    ticketId: string,
    uploadId: string,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'kanban.removeAttachment',
      { ticketId, uploadId },
      actor,
    );
  }

  async toggleWatcher(
    ticketId: string,
    userId: string,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'kanban.toggleWatcher',
      { ticketId, userId },
      actor,
    );
  }
}
