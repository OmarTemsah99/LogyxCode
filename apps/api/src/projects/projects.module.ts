import { Module } from '@nestjs/common';
import { ProjectsService } from './projects.service.js';
import { ProjectsResolver } from './projects.resolver.js';
import { ProjectsScheduler } from './projects.scheduler.js';

@Module({
  providers: [ProjectsResolver, ProjectsService, ProjectsScheduler],
  exports: [ProjectsService],
})
export class ProjectsModule {}
