import type { ActorContext } from '../../auth/actor-context.js';
import {
  hasMinimumRole,
  type WorkspaceRole,
} from '../../auth/workspace-policy.js';
import {
  BoardType,
  type KanbanColumnEntity,
  type KanbanTicketEntity,
  type MemberWithUser,
  type TicketCommentEntity,
  type TicketUpdatedEventPayload,
} from '../../domain/entities.js';
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../errors/domain-errors.js';
import type { PluginSetupContext } from '../../kernel/types.js';
import type { CoreRepositories } from '../../ports/persistence.port.js';

const COMPLETED_COLUMN_NAMES = new Set([
  'completed',
  'done',
  'complete',
  'finished',
]);

const DEFAULT_COLUMNS: ReadonlyArray<{
  prefix: string;
  name: string;
  position: number;
}> = [
  { prefix: 'col_todo_', name: 'Todo', position: 0 },
  { prefix: 'col_inp_', name: 'In Progress', position: 1 },
  { prefix: 'col_rev_', name: 'In Review', position: 2 },
  { prefix: 'col_cmp_', name: 'Completed', position: 3 },
];

export interface TicketExpiryCandidate {
  id: string;
  status?: string | null;
  completedAt?: Date | string | null;
  dueDate?: Date | string | null;
  updatedAt?: Date | string | null;
}

export interface PurgeExpiredResult<T extends TicketExpiryCandidate> {
  remaining: T[];
  backfilledCount: number;
  deletedCount: number;
}

export function isCompletedColumn(
  name?: string | null,
  id?: string | null,
): boolean {
  if (id && (id.startsWith('col_cmp_') || id === 'COMPLETED')) {
    return true;
  }
  if (!name) {
    return false;
  }
  return COMPLETED_COLUMN_NAMES.has(name.trim().toLowerCase());
}

export function isCompletedTicketExpired(
  ticket: {
    completedAt?: Date | string | null;
    dueDate?: Date | string | null;
    updatedAt?: Date | string | null;
  },
  now: Date = new Date(),
): boolean {
  const rawCompletedAt = ticket.completedAt ?? ticket.updatedAt;
  if (!rawCompletedAt) {
    return false;
  }
  const actualCompletedAt = new Date(rawCompletedAt);
  if (Number.isNaN(actualCompletedAt.getTime())) {
    return false;
  }

  if (ticket.dueDate) {
    const endOfDueDate = new Date(ticket.dueDate);
    endOfDueDate.setUTCHours(23, 59, 59, 999);
    if (actualCompletedAt > endOfDueDate) {
      return true;
    }
  }

  const deletionDate = new Date(actualCompletedAt);
  deletionDate.setDate(deletionDate.getDate() + 3);
  return now >= deletionDate;
}

export async function assertCanAccessProject(
  repos: CoreRepositories,
  projectId: string,
  actor: ActorContext,
  minRole: WorkspaceRole = 'viewer',
): Promise<MemberWithUser> {
  if (actor.readOnly && minRole !== 'viewer') {
    throw new ForbiddenError('Read-only actor cannot perform write operations');
  }

  const project = await repos.projects.findById(projectId);
  if (!project) {
    throw new NotFoundError('Project not found');
  }

  const member = await repos.memberships.findMember(
    project.organizationId,
    actor.userId,
  );
  if (!member) {
    throw new UnauthorizedError('Unauthorized');
  }

  if (member.role && !hasMinimumRole(member.role, minRole)) {
    throw new ForbiddenError(
      `Forbidden: Requires at least '${minRole}' role in this workspace`,
    );
  }

  return member;
}

export async function assertCanAccessTicket(
  repos: CoreRepositories,
  ticketId: string,
  actor: ActorContext,
  minRole: WorkspaceRole = 'viewer',
): Promise<{ ticket: KanbanTicketEntity; member: MemberWithUser }> {
  const ticket = await repos.kanbanTickets.findById(ticketId);
  if (!ticket) {
    throw new NotFoundError('Ticket not found');
  }
  const member = await assertCanAccessProject(
    repos,
    ticket.projectId,
    actor,
    minRole,
  );
  return { ticket, member };
}

export async function assertCanAccessComment(
  repos: CoreRepositories,
  commentId: string,
  actor: ActorContext,
  minRole: WorkspaceRole = 'viewer',
): Promise<{ comment: TicketCommentEntity; member: MemberWithUser }> {
  const comment = await repos.ticketCollaboration.findCommentById(commentId);
  if (!comment) {
    throw new NotFoundError('Comment not found');
  }
  const { member } = await assertCanAccessTicket(
    repos,
    comment.ticketId,
    actor,
    minRole,
  );
  return { comment, member };
}

export async function assertCanAccessColumn(
  repos: CoreRepositories,
  columnId: string,
  actor: ActorContext,
  minRole: WorkspaceRole = 'viewer',
): Promise<{ column: KanbanColumnEntity; member: MemberWithUser }> {
  const column = await repos.kanbanColumns.findById(columnId);
  if (!column) {
    throw new NotFoundError('Column not found');
  }
  const member = await assertCanAccessProject(
    repos,
    column.projectId,
    actor,
    minRole,
  );
  return { column, member };
}

export async function assertCanAccessDocument(
  repos: CoreRepositories,
  documentId: string,
  actor: ActorContext,
): Promise<void> {
  const document = await repos.documents.findById(documentId, {
    includeDeleted: true,
  });
  if (!document) {
    throw new NotFoundError('Document not found');
  }
  await assertCanAccessProject(repos, document.projectId, actor);
}

export async function assertCanAccessFokera(
  repos: CoreRepositories,
  fokeraId: string,
  actor: ActorContext,
): Promise<void> {
  const fokera = await repos.fokeras.findById(fokeraId);
  if (!fokera) {
    throw new NotFoundError('Fokera not found');
  }

  const board = await repos.thoughtsBoards.findById(fokera.thoughtsBoardId);
  if (!board) {
    throw new NotFoundError('Thoughts board not found');
  }

  if (board.type === BoardType.PERSONAL) {
    if (board.userId !== actor.userId) {
      throw new UnauthorizedError('Unauthorized');
    }
    return;
  }

  if (!board.projectId) {
    throw new UnauthorizedError('Unauthorized');
  }
  await assertCanAccessProject(repos, board.projectId, actor);
}

export async function assertCanAccessUpload(
  repos: CoreRepositories,
  uploadId: string,
  actor: ActorContext,
): Promise<void> {
  const upload = await repos.uploads.findById(uploadId, {
    includeDeleted: true,
  });
  if (!upload) {
    throw new NotFoundError('Upload not found');
  }

  if (upload.uploadedBy === actor.userId) {
    return;
  }
  if (upload.projectId) {
    await assertCanAccessProject(repos, upload.projectId, actor);
    return;
  }
  if (upload.documentId) {
    await assertCanAccessDocument(repos, upload.documentId, actor);
    return;
  }

  throw new UnauthorizedError('Unauthorized');
}

export async function ensureDefaultColumns(
  ctx: PluginSetupContext,
  projectId: string,
): Promise<KanbanColumnEntity[]> {
  const existing = await ctx.adapters.repos.kanbanColumns.listByProject(projectId);
  if (existing.length > 0) {
    return existing;
  }

  await ctx.adapters.unitOfWork.run(async (txRepos) => {
    for (const col of DEFAULT_COLUMNS) {
      await txRepos.kanbanColumns.create({
        id: `${col.prefix}${projectId}`,
        name: col.name,
        projectId,
        position: col.position,
      });
    }
  });

  return ctx.adapters.repos.kanbanColumns.listByProject(projectId);
}

export async function filterAndPurgeExpiredCompletedTickets<
  T extends TicketExpiryCandidate,
>(
  ctx: PluginSetupContext,
  tickets: T[],
  treatAllAsCompleted = false,
): Promise<PurgeExpiredResult<T>> {
  if (tickets.length === 0) {
    return { remaining: tickets, backfilledCount: 0, deletedCount: 0 };
  }

  const now = ctx.adapters.clock.now();
  const expiredIds: string[] = [];
  const expiredSet = new Set<string>();
  const backfillItems: Array<{ id: string; completedAt: Date }> = [];

  for (const row of tickets) {
    const isCompleted =
      treatAllAsCompleted ||
      Boolean(row.completedAt) ||
      isCompletedColumn(undefined, row.status);
    if (!isCompleted) {
      continue;
    }

    if (!row.completedAt && row.updatedAt) {
      backfillItems.push({
        id: row.id,
        completedAt: new Date(row.updatedAt),
      });
    }

    if (isCompletedTicketExpired(row, now)) {
      expiredIds.push(row.id);
      expiredSet.add(row.id);
    }
  }

  const activeBackfills = backfillItems.filter((item) => !expiredSet.has(item.id));
  if (activeBackfills.length > 0) {
    await Promise.all(
      activeBackfills.map((item) =>
        ctx.adapters.repos.kanbanTickets.update(item.id, {
          completedAt: item.completedAt,
        }),
      ),
    );
  }

  if (expiredIds.length > 0) {
    await ctx.adapters.repos.kanbanTickets.deleteMany(expiredIds);
    return {
      remaining: tickets.filter((item) => !expiredSet.has(item.id)),
      backfilledCount: activeBackfills.length,
      deletedCount: expiredIds.length,
    };
  }

  return {
    remaining: tickets,
    backfilledCount: activeBackfills.length,
    deletedCount: 0,
  };
}

async function resolveNotificationCopy(
  repos: CoreRepositories,
  ticket: KanbanTicketEntity,
  changeType: string,
  metadata?: Record<string, unknown>,
): Promise<{ action: string; message: string }> {
  switch (changeType) {
    case 'COMMENT_ADDED':
      return {
        action: 'commented on',
        message: `"${ticket.title}": added a comment`,
      };
    case 'STATUS_CHANGED': {
      const requestedStatus = metadata?.status;
      const columnId =
        typeof requestedStatus === 'string' && requestedStatus.length > 0
          ? requestedStatus
          : ticket.status;
      const column = await repos.kanbanColumns.findById(columnId);
      const columnName = column?.name || 'new column';
      return {
        action: `moved to ${columnName}`,
        message: `"${ticket.title}" moved to ${columnName}`,
      };
    }
    case 'ATTACHMENT_ADDED':
      return {
        action: 'attached',
        message: `"${ticket.title}": new attachment added`,
      };
    case 'DOCUMENT_LINKED':
      return {
        action: 'linked a document',
        message: `"${ticket.title}": document linked`,
      };
    case 'FOKERA_LINKED':
      return {
        action: 'linked a fokera',
        message: `"${ticket.title}": fokera linked`,
      };
    default:
      return {
        action: 'updated',
        message: `Ticket updated: ${ticket.title}`,
      };
  }
}

async function dispatchTicketNotifications(
  ctx: PluginSetupContext,
  ticket: KanbanTicketEntity,
  actorId: string,
  changeType: string,
  recipientIds: string[],
  metadata?: Record<string, unknown>,
): Promise<void> {
  if (recipientIds.length === 0 || changeType === 'POSITION_CHANGED') {
    return;
  }

  const { action, message } = await resolveNotificationCopy(
    ctx.adapters.repos,
    ticket,
    changeType,
    metadata,
  );

  await ctx.adapters.notifications.dispatchToMembers(
    {
      actorId,
      type: changeType,
      projectId: ticket.projectId,
      ticketId: ticket.id,
      ticketTitle: ticket.title,
      priority: ticket.priority,
      action,
      message,
      metadata: {
        ...metadata,
        priority: ticket.priority,
      },
    },
    recipientIds,
  );
}

export async function publishTicketUpdate(
  ctx: PluginSetupContext,
  ticketId: string,
  actorId: string,
  changeType: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  const { repos, events, logger } = ctx.adapters;
  const [ticket, assignees, watcherIds, user] = await Promise.all([
    repos.kanbanTickets.findById(ticketId),
    repos.ticketCollaboration.findAssigneesByTicketIds([ticketId]),
    repos.ticketCollaboration.findWatcherUserIds(ticketId),
    repos.users.findById(actorId),
  ]);

  if (!ticket || !user) {
    return;
  }

  const payload: { ticketUpdated: TicketUpdatedEventPayload } = {
    ticketUpdated: {
      ticketId,
      updatedBy: actorId,
      updatedByName: user.name || user.email,
      ticketTitle: ticket.title,
      changeType,
    },
  };
  await events.publish('ticketUpdated', payload);

  const recipientSet = new Set<string>();
  for (const assignee of assignees) {
    recipientSet.add(assignee.userId);
  }
  for (const watcherId of watcherIds) {
    recipientSet.add(watcherId);
  }
  recipientSet.delete(actorId);

  void dispatchTicketNotifications(
    ctx,
    ticket,
    actorId,
    changeType,
    Array.from(recipientSet),
    metadata,
  ).catch((err) => {
    logger.error('[Kanban] Failed to create async notifications:', {
      error: err instanceof Error ? err.message : String(err),
    });
  });
}
