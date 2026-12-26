import type { z } from 'zod';
import { canAuthorOrAdminAct } from '../../auth/workspace-policy.js';
import {
  TicketPriority,
  UploadContext,
  type KanbanCleanupResult,
  type KanbanTicketEntity,
} from '../../domain/entities.js';
import { UnauthorizedError } from '../../errors/domain-errors.js';
import type { PluginSetupContext } from '../../kernel/types.js';
import {
  assertCanAccessProject,
  assertCanAccessTicket,
  ensureDefaultColumns,
  filterAndPurgeExpiredCompletedTickets,
  isCompletedColumn,
  publishTicketUpdate,
} from './kanban.helpers.js';
import {
  createTicketInputSchema,
  emptyKanbanInputSchema,
  idOnlySchema,
  moveTicketInputSchema,
  projectIdOnlySchema,
  updateTicketInputSchema,
} from './kanban.schemas.js';

async function resolveUpdatedCompletedAt(
  ctx: PluginSetupContext,
  ticketId: string,
  nextStatus: string | undefined,
): Promise<Date | null | undefined> {
  if (nextStatus === undefined) {
    return undefined;
  }
  const [existingTicket, targetColumn] = await Promise.all([
    ctx.adapters.repos.kanbanTickets.findById(ticketId),
    ctx.adapters.repos.kanbanColumns.findById(nextStatus),
  ]);
  if (!isCompletedColumn(targetColumn?.name, nextStatus)) {
    return null;
  }
  return existingTicket?.completedAt
    ? new Date(existingTicket.completedAt)
    : ctx.adapters.clock.now();
}

export function registerKanbanTicketCommands(ctx: PluginSetupContext): void {
  const { repos, clock, logger } = ctx.adapters;

  ctx.registerCommand<
    z.infer<typeof createTicketInputSchema>,
    KanbanTicketEntity
  >({
    name: 'kanban.createTicket',
    inputSchema: createTicketInputSchema,
    syncEntity: 'kanbanTicket',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      await assertCanAccessProject(repos, input.projectId, actor, 'member');

      let columnId = input.status;
      if (!columnId) {
        const columns = await ensureDefaultColumns(ctx, input.projectId);
        columnId = columns[0]!.id;
      }

      const [targetColumn, maxPos] = await Promise.all([
        repos.kanbanColumns.findById(columnId),
        repos.kanbanTickets.getMaxPosition(input.projectId, columnId),
      ]);
      const isCompleted = isCompletedColumn(targetColumn?.name, columnId);
      const ticket = await repos.kanbanTickets.create({
        title: input.title,
        description: input.description,
        priority: input.priority ?? TicketPriority.MEDIUM,
        position: (maxPos ?? -1) + 1,
        projectId: input.projectId,
        authorId: actor.userId,
        status: columnId,
        dueDate: input.dueDate,
        completedAt: isCompleted ? clock.now() : null,
      });

      if (input.assigneeIds && input.assigneeIds.length > 0) {
        await repos.ticketCollaboration.replaceAssignees(
          ticket.id,
          input.assigneeIds,
        );
      }

      await publishTicketUpdate(ctx, ticket.id, actor.userId, 'TICKET_CREATED');
      return ticket;
    },
  });

  ctx.registerCommand<
    z.infer<typeof updateTicketInputSchema>,
    KanbanTicketEntity
  >({
    name: 'kanban.updateTicket',
    inputSchema: updateTicketInputSchema,
    syncEntity: 'kanbanTicket',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      await assertCanAccessTicket(repos, input.id, actor, 'member');
      const completedAt = await resolveUpdatedCompletedAt(
        ctx,
        input.id,
        input.status,
      );

      const ticket = await repos.kanbanTickets.update(input.id, {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
        ...(completedAt !== undefined ? { completedAt } : {}),
      });

      if (input.assigneeIds !== undefined) {
        await repos.ticketCollaboration.replaceAssignees(
          input.id,
          input.assigneeIds ?? [],
        );
      }

      await publishTicketUpdate(ctx, input.id, actor.userId, 'TICKET_UPDATED');
      return ticket;
    },
  });

  ctx.registerCommand<
    z.infer<typeof moveTicketInputSchema>,
    KanbanTicketEntity
  >({
    name: 'kanban.moveTicket',
    inputSchema: moveTicketInputSchema,
    syncEntity: 'kanbanTicket',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      const { ticket: existingTicket } = await assertCanAccessTicket(
        repos,
        input.id,
        actor,
        'member',
      );
      const targetColumn = await repos.kanbanColumns.findById(input.status);
      const isCompleted = isCompletedColumn(targetColumn?.name, input.status);
      const preservedCompletedAt = existingTicket.completedAt
        ? new Date(existingTicket.completedAt)
        : clock.now();

      const ticket = await repos.kanbanTickets.update(input.id, {
        status: input.status,
        position: input.position,
        completedAt: isCompleted ? preservedCompletedAt : null,
      });

      const changeType =
        existingTicket.status !== input.status
          ? 'STATUS_CHANGED'
          : 'POSITION_CHANGED';

      // F-BE-4: Decouple update publishing and notification dispatch asynchronously.
      void publishTicketUpdate(ctx, input.id, actor.userId, changeType, {
        status: input.status,
      }).catch((err) => {
        logger.error('[Kanban] Failed to publish moveTicket update:', {
          error: err instanceof Error ? err.message : String(err),
        });
      });

      return ticket;
    },
  });

  ctx.registerCommand<z.infer<typeof idOnlySchema>, boolean>({
    name: 'kanban.deleteTicket',
    inputSchema: idOnlySchema,
    syncEntity: 'kanbanTicket',
    syncOperation: 'delete',
    extractSyncRecord: (input) => ({
      entityId: input.id,
      operation: 'delete',
      payload: { id: input.id },
    }),
    handler: async (input, actor) => {
      const { ticket, member } = await assertCanAccessTicket(
        repos,
        input.id,
        actor,
        'member',
      );
      if (
        member.role &&
        ticket.authorId &&
        !canAuthorOrAdminAct(member.role, actor.userId, ticket.authorId)
      ) {
        throw new UnauthorizedError(
          'Unauthorized: Only the ticket author or a workspace admin/owner can delete this ticket',
        );
      }
      const hydrated = await repos.kanbanTickets.findByIdHydrated(input.id);
      for (const att of hydrated?.attachments ?? []) {
        if (
          att.upload.context === UploadContext.TICKET_ATTACHMENT &&
          !att.upload.deletedAt
        ) {
          try {
            await ctx.executeCommand('uploads.delete', { id: att.uploadId }, actor);
          } catch (err) {
            logger.warn('[Kanban] Failed to move ticket attachment to Trash:', {
              ticketId: input.id,
              uploadId: att.uploadId,
              error: err instanceof Error ? err.message : String(err),
            });
          }
        }
      }
      await repos.kanbanTickets.delete(input.id);
      return true;
    },
  });

  ctx.registerCommand<z.infer<typeof projectIdOnlySchema>, boolean>({
    name: 'kanban.clearCompletedTickets',
    inputSchema: projectIdOnlySchema,
    syncEntity: 'kanbanTicket',
    syncOperation: 'delete',
    extractSyncRecord: (input) => ({
      entityId: input.projectId,
      operation: 'delete',
      payload: { projectId: input.projectId, clearCompleted: true },
    }),
    handler: async (input, actor) => {
      await assertCanAccessProject(repos, input.projectId, actor, 'member');
      const columns = await repos.kanbanColumns.listByProject(input.projectId);
      const completedColumnIds = columns
        .filter((col) => isCompletedColumn(col.name, col.id))
        .map((col) => col.id);
      await repos.kanbanTickets.deleteByProjectAndStatuses(
        input.projectId,
        completedColumnIds,
      );
      return true;
    },
  });

  ctx.registerCommand<
    z.infer<typeof emptyKanbanInputSchema>,
    KanbanCleanupResult
  >({
    name: 'kanban.cleanupExpiredCompleted',
    inputSchema: emptyKanbanInputSchema,
    handler: async () => {
      const allColumns = await repos.kanbanColumns.listAll();
      const completedColumnIds = allColumns
        .filter((col) => isCompletedColumn(col.name, col.id))
        .map((col) => col.id);
      const candidates =
        await repos.kanbanTickets.listCompletedCandidates(completedColumnIds);
      const { backfilledCount, deletedCount } =
        await filterAndPurgeExpiredCompletedTickets(ctx, candidates, true);
      return { backfilledCount, deletedCount };
    },
  });
}
