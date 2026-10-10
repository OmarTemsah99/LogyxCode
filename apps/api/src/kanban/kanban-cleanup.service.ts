import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma8Service } from '../prisma8.service.js';
import { KanbanService } from './kanban.service.js';

/**
 * KanbanCleanupService handles automated deletion of completed tickets.
 */
@Injectable()
export class KanbanCleanupService {
  private readonly logger = new Logger(KanbanCleanupService.name);

  constructor(
    private prisma8: Prisma8Service,
    private kanbanService: KanbanService,
  ) {}

  /**
   * Daily cleanup task running at midnight.
   * Logic:
   * 1. If completed late (completedAt > dueDate) -> Delete.
   * 2. If completed on time -> Delete 3 days after completion.
   */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handleCleanup() {
    this.logger.log('Starting Kanban cleanup job...');

    const completedColumns = await (this.prisma8.orm.public.KanbanColumn as any).where({
      OR: [
        {
          name: {
            in: ['Completed', 'Done', 'Complete', 'Finished'],
            mode: 'insensitive',
          },
        },
        { id: { startsWith: 'col_cmp_' } },
      ],
    })
      .select({ id: true })
      .all();
    const completedColumnIds = completedColumns.map((col: any) => col.id);

    const completedTickets = await (this.prisma8.orm.public.KanbanTicket as any).where({
      status: { in: completedColumnIds },
    })
      // PERF: Add targeted select to avoid fetching entire entities (especially those with Json fields)
      // to reduce memory pressure and prevent potential OOM crashes.
      .select({
        id: true,
        completedAt: true,
        dueDate: true,
        updatedAt: true,
      })
      .all();

    const now = new Date();
    const idsToDelete: string[] = [];
    const ticketsToBackfill: { id: string; completedAt: Date }[] = [];

    for (const ticket of completedTickets) {
      const { id, completedAt, dueDate, updatedAt } = ticket;

      let actualCompletedAt = completedAt ? new Date(completedAt) : new Date(updatedAt);
      if (!completedAt) {
        ticketsToBackfill.push({ id, completedAt: actualCompletedAt });
      }

      let shouldDelete = false;

      let isLate = false;
      if (dueDate) {
        const endOfDueDate = new Date(dueDate);
        endOfDueDate.setUTCHours(23, 59, 59, 999);
        if (actualCompletedAt > endOfDueDate) {
          isLate = true;
        }
      }

      if (isLate) {
        // Rule: If completed past its dueDate, delete at next cron
        shouldDelete = true;
      } else {
        // Rule: Delete 3 days after completion if on time
        const deletionDate = new Date(actualCompletedAt);
        deletionDate.setDate(deletionDate.getDate() + 3);
        if (now >= deletionDate) {
          shouldDelete = true;
        }
      }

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
          (this.prisma8.orm.public.KanbanTicket as any).where({ id: tb.id }).update({
            completedAt: tb.completedAt,
          }),
        ),
      );
      this.logger.log(
        `Backfilled completedAt for ${activeBackfills.length} tickets.`,
      );
    }

    if (idsToDelete.length > 0) {
      await (this.prisma8.orm.public.KanbanTicket as any).where({
        id: { in: idsToDelete },
      }).deleteAll();
    }

    this.logger.log(
      `Kanban cleanup job finished. Deleted ${idsToDelete.length} tickets.`,
    );
  }
}
