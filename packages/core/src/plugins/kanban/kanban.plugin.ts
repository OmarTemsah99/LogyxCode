import type { LogyxPlugin } from '../../kernel/types.js';
import { registerKanbanColumnCommands } from './kanban-columns.commands.js';
import { registerKanbanRelationCommands } from './kanban-relations.commands.js';
import { registerKanbanTicketCommands } from './kanban-tickets.commands.js';
import { registerKanbanQueries } from './kanban.queries.js';

export function createKanbanPlugin(): LogyxPlugin {
  return {
    id: 'core.kanban',
    name: 'Logyx Kanban',
    version: '0.1.0',
    permissions: [
      'persistence:kanban',
      'persistence:projects',
      'persistence:organizations',
      'persistence:users',
      'persistence:documents',
      'persistence:fokeras',
      'persistence:thoughts-boards',
      'persistence:uploads',
      'persistence:uow',
      'events',
      'notifications',
      'commands:invoke',
    ],
    setup(ctx): void {
      registerKanbanQueries(ctx);
      registerKanbanTicketCommands(ctx);
      registerKanbanColumnCommands(ctx);
      registerKanbanRelationCommands(ctx);
    },
  };
}
