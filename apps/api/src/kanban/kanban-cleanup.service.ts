import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma8Service } from '../prisma8.service.js';
import { or } from '@prisma/orm-postgres/orm-client';
import { KanbanService } from './kanban.service.js';

/**
 * KanbanCleanupService handles automated deletion of completed tickets.
 * Runs on module startup and every hour, complementing the on-load cleanup in KanbanService.
 */
@Injectable()
export class KanbanCleanupService implements OnModuleInit {
  private readonly logger = new Logger(KanbanCleanupService.name);

  constructor(
    private prisma8: Prisma8Service,
    private kanbanService: KanbanService,
  ) {}

  onModuleInit() {
    void this.handleCleanup().catch((err) => {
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
  async handleCleanup() {
    this.logger.log('Starting Kanban cleanup job...');

    const completedColumns = await this.prisma8.orm.public.KanbanColumn.where(
      (col) =>
        or(
          col.name.in([
            'Completed',
            'Done',
            'Complete',
            'Finished',
            'completed',
            'done',
            'complete',
            'finished',
          ]),
          col.id.like('col_cmp_%'),
        ),
    )
      .select('id')
      .all();
    const completedColumnIds = (completedColumns ?? []).map(
      (col: { id: string }) => col.id,
    );

    const completedTickets = await this.prisma8.orm.public.KanbanTicket.where(
      (t) =>
        completedColumnIds.length > 0
          ? or(t.status.like('col_cmp_%'), t.status.in(completedColumnIds))
          : t.status.like('col_cmp_%'),
    )
      .select('id', 'completedAt', 'dueDate', 'updatedAt')
      .all();

    const now = new Date();
    const idsToDelete: string[] = [];
    const ticketsToBackfill: { id: string; completedAt: Date }[] = [];

    for (const ticket of completedTickets ?? []) {
      const { id, completedAt, dueDate, updatedAt } = ticket;

      const actualCompletedAt = completedAt
        ? new Date(completedAt)
        : new Date(updatedAt);
      if (!completedAt) {
        ticketsToBackfill.push({ id, completedAt: actualCompletedAt });
      }

      const shouldDelete = this.kanbanService.isCompletedTicketExpired(
        { completedAt: actualCompletedAt, dueDate, updatedAt },
        now,
      );

      if (shouldDelete) {
        idsToDelete.push(id);
      }
    }

    // Perform backfill for completedAt values that were null (only for tickets NOT being deleted)
    const activeBackfills = ticketsToBackfill.filter(
      (tb) => !idsToDelete.includes(tb.id),
    );
    if (activeBackfills.length > 0) {
      await Promise.all(
        activeBackfills.map((tb) =>
          this.prisma8.orm.public.KanbanTicket.where((t) =>
            t.id.eq(tb.id),
          ).updateFirst({
            completedAt: tb.completedAt.toISOString() as any,
          }),
        ),
      );
      this.logger.log(
        `Backfilled completedAt for ${activeBackfills.length} tickets.`,
      );
    }

    if (idsToDelete.length > 0) {
      await this.prisma8.orm.public.KanbanTicket.where((t) =>
        t.id.in(idsToDelete),
      ).deleteAll();
    }

    this.logger.log(
      `Kanban cleanup job finished. Deleted ${idsToDelete.length} tickets.`,
    );
  }
}
