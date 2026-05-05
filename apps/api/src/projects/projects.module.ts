import { Module } from '@nestjs/common';
import { ProjectsService } from './projects.service.js';
import { ProjectsResolver } from './projects.resolver.js';
import { ProjectsScheduler } from './projects.scheduler.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { DataloaderModule } from '../dataloader/dataloader.module.js';

@Module({
  imports: [OrganizationsModule, DataloaderModule],
  providers: [ProjectsResolver, ProjectsService, ProjectsScheduler],
  exports: [ProjectsService],
})
export class ProjectsModule {}
