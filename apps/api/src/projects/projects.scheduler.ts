import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ProjectsService } from './projects.service.js';

@Injectable()
export class ProjectsScheduler {
  constructor(private readonly projectsService: ProjectsService) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handlePurge() {
    const count = await this.projectsService.purgeExpiredProjects();
    console.log(`Purged ${count} expired projects`);
  }
}
