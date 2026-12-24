import { Module } from '@nestjs/common';
import { KanbanCleanupService } from './kanban-cleanup.service.js';
import { KanbanColumnsService } from './kanban-columns.service.js';
import { KanbanEventsResolver } from './kanban-events.resolver.js';
import { KanbanRelationsService } from './kanban-relations.service.js';
import { KanbanResolver } from './kanban.resolver.js';
import { KanbanService } from './kanban.service.js';

@Module({
  providers: [
    KanbanService,
    KanbanColumnsService,
    KanbanRelationsService,
    KanbanResolver,
    KanbanEventsResolver,
    KanbanCleanupService,
  ],
  exports: [KanbanService, KanbanColumnsService, KanbanRelationsService],
})
export class KanbanModule {}
