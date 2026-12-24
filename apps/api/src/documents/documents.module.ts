import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service.js';
import { DocumentsResolver } from './documents.resolver.js';
import { DocumentEventsResolver } from './document-events.resolver.js';
import { DocumentsScheduler } from './documents.scheduler.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { ThoughtsBoardModule } from '../thoughts-board/thoughts-board.module.js';
import { PresenceService } from './presence.service.js';
import { PresenceResolver } from './presence.resolver.js';

@Module({
  imports: [OrganizationsModule, ThoughtsBoardModule],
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
