import { Injectable } from '@nestjs/common';
import { Prisma8Service } from '../prisma8.service.js';
import { and, or } from '@prisma/orm-postgres/orm-client';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/components/runtime';
import { TicketPriority } from './entities/kanban-ticket.entity.js';
import { pubSub } from '../pubsub.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { NotificationService } from '../notifications/notifications.service.js';

export type KanbanTicketRecord = Scalars<Models.public_KanbanTicket>;
export type KanbanColumnRecord = Scalars<Models.public_KanbanColumn>;
export type TicketCommentRecord = Scalars<Models.public_TicketComment>;

/**
 * KanbanService handles domain logic for Kanban tickets,
 * comments, attachments, linked entities, and watchers.
 */
@Injectable()
export class KanbanService {
  constructor(
    private prisma8: Prisma8Service,
    private uploadsService: UploadsService,
    private notificationService: NotificationService,
  ) {}

  private isCompletedColumn(name?: string, id?: string): boolean {
    if (id && (id.startsWith('col_cmp_') || id === 'COMPLETED')) return true;
    if (!name) return false;
    const lowerName = name.trim().toLowerCase();
    return ['completed', 'done', 'complete', 'finished'].includes(lowerName);
  }

  isCompletedTicketExpired(
    ticket: {
      completedAt?: Date | string | null;
      dueDate?: Date | string | null;
      updatedAt?: Date | string | null;
    },
    now: Date = new Date(),
  ): boolean {
    const rawCompletedAt = ticket.completedAt ?? ticket.updatedAt;
    if (!rawCompletedAt) return false;
    const actualCompletedAt = new Date(rawCompletedAt);
    if (Number.isNaN(actualCompletedAt.getTime())) return false;

    if (ticket.dueDate) {
      const endOfDueDate = new Date(ticket.dueDate);
      endOfDueDate.setUTCHours(23, 59, 59, 999);
      if (actualCompletedAt > endOfDueDate) {
        return true;
      }
    }

    const deletionDate = new Date(actualCompletedAt);
    deletionDate.setDate(deletionDate.getDate() + 3);
    return now >= deletionDate;
  }

  private async filterAndPurgeExpiredCompletedTickets(
    rows: any[],
  ): Promise<any[]> {
    if (!rows || rows.length === 0) return rows;
    const now = new Date();
    const expiredIds: string[] = [];
    const backfillItems: { id: string; completedAt: Date }[] = [];

    for (const row of rows) {
      const typedRow = row as {
        id: string;
        status?: string | null;
        completedAt?: Date | string | null;
        dueDate?: Date | string | null;
        updatedAt?: Date | string | null;
      };
      const isCompleted =
        Boolean(typedRow.completedAt) ||
        this.isCompletedColumn(undefined, typedRow.status ?? undefined);
      if (!isCompleted) continue;

      if (!typedRow.completedAt && typedRow.updatedAt) {
        backfillItems.push({
          id: typedRow.id,
          completedAt: new Date(typedRow.updatedAt),
        });
      }

      if (this.isCompletedTicketExpired(typedRow, now)) {
        expiredIds.push(typedRow.id);
      }
    }

    const activeBackfills = backfillItems.filter(
      (b) => !expiredIds.includes(b.id),
    );
    if (activeBackfills.length > 0) {
      await Promise.all(
        activeBackfills.map((b) =>
          this.prisma8.orm.public.KanbanTicket.where((t) =>
            t.id.eq(b.id),
          ).updateFirst({
            completedAt: b.completedAt.toISOString() as any,
          }),
        ),
      );
    }

    if (expiredIds.length > 0) {
      await this.prisma8.orm.public.KanbanTicket.where((t) =>
        t.id.in(expiredIds),
      ).deleteAll();
      const expiredSet = new Set(expiredIds);
      return rows.filter((r) => !expiredSet.has(r.id as string));
    }

    return rows;
  }

  private async publishUpdate(
    ticketId: string,
    authorId: string,
    changeType: string,
    metadata?: any,
  ) {
    const ticket = await (this.prisma8.orm.public.KanbanTicket as any).where({
      id: ticketId,
    })
      .include('ticketAssignees')
      .include('ticketWatchers')
      .first();

    // PERF: Use `select` to avoid fetching unneeded user fields (e.g. password, metadata)
    const user = await (this.prisma8.orm.public.User as any).where({
      id: authorId,
    })
      .select('name', 'email')
      .first();

    if (ticket && user) {
      // 1. Existing ticketUpdated subscription
      await pubSub.publish('ticketUpdated', {
        ticketUpdated: {
          ticketId,
          updatedBy: authorId,
          updatedByName: user.name || user.email,
          ticketTitle: ticket.title,
          changeType,
        },
      });

      // 2. Persistent-style Kanban notifications dispatched asynchronously
      queueMicrotask(async () => {
        try {
          const recipientIds = new Set<string>();
          ticket.ticketAssignees?.forEach((a: { userId: string }) =>
            recipientIds.add(a.userId),
          );
          ticket.ticketWatchers?.forEach((w: { userId: string }) =>
            recipientIds.add(w.userId),
          );
          recipientIds.delete(authorId);

          // Skip persistent notification for minor UI reorders or empty recipients
          if (recipientIds.size === 0 || changeType === 'POSITION_CHANGED') {
            return;
          }

          let message = `Ticket updated: ${ticket.title}`;
          let action = 'updated';

          if (changeType === 'COMMENT_ADDED') {
            action = 'commented on';
            message = `"${ticket.title}": added a comment`;
          } else if (changeType === 'STATUS_CHANGED') {
            const columnId = metadata?.status || ticket.status;
            const column = await this.prisma8.orm.public.KanbanColumn.where({
              id: columnId,
            })
              .select('name')
              .first();
            const columnName = column?.name || 'new column';
            action = `moved to ${columnName}`;
            message = `"${ticket.title}" moved to ${columnName}`;
          } else if (changeType === 'ATTACHMENT_ADDED') {
            action = 'attached';
            message = `"${ticket.title}": new attachment added`;
          } else if (changeType === 'DOCUMENT_LINKED') {
            action = 'linked a document';
            message = `"${ticket.title}": document linked`;
          } else if (changeType === 'FOKERA_LINKED') {
            action = 'linked a fokera';
            message = `"${ticket.title}": fokera linked`;
          }

          await this.notificationService.createNotifications(
            {
              actorId: authorId,
              type: changeType,
              projectId: ticket.projectId,
              ticketId,
              ticketTitle: ticket.title,
              priority: ticket.priority,
              action,
              message,
              metadata: {
                ...metadata,
                priority: ticket.priority,
              },
            },
            Array.from(recipientIds),
          );
        } catch (err) {
          console.error('[KanbanService] Failed to create async notifications:', err);
        }
      });
    }
  }

  // ── Tickets ─────────────────────────────────────────────────────────────

  async findTicketsByProject(projectId: string, selectFields?: any) {
    if (selectFields) {
      const keys: string[] = Array.isArray(selectFields)
        ? selectFields
        : typeof selectFields === 'object'
          ? Object.keys(selectFields as object).filter(
              (k) => (selectFields as Record<string, unknown>)[k],
            )
          : [selectFields];
      // Prisma 8 .select() accepts scalar columns only: relations use
      // include() and _count is computed with separate queries.
      const relations = ['author'];
      const fields = keys.filter((k) => k !== '_count' && !relations.includes(k));
      let query: any = (this.prisma8.orm.public.KanbanTicket as any)
        .where({ projectId })
        .select(...fields);
      if (keys.includes('author')) query = query.include('author');
      const rows: any[] = await query
        .orderBy((t: any) => t.position.asc())
        .all();
      const activeRows = await this.filterAndPurgeExpiredCompletedTickets(rows);
      return keys.includes('_count')
        ? this.withTicketCounts(activeRows)
        : activeRows;
    }

    const tickets: any[] = await (this.prisma8.orm.public.KanbanTicket as any).where({ projectId })
      .include('author')
      .include('ticketAssignees', (ta: any) => ta.include('user'))
      .orderBy((t: any) => t.position.asc())
      .all();

    const activeTickets =
      await this.filterAndPurgeExpiredCompletedTickets(tickets);

    return activeTickets.map((t) => ({
      ...t,
      assignees: t.ticketAssignees,
    }));
  }

  private async withTicketCounts(rows: any[]): Promise<any[]> {
    if (rows.length === 0) return rows;
    const ids: string[] = rows.map((r) => r.id as string);
    const [comments, attachments]: any[][] = await Promise.all([
      (this.prisma8.orm.public.TicketComment as any)
        .where((c: any) => c.ticketId.in(ids))
        .select('ticketId')
        .all(),
      (this.prisma8.orm.public.TicketAttachment as any)
        .where((a: any) => a.ticketId.in(ids))
        .select('ticketId')
        .all(),
    ]);
    const tally = (list: any[]): Map<string, number> => {
      const counts = new Map<string, number>();
      for (const item of list) {
        const id = item.ticketId as string;
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      return counts;
    };
    const commentCounts = tally(comments);
    const attachmentCounts = tally(attachments);
    return rows.map((r) => ({
      ...r,
      _count: {
        comments: commentCounts.get(r.id as string) ?? 0,
        attachments: attachmentCounts.get(r.id as string) ?? 0,
      },
    }));
  }

  async findTicketById(id: string) {
    const t: any = await (this.prisma8.orm.public.KanbanTicket as any).where({ id })
      .include('author')
      .include('ticketAssignees', (ta: any) => ta.include('user'))
      .include('ticketComments', (tc: any) =>
        tc.include('author').orderBy((c: any) => c.createdAt.asc()),
      )
      .include('ticketAttachments', (ta: any) => ta.include('upload'))
      .include('ticketDocumentLinks', (tdl: any) => tdl.include('document'))
      .include('ticketFokeraLinks', (tfl: any) => tfl.include('fokera'))
      .include('ticketWatchers', (tw: any) => tw.include('user'))
      .first();

    if (!t) return null;
    return {
      ...t,
      assignees: t.ticketAssignees,
      comments: t.ticketComments,
      attachments: t.ticketAttachments,
      documentLinks: t.ticketDocumentLinks,
      fokeraLinks: t.ticketFokeraLinks,
      watchers: t.ticketWatchers,
    };
  }

  async createTicket(data: {
    title: string;
    projectId: string;
    authorId: string;
    description?: string;
    priority?: TicketPriority;
    assigneeIds?: string[];
    dueDate?: Date;
    status?: string;
  }) {
    let columnId = data.status;
    if (!columnId) {
      const columns = await this.ensureDefaultColumns(data.projectId);
      columnId = columns[0].id;
    }

    const targetColumn = await (this.prisma8.orm.public.KanbanColumn as any).where({
      id: columnId,
    })
      .select('name')
      .first();
    const isCompleted = this.isCompletedColumn(targetColumn?.name as string | undefined, columnId);

    // Calculate next position in column
    const maxPosition = await this.prisma8.orm.public.KanbanTicket.where({
      projectId: data.projectId,
      status: columnId,
    }).aggregate((a) => ({ maxPosition: a.max('position') }));
    const maxPosVal =
      maxPosition?.maxPosition ??
      (maxPosition as { _max?: { position?: number | null } } | undefined)?._max
        ?.position;
    const position = (maxPosVal ?? -1) + 1;

    const ticket = await (this.prisma8.orm.public.KanbanTicket as any).create({
      title: data.title,
      description: data.description ?? undefined,
      priority: data.priority ?? 'MEDIUM',
      status: columnId,
      projectId: data.projectId,
      authorId: data.authorId,
      dueDate: data.dueDate ?? undefined,
      position,
      completedAt: isCompleted ? new Date() : null,
    });

    if (data.assigneeIds && data.assigneeIds.length > 0) {
      await (this.prisma8.orm.public.TicketAssignee as any).createAll(
        data.assigneeIds.map((userId) => ({
          ticketId: ticket.id as string,
          userId,
        })),
      );
    }

    // Real-time update and notifications for assignees/watchers
    await this.publishUpdate(
      ticket.id as string,
      data.authorId as string,
      'TICKET_CREATED',
    );
    return ticket;
  }

  async updateTicket(
    id: string,
    data: {
      title?: string;
      description?: string;
      status?: string;
      priority?: TicketPriority;
      assigneeIds?: string[] | null;
      dueDate?: Date | null;
    },
    userId: string,
  ) {
    const { assigneeIds, ...restData } = data;

    let completedAt: Date | null | undefined = undefined;
    if (restData.status !== undefined) {
      if (restData.status) {
        const [existingTicket, targetColumn] = await Promise.all([
          (this.prisma8.orm.public.KanbanTicket as any)
            .where({ id })
            .select('status', 'completedAt')
            .first(),
          (this.prisma8.orm.public.KanbanColumn as any)
            .where({ id: restData.status })
            .select('name')
            .first(),
        ]);
        if (
          this.isCompletedColumn(
            targetColumn?.name as string | undefined,
            restData.status,
          )
        ) {
          completedAt = existingTicket?.completedAt
            ? new Date(existingTicket.completedAt as string | Date)
            : new Date();
        } else {
          completedAt = null;
        }
      } else {
        completedAt = null;
      }
    }

    const ticket = await (this.prisma8.orm.public.KanbanTicket as any).where({ id }).updateFirst({
      ...restData,
      completedAt,
    });

    if (assigneeIds !== undefined) {
      await this.prisma8.orm.public.TicketAssignee.where({
        ticketId: id,
      }).deleteAll();
      if (assigneeIds && assigneeIds.length > 0) {
        await (this.prisma8.orm.public.TicketAssignee as any).createAll(
          assigneeIds.map((assigneeUserId) => ({
            ticketId: id,
            userId: assigneeUserId,
          })),
        );
      }
    }

    await this.publishUpdate(id as string, userId as string, 'TICKET_UPDATED');
    return ticket;
  }

  async moveTicket(
    id: string,
    status: string,
    position: number,
    userId: string,
  ) {
    const existingTicket = await (this.prisma8.orm.public.KanbanTicket as any).where({
      id,
    })
      .select('status', 'completedAt')
      .first();

    const targetColumn = await (this.prisma8.orm.public.KanbanColumn as any).where({
      id: status,
    })
      .select('name')
      .first();
    const isCompleted = this.isCompletedColumn(targetColumn?.name as string | undefined, status);

    const preservedCompletedAt = existingTicket?.completedAt
      ? new Date(existingTicket.completedAt as string | Date)
      : new Date();

    const ticket = await (this.prisma8.orm.public.KanbanTicket as any).where({ id }).updateFirst({
      status,
      position,
      completedAt: isCompleted ? preservedCompletedAt : null,
    });

    const changeType =
      existingTicket?.status !== status ? 'STATUS_CHANGED' : 'POSITION_CHANGED';

    // F-BE-4: Asynchronous Side-Effect Decoupling
    // Decouple update publishing and notification insertion asynchronously so response is not blocked.
    void this.publishUpdate(id as string, userId as string, changeType, {
      status,
    }).catch((err) => {
      console.error('[KanbanService] Failed to publish moveTicket update:', err);
    });

    return ticket;
  }

  async deleteTicket(id: string) {
    // We can't publish update for a deleted ticket easily as watchers might need the ID
    await this.prisma8.orm.public.KanbanTicket.where({ id }).deleteFirst();
    return true;
  }

  async clearCompletedTickets(projectId: string) {
    const completedColumns = await this.prisma8.orm.public.KanbanColumn.where(
      (col) =>
        and(
          col.projectId.eq(projectId),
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
        ),
    )
      .select('id')
      .all();
    const completedColumnIds = completedColumns.map((col: any) => col.id);

    await this.prisma8.orm.public.KanbanTicket.where((t) =>
      and(
        t.projectId.eq(projectId),
        t.status.in(completedColumnIds),
      ),
    ).deleteAll();
    return true;
  }

  // ── Comments ──────────────────────────────────────────────────────────

  async addComment(ticketId: string, authorId: string, content: string) {
    const comment = await (this.prisma8.orm.public.TicketComment as any).create({
      ticketId,
      authorId,
      content,
    });
    const author = await this.prisma8.orm.public.User.where({
      id: authorId,
    }).first();
    await this.publishUpdate(
      ticketId as string,
      authorId as string,
      'COMMENT_ADDED',
    );
    return author ? { ...comment, author } : comment;
  }

  async deleteComment(id: string) {
    await this.prisma8.orm.public.TicketComment.where({ id }).deleteFirst();
    return true;
  }

  // ── Document Links ────────────────────────────────────────────────────

  async linkDocument(ticketId: string, documentId: string, userId: string) {
    const res = await (this.prisma8.orm.public.TicketDocumentLink as any).create({
      ticketId,
      documentId,
    });
    await this.publishUpdate(
      ticketId as string,
      userId as string,
      'DOCUMENT_LINKED',
    );
    return res;
  }

  async unlinkDocument(ticketId: string, documentId: string, userId: string) {
    await this.prisma8.orm.public.TicketDocumentLink.where({
      ticketId,
      documentId,
    }).deleteFirst();
    await this.publishUpdate(
      ticketId as string,
      userId as string,
      'DOCUMENT_UNLINKED',
    );
    return true;
  }

  // ── Fokera Links ──────────────────────────────────────────────────────

  async linkFokera(ticketId: string, fokeraId: string, userId: string) {
    const res = await (this.prisma8.orm.public.TicketFokeraLink as any).create({
      ticketId,
      fokeraId,
    });
    await this.publishUpdate(
      ticketId as string,
      userId as string,
      'FOKERA_LINKED',
    );
    return res;
  }

  async unlinkFokera(ticketId: string, fokeraId: string, userId: string) {
    await this.prisma8.orm.public.TicketFokeraLink.where({
      ticketId,
      fokeraId,
    }).deleteFirst();
    await this.publishUpdate(
      ticketId as string,
      userId as string,
      'FOKERA_UNLINKED',
    );
    return true;
  }

  // ── Attachments ───────────────────────────────────────────────────────

  async addAttachment(ticketId: string, uploadId: string, userId: string) {
    const res = await (this.prisma8.orm.public.TicketAttachment as any).create({
      ticketId,
      uploadId,
    });
    await this.publishUpdate(
      ticketId as string,
      userId as string,
      'ATTACHMENT_ADDED',
    );
    return res;
  }

  async removeAttachment(ticketId: string, uploadId: string, userId: string) {
    // Delete the ticket attachment link
    await this.prisma8.orm.public.TicketAttachment.where({
      ticketId,
      uploadId,
    }).deleteFirst();

    // Permanently delete the upload from DB and Storage (since it's a ticket attachment)
    await this.uploadsService.hardDeleteUpload(userId, uploadId);

    await this.publishUpdate(
      ticketId as string,
      userId as string,
      'ATTACHMENT_REMOVED',
    );
    return true;
  }

  // ── Watchers ──────────────────────────────────────────────────────────

  async toggleWatcher(ticketId: string, userId: string) {
    const existing = await this.prisma8.orm.public.TicketWatcher.where({
      ticketId,
      userId,
    }).first();

    if (existing) {
      await this.prisma8.orm.public.TicketWatcher.where({
        id: existing.id,
      }).deleteFirst();
      return false; // removed
    }

    await (this.prisma8.orm.public.TicketWatcher as any).create({
      ticketId,
      userId,
    });
    await this.publishUpdate(
      ticketId as string,
      userId as string,
      'WATCHER_ADDED',
    );
    return true; // added
  }

  // ── Columns CRUD ─────────────────────────────────────────────────────────

  private async ensureDefaultColumns(projectId: string) {
    const columns = await this.prisma8.orm.public.KanbanColumn.where({
      projectId,
    })
      .orderBy((c: any) => c.position.asc())
      .all();

    if (columns.length === 0) {
      const txRunner = (this.prisma8 as any).transaction
        ? (this.prisma8 as any).transaction.bind(this.prisma8)
        : this.prisma8.client.transaction.bind(this.prisma8.client);

      await txRunner(async (tx: any) => {
        await tx.orm.public.KanbanColumn.create({
          id: `col_todo_${projectId}`,
          name: 'Todo',
          projectId,
          position: 0,
        });
        await tx.orm.public.KanbanColumn.create({
          id: `col_inp_${projectId}`,
          name: 'In Progress',
          projectId,
          position: 1,
        });
        await tx.orm.public.KanbanColumn.create({
          id: `col_rev_${projectId}`,
          name: 'In Review',
          projectId,
          position: 2,
        });
        await tx.orm.public.KanbanColumn.create({
          id: `col_cmp_${projectId}`,
          name: 'Completed',
          projectId,
          position: 3,
        });
      });

      return this.prisma8.orm.public.KanbanColumn.where({ projectId })
        .orderBy((c: any) => c.position.asc())
        .all();
    }

    return columns;
  }

  async findColumnsByProject(projectId: string) {
    return this.ensureDefaultColumns(projectId);
  }

  async createColumn(projectId: string, name: string) {
    const maxPosition = await this.prisma8.orm.public.KanbanColumn.where({
      projectId,
    }).aggregate((a) => ({ maxPosition: a.max('position') }));
    const maxPosVal =
      maxPosition?.maxPosition ??
      (maxPosition as { _max?: { position?: number | null } } | undefined)?._max
        ?.position;
    const position = (maxPosVal ?? -1) + 1;

    return (this.prisma8.orm.public.KanbanColumn as any).create({
      name,
      projectId,
      position,
    });
  }

  async updateColumn(id: string, name: string, color?: string | null) {
    return this.prisma8.orm.public.KanbanColumn.where({ id }).updateFirst({
      name,
      color: color !== undefined ? color : undefined,
    });
  }

  async deleteColumn(id: string) {
    await this.prisma8.orm.public.KanbanColumn.where({ id }).deleteFirst();
    return true;
  }

  async moveColumn(id: string, position: number) {
    const column = await this.prisma8.orm.public.KanbanColumn.where({ id })
      .select('projectId', 'position')
      .first();
    if (!column) throw new Error('Column not found');

    const oldPosition = column.position;
    const projectId = column.projectId;

    if (oldPosition === position) {
      return this.prisma8.orm.public.KanbanColumn.where({ id }).first();
    }

    // Update positions of other columns in the project
    if (oldPosition < position) {
      const affected = await this.prisma8.orm.public.KanbanColumn.where((c) =>
        and(
          c.projectId.eq(projectId),
          c.position.gt(oldPosition),
          c.position.lte(position),
        ),
      ).all();
      await Promise.all(
        (affected ?? []).map((col) =>
          this.prisma8.orm.public.KanbanColumn.where({ id: col.id }).updateFirst({
            position: col.position - 1,
          }),
        ),
      );
    } else {
      const affected = await this.prisma8.orm.public.KanbanColumn.where((c) =>
        and(
          c.projectId.eq(projectId),
          c.position.gte(position),
          c.position.lt(oldPosition),
        ),
      ).all();
      await Promise.all(
        (affected ?? []).map((col) =>
          this.prisma8.orm.public.KanbanColumn.where({ id: col.id }).updateFirst({
            position: col.position + 1,
          }),
        ),
      );
    }

    return this.prisma8.orm.public.KanbanColumn.where({ id }).updateFirst({
      position,
    });
  }
}
