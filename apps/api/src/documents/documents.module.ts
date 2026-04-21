import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service.js';
import { DocumentsResolver } from './documents.resolver.js';
import { PrismaModule } from '../prisma.module.js';
import { DocumentEventsResolver } from './document-events.resolver.js';
import { DocumentsScheduler } from './documents.scheduler.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { PresenceService } from './presence.service.js';
import { PresenceResolver } from './presence.resolver.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [
    PrismaModule,
    UploadsModule,
    OrganizationsModule,
    NotificationsModule,
  ],
  providers: [
    DocumentsResolver,
    DocumentsService,
    DocumentsScheduler,
    DocumentEventsResolver,
    PresenceService,
    PresenceResolver,
  ],
  exports: [DocumentsService, PresenceService],
})
export class DocumentsModule {}
