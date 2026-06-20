import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ProjectsService } from './projects.service.js';

@Injectable()
export class ProjectsScheduler {
  private readonly logger = new Logger(ProjectsScheduler.name);

  constructor(private readonly projectsService: ProjectsService) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handlePurge() {
    const count = await this.projectsService.purgeExpiredProjects();
    this.logger.log(`Purged ${count} expired projects`);
  }
}
