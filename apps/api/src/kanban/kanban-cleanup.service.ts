import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { KanbanService } from './kanban.service.js';

/**
 * KanbanCleanupService handles automated deletion of completed tickets.
 * Runs on module startup and every hour, complementing the on-load cleanup in KanbanService.
 */
@Injectable()
export class KanbanCleanupService implements OnModuleInit {
  private readonly logger = new Logger(KanbanCleanupService.name);

  constructor(private readonly kanbanService: KanbanService) {}

  onModuleInit(): void {
    void this.handleCleanup().catch((err: unknown) => {
      this.logger.error('Initial Kanban cleanup failed:', err);
    });
  }

  /**
   * Hourly cleanup task.
   * Logic:
   * 1. If completed late (completedAt > dueDate) -> Delete.
   * 2. If completed on time -> Delete 3 days after completion.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async handleCleanup(): Promise<void> {
    this.logger.log('Starting Kanban cleanup job...');
    const result = await this.kanbanService.cleanupExpiredCompleted();

    if (result.backfilledCount > 0) {
      this.logger.log(
        `Backfilled completedAt for ${result.backfilledCount} tickets.`,
      );
    }

    this.logger.log(
      `Kanban cleanup job finished. Deleted ${result.deletedCount} tickets.`,
    );
  }
}
