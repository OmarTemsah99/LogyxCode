import { Inject, Injectable } from '@nestjs/common';
import {
  isCompletedTicketExpired as coreIsCompletedTicketExpired,
  type ActorContext,
  type KanbanCleanupResult,
  type KanbanColumnEntity,
  type KanbanTicketDetails,
  type KanbanTicketEntity,
  type KanbanTicketListItem,
  type ListProjectTicketsOptions,
  type LogyxKernel,
  type TicketCommentEntity,
  type TicketPriority,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';

export type KanbanTicketRecord = KanbanTicketEntity;
export type KanbanColumnRecord = KanbanColumnEntity;
export type TicketCommentRecord = TicketCommentEntity;

export interface LegacyTicketSelectOptions {
  description?: boolean;
  author?: boolean;
  assignees?: boolean;
  _count?: unknown;
  [key: string]: unknown;
}

export type FindTicketsOptions =
  | ListProjectTicketsOptions
  | LegacyTicketSelectOptions;

export interface CreateTicketServiceInput {
  title: string;
  projectId: string;
  description?: unknown | null;
  priority?: TicketPriority;
  assigneeIds?: string[];
  dueDate?: Date | null;
  status?: string;
}

export interface UpdateTicketServiceInput {
  title?: string;
  description?: unknown | null;
  status?: string;
  priority?: TicketPriority;
  assigneeIds?: string[] | null;
  dueDate?: Date | null;
}

function createSystemActor(): ActorContext {
  return {
    userId: 'system',
    name: 'System',
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

function isListProjectTicketsOptions(
  value: FindTicketsOptions,
): value is ListProjectTicketsOptions {
  return (
    'includeDescription' in value ||
    'includeAuthor' in value ||
    'includeAssignees' in value ||
    'includeCounts' in value
  );
}

function normalizeListTicketsOptions(
  optionsOrSelect?: FindTicketsOptions,
): ListProjectTicketsOptions {
  if (!optionsOrSelect) {
    return {
      includeDescription: true,
      includeAuthor: true,
      includeAssignees: true,
      includeCounts: false,
    };
  }

  if (isListProjectTicketsOptions(optionsOrSelect)) {
    return {
      ...(optionsOrSelect.includeDescription !== undefined
        ? { includeDescription: optionsOrSelect.includeDescription }
        : {}),
      ...(optionsOrSelect.includeAuthor !== undefined
        ? { includeAuthor: optionsOrSelect.includeAuthor }
        : {}),
      ...(optionsOrSelect.includeAssignees !== undefined
        ? { includeAssignees: optionsOrSelect.includeAssignees }
        : {}),
      ...(optionsOrSelect.includeCounts !== undefined
        ? { includeCounts: optionsOrSelect.includeCounts }
        : {}),
    };
  }

  const includeDescription = Boolean(optionsOrSelect.description);
  return {
    includeDescription,
    includeAuthor: optionsOrSelect.author ?? true,
    includeAssignees: Boolean(optionsOrSelect.assignees),
    includeCounts:
      optionsOrSelect._count !== undefined
        ? Boolean(optionsOrSelect._count)
        : !includeDescription,
  };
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
 * KanbanService is a thin NestJS facade over `@logyx/core`'s `core.kanban`
 * ticket queries and commands.
 */
@Injectable()
export class KanbanService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  isCompletedTicketExpired(
    ticket: {
      completedAt?: Date | string | null;
      dueDate?: Date | string | null;
      updatedAt?: Date | string | null;
    },
    now: Date = new Date(),
  ): boolean {
    return coreIsCompletedTicketExpired(ticket, now);
  }

  async findTicketsByProject(
    projectId: string,
    optionsOrSelect?: FindTicketsOptions,
    actor: ActorContext | null = null,
  ): Promise<KanbanTicketListItem[]> {
    const options = normalizeListTicketsOptions(optionsOrSelect);
    return runQuery<KanbanTicketListItem[]>(
      this.kernel,
      'kanban.listTickets',
      { projectId, ...options },
      actor,
    );
  }

  async findTicketById(
    id: string,
    actor: ActorContext | null = null,
  ): Promise<KanbanTicketDetails | null> {
    return runQuery<KanbanTicketDetails | null>(
      this.kernel,
      'kanban.getTicket',
      { id },
      actor,
    );
  }

  async createTicket(
    data: CreateTicketServiceInput,
    actor: ActorContext | null = null,
  ): Promise<KanbanTicketRecord> {
    return runCommand<KanbanTicketRecord>(
      this.kernel,
      'kanban.createTicket',
      {
        title: data.title,
        projectId: data.projectId,
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
        ...(data.priority !== undefined ? { priority: data.priority } : {}),
        ...(data.assigneeIds !== undefined
          ? { assigneeIds: data.assigneeIds }
          : {}),
        ...(data.dueDate !== undefined ? { dueDate: data.dueDate } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
      },
      actor,
    );
  }

  async updateTicket(
    id: string,
    data: UpdateTicketServiceInput,
    actor: ActorContext | null = null,
  ): Promise<KanbanTicketRecord> {
    return runCommand<KanbanTicketRecord>(
      this.kernel,
      'kanban.updateTicket',
      {
        id,
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.priority !== undefined ? { priority: data.priority } : {}),
        ...(data.assigneeIds !== undefined
          ? { assigneeIds: data.assigneeIds }
          : {}),
        ...(data.dueDate !== undefined ? { dueDate: data.dueDate } : {}),
      },
      actor,
    );
  }

  async moveTicket(
    id: string,
    status: string,
    position: number,
    actor: ActorContext | null = null,
  ): Promise<KanbanTicketRecord> {
    return runCommand<KanbanTicketRecord>(
      this.kernel,
      'kanban.moveTicket',
      { id, status, position },
      actor,
    );
  }

  async deleteTicket(
    id: string,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'kanban.deleteTicket',
      { id },
      actor,
    );
  }

  async clearCompletedTickets(
    projectId: string,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return runCommand<boolean>(
      this.kernel,
      'kanban.clearCompletedTickets',
      { projectId },
      actor,
    );
  }

  async cleanupExpiredCompleted(): Promise<KanbanCleanupResult> {
    return runCommand<KanbanCleanupResult>(
      this.kernel,
      'kanban.cleanupExpiredCompleted',
      {},
      createSystemActor(),
    );
  }
}
