import type { z } from 'zod';
import type {
  KanbanColumnEntity,
  KanbanTicketDetails,
  KanbanTicketListItem,
} from '../../domain/entities.js';
import { UnauthorizedError } from '../../errors/domain-errors.js';
import type { PluginSetupContext } from '../../kernel/types.js';
import {
  assertCanAccessProject,
  assertCanAccessTicket,
  ensureDefaultColumns,
  filterAndPurgeExpiredCompletedTickets,
} from './kanban.helpers.js';
import {
  assertTicketSubscriptionAccessInputSchema,
  getTicketInputSchema,
  listColumnsInputSchema,
  listTicketsInputSchema,
} from './kanban.schemas.js';

export function registerKanbanQueries(ctx: PluginSetupContext): void {
  const { repos } = ctx.adapters;

  ctx.registerQuery<z.infer<typeof listTicketsInputSchema>, KanbanTicketListItem[]>({
    name: 'kanban.listTickets',
    inputSchema: listTicketsInputSchema,
    handler: async (input, actor) => {
      await assertCanAccessProject(repos, input.projectId, actor!);
      const rows = await repos.kanbanTickets.listByProject(input.projectId, {
        includeDescription: input.includeDescription,
        includeAuthor: input.includeAuthor,
        includeAssignees: input.includeAssignees,
        includeCounts: input.includeCounts,
      });
      const { remaining } = await filterAndPurgeExpiredCompletedTickets(ctx, rows);
      return remaining;
    },
  });

  ctx.registerQuery<
    z.infer<typeof getTicketInputSchema>,
    KanbanTicketDetails | null
  >({
    name: 'kanban.getTicket',
    inputSchema: getTicketInputSchema,
    handler: async (input, actor) => {
      await assertCanAccessTicket(repos, input.id, actor!);
      return repos.kanbanTickets.findByIdHydrated(input.id);
    },
  });

  ctx.registerQuery<
    z.infer<typeof listColumnsInputSchema>,
    KanbanColumnEntity[]
  >({
    name: 'kanban.listColumns',
    inputSchema: listColumnsInputSchema,
    handler: async (input, actor) => {
      await assertCanAccessProject(repos, input.projectId, actor!);
      return ensureDefaultColumns(ctx, input.projectId);
    },
  });

  ctx.registerQuery<
    z.infer<typeof assertTicketSubscriptionAccessInputSchema>,
    boolean
  >({
    name: 'kanban.assertTicketSubscriptionAccess',
    inputSchema: assertTicketSubscriptionAccessInputSchema,
    handler: async (input, actor) => {
      const ticket = await repos.kanbanTickets.findById(input.ticketId);
      if (!ticket) {
        throw new UnauthorizedError('Unauthorized');
      }
      const project = await repos.projects.findById(ticket.projectId);
      if (!project) {
        throw new UnauthorizedError('Unauthorized');
      }
      const member = await repos.memberships.findMember(
        project.organizationId,
        actor!.userId,
      );
      if (!member) {
        throw new UnauthorizedError('Unauthorized');
      }
      return true;
    },
  });
}
