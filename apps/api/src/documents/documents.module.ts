import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service.js';
import { DocumentsResolver } from './documents.resolver.js';
import { PrismaModule } from '../prisma.module.js';
import { DocumentEventsResolver } from './document-events.resolver.js';
import { DocumentsScheduler } from './documents.scheduler.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';

@Module({
  imports: [PrismaModule, UploadsModule, OrganizationsModule],
  providers: [
    DocumentsResolver,
    DocumentsService,
    DocumentsScheduler,
    DocumentEventsResolver,
  ],
  exports: [DocumentsService],
})
export class DocumentsModule {}
