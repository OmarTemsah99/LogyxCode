import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma.module.js';
import { OrganizationsService } from './organizations.service.js';
import { OrganizationsResolver } from './organizations.resolver.js';
import { WorkspaceGuard } from './workspace.guard.js';

@Module({
  imports: [PrismaModule],
  providers: [OrganizationsResolver, OrganizationsService, WorkspaceGuard],
  exports: [OrganizationsService, WorkspaceGuard],
})
export class OrganizationsModule {}
