import { Module } from '@nestjs/common';
import { ProjectsService } from './projects.service.js';
import { ProjectsResolver } from './projects.resolver.js';
import { ProjectsScheduler } from './projects.scheduler.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { DataloaderModule } from '../dataloader/dataloader.module.js';
import { Prisma8Module } from '../prisma8.module.js';

@Module({
  imports: [OrganizationsModule, DataloaderModule, Prisma8Module],
  providers: [ProjectsResolver, ProjectsService, ProjectsScheduler],
  exports: [ProjectsService],
})
export class ProjectsModule {}
