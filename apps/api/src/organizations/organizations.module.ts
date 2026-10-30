import { Module } from '@nestjs/common';
import { Prisma8Module } from '../prisma8.module.js';
import { OrganizationsService } from './organizations.service.js';
import { OrganizationsResolver } from './organizations.resolver.js';
import { WorkspaceGuard } from './workspace.guard.js';
import { WorkspacePlanService } from './workspace-plan.service.js';

@Module({
  imports: [Prisma8Module],
  providers: [
    OrganizationsResolver,
    OrganizationsService,
    WorkspacePlanService,
    WorkspaceGuard,
  ],
  exports: [OrganizationsService, WorkspacePlanService, WorkspaceGuard],
})
export class OrganizationsModule {}

