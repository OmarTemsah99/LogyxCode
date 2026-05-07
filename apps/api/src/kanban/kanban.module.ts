import { Module } from '@nestjs/common';
import { KanbanService } from './kanban.service.js';
import { KanbanResolver } from './kanban.resolver.js';
import { KanbanEventsResolver } from './kanban-events.resolver.js';
import { KanbanCleanupService } from './kanban-cleanup.service.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { DataloaderService } from '../dataloader/dataloader.service.js';

@Module({
  imports: [UploadsModule, NotificationsModule],
  providers: [
    KanbanService,
    KanbanResolver,
    KanbanEventsResolver,
    KanbanCleanupService,
    DataloaderService,
  ],
  exports: [KanbanService],
})
export class KanbanModule {}
