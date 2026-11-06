import { Module } from '@nestjs/common';
import { Prisma8Module } from '../prisma8.module.js';
import { OrganizationsService } from './organizations.service.js';
import { OrganizationsResolver } from './organizations.resolver.js';
import { WorkspaceGuard } from './workspace.guard.js';
import { WorkspaceAdminGuard } from './workspace-admin.guard.js';
import { WorkspaceOwnerGuard } from './workspace-owner.guard.js';
import { WorkspacePermissionsService } from './workspace-permissions.service.js';
import { WorkspacePlanService } from './workspace-plan.service.js';

@Module({
  imports: [Prisma8Module],
  providers: [
    OrganizationsResolver,
    OrganizationsService,
    WorkspacePlanService,
    WorkspacePermissionsService,
    WorkspaceGuard,
    WorkspaceAdminGuard,
    WorkspaceOwnerGuard,
  ],
  exports: [
    OrganizationsService,
    WorkspacePlanService,
    WorkspacePermissionsService,
    WorkspaceGuard,
    WorkspaceAdminGuard,
    WorkspaceOwnerGuard,
  ],
})
export class OrganizationsModule {}

