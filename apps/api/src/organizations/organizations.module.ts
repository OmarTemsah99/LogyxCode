import { Module } from '@nestjs/common';
import { Prisma8Module } from '../prisma8.module.js';
import { OrganizationsService } from './organizations.service.js';
import { OrganizationsResolver } from './organizations.resolver.js';
import { WorkspaceGuard } from './workspace.guard.js';

@Module({
  imports: [Prisma8Module],
  providers: [OrganizationsResolver, OrganizationsService, WorkspaceGuard],
  exports: [OrganizationsService, WorkspaceGuard],
})
export class OrganizationsModule {}

