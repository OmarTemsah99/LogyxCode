import { Module } from '@nestjs/common';
import { KanbanService } from './kanban.service.js';
import { KanbanResolver } from './kanban.resolver.js';
import { KanbanEventsResolver } from './kanban-events.resolver.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [UploadsModule, NotificationsModule],
  providers: [KanbanResolver, KanbanService, KanbanEventsResolver],
  exports: [KanbanService],
})
export class KanbanModule {}
