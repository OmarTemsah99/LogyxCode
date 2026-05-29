import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { TicketStatus, TicketPriority } from '@prisma/client';
import { pubSub } from '../pubsub.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { NotificationService } from '../notifications/notifications.service.js';

/**
 * KanbanService handles domain logic for Kanban tickets,
 * comments, attachments, linked entities, and watchers.
 */
@Injectable()
export class KanbanService {
  constructor(
    private prisma: PrismaService,
    private uploadsService: UploadsService,
    private notificationService: NotificationService,
  ) {}

  private async publishUpdate(
    ticketId: string,
    authorId: string,
    changeType: string,
    metadata?: any,
  ) {
    const ticket = await this.prisma.kanbanTicket.findUnique({
      where: { id: ticketId },
      // PERF: Replaced `include: { author: true, assignees: true, watchers: true }` with a targeted `select`.
      // Removes unused `author` fetch entirely and fetches only `userId` for assignees/watchers,
      // significantly reducing database payload size on almost every Kanban mutation.
      select: {
        id: true,
        title: true,
        projectId: true,
        priority: true,
        status: true,
        assignees: { select: { userId: true } },
        watchers: { select: { userId: true } },
      },
    });

    // PERF: Use `select` to avoid fetching unneeded user fields (e.g. password, metadata)
    const user = await this.prisma.user.findUnique({
      where: { id: authorId },
      select: { name: true, email: true },
    });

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

      // 2. Persistent-style Kanban notifications
      const recipientIds = new Set<string>();
      ticket.assignees.forEach((a: { userId: string }) =>
        recipientIds.add(a.userId),
      );
      ticket.watchers.forEach((w: { userId: string }) =>
        recipientIds.add(w.userId),
      );
      recipientIds.delete(authorId);

      let message = `Ticket updated: ${ticket.title}`;

      let action = 'updated';

      // Skip persistent notification for minor UI reorders
      if (changeType === 'POSITION_CHANGED') {
        return;
      }

      if (changeType === 'COMMENT_ADDED') {
        action = 'commented on';
        message = `"${ticket.title}": added a comment`;
      } else if (changeType === 'STATUS_CHANGED') {
        const status = metadata?.status || ticket.status;
        action = `moved to ${status}`;
        message = `"${ticket.title}" moved to ${status}`;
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
    }
  }

  // ── Tickets ─────────────────────────────────────────────────────────────

  async findTicketsByProject(projectId: string, selectFields?: any) {
    if (selectFields) {
      return this.prisma.kanbanTicket.findMany({
        where: { projectId },
        select: selectFields,
        orderBy: [{ status: 'asc' }, { position: 'asc' }],
      }) as any;
    }

    return this.prisma.kanbanTicket.findMany({
      where: { projectId },
      include: {
        // PERF: Replaced `author: true` with select to prevent overfetching User fields.
        author: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            emailVerified: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        // PERF: Replaced `include: { user: true }` with nested select to prevent overfetching User fields.
        assignees: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
                emailVerified: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          },
        },
        _count: { select: { comments: true, attachments: true } },
      },
      orderBy: [{ status: 'asc' }, { position: 'asc' }],
    }) as any;
  }

  async findTicketById(id: string) {
    return this.prisma.kanbanTicket.findUnique({
      where: { id },
      include: {
        // PERF: Replaced `author: true` with select to prevent overfetching User fields.
        author: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            emailVerified: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        // PERF: Replaced `include: { user: true }` with nested select to prevent overfetching User fields.
        assignees: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
                emailVerified: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          },
        },
        comments: {
          include: {
            author: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
                emailVerified: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        attachments: { include: { upload: true } },
        documentLinks: {
          include: {
            document: {
              // PERF: Exclude 'content' and 'rawContent' when fetching linked documents
              // Reduces database payload size and transmission time
              select: {
                id: true,
                sid: true,
                name: true,
                authorId: true,
                projectId: true,
                folderId: true,
                isPublic: true,
                shareToken: true,
                createdAt: true,
                updatedAt: true,
                updatedBy: true,
                deletedAt: true,
                version: true,
              },
            },
          },
        },
        fokeraLinks: {
          include: {
            fokera: {
              // PERF: Exclude 'content' when fetching linked fokeras
              // Reduces database payload size and transmission time
              select: {
                id: true,
                thoughtsBoardId: true,
                name: true,
                positionX: true,
                positionY: true,
                width: true,
                height: true,
                color: true,
                thoughtBubbleId: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          },
        },
        // PERF: Replaced `include: { user: true }` with nested select to prevent overfetching User fields.
        watchers: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
                emailVerified: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          },
        },
        _count: { select: { comments: true, attachments: true } },
      },
    });
  }

  async createTicket(data: {
    title: string;
    projectId: string;
    authorId: string;
    description?: string;
    priority?: TicketPriority;
    assigneeIds?: string[];
    dueDate?: Date;
  }) {
    // Calculate next position in TODO column
    const maxPosition = await this.prisma.kanbanTicket.aggregate({
      where: { projectId: data.projectId, status: 'TODO' },
      _max: { position: true },
    });
    const position = (maxPosition._max.position ?? -1) + 1;

    const ticket = await this.prisma.kanbanTicket.create({
      data: {
        title: data.title,
        description: data.description ?? undefined,
        priority: data.priority ?? 'MEDIUM',
        projectId: data.projectId,
        authorId: data.authorId,
        assignees: data.assigneeIds?.length
          ? {
              create: data.assigneeIds.map((userId) => ({ userId })),
            }
          : undefined,
        dueDate: data.dueDate ?? undefined,
        position,
      },
      include: {
        // PERF: Replaced `author: true` with select to prevent overfetching User fields.
        author: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            emailVerified: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        // PERF: Replaced `include: { user: true }` with nested select to prevent overfetching User fields.
        assignees: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
                emailVerified: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          },
        },
        _count: { select: { comments: true, attachments: true } },
      },
    });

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
      status?: TicketStatus;
      priority?: TicketPriority;
      assigneeIds?: string[] | null;
      dueDate?: Date | null;
    },
    userId: string,
  ) {
    const { assigneeIds, ...restData } = data;

    const ticket = await this.prisma.kanbanTicket.update({
      where: { id },
      data: {
        ...restData,
        completedAt:
          restData.status === 'COMPLETED'
            ? new Date()
            : restData.status
              ? null
              : undefined,
        // PERF: Batch sequential assignee deletion and recreation into a single Prisma update transaction.
        // Removes 1 DB roundtrip and ensures transactional consistency if the update fails.
        assignees:
          assigneeIds !== undefined
            ? {
                deleteMany: {},
                create: assigneeIds.map((userId) => ({ userId })),
              }
            : undefined,
      },
      include: {
        // PERF: Replaced `author: true` with select to prevent overfetching User fields.
        author: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            emailVerified: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        // PERF: Replaced `include: { user: true }` with nested select to prevent overfetching User fields.
        assignees: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
                emailVerified: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          },
        },
        _count: { select: { comments: true, attachments: true } },
      },
    });

    await this.publishUpdate(id as string, userId as string, 'TICKET_UPDATED');
    return ticket;
  }

  async moveTicket(
    id: string,
    status: TicketStatus,
    position: number,
    userId: string,
  ) {
    const existingTicket = await this.prisma.kanbanTicket.findUnique({
      where: { id },
      select: { status: true },
    });

    const ticket = await this.prisma.kanbanTicket.update({
      where: { id },
      data: {
        status,
        position,
        completedAt: status === 'COMPLETED' ? new Date() : null,
      },
      include: {
        // PERF: Replaced `author: true` with select to prevent overfetching User fields.
        author: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            emailVerified: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        // PERF: Replaced `include: { user: true }` with nested select to prevent overfetching User fields.
        assignees: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
                emailVerified: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          },
        },
        _count: { select: { comments: true, attachments: true } },
      },
    });

    const changeType =
      existingTicket?.status !== status ? 'STATUS_CHANGED' : 'POSITION_CHANGED';

    await this.publishUpdate(id as string, userId as string, changeType, {
      status,
    });

    return ticket;
  }

  async deleteTicket(id: string) {
    // We can't publish update for a deleted ticket easily as watchers might need the ID
    await this.prisma.kanbanTicket.delete({ where: { id } });
    return true;
  }

  async clearCompletedTickets(projectId: string) {
    await this.prisma.kanbanTicket.deleteMany({
      where: {
        projectId,
        status: 'COMPLETED',
      },
    });
    return true;
  }

  // ── Comments ──────────────────────────────────────────────────────────

  async addComment(ticketId: string, authorId: string, content: string) {
    const comment = await this.prisma.ticketComment.create({
      data: { ticketId, authorId, content },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            emailVerified: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });
    await this.publishUpdate(
      ticketId as string,
      authorId as string,
      'COMMENT_ADDED',
    );
    return comment;
  }

  async deleteComment(id: string) {
    await this.prisma.ticketComment.delete({ where: { id } });
    return true;
  }

  // ── Document Links ────────────────────────────────────────────────────

  async linkDocument(ticketId: string, documentId: string, userId: string) {
    const res = await this.prisma.ticketDocumentLink.create({
      data: { ticketId, documentId },
    });
    await this.publishUpdate(
      ticketId as string,
      userId as string,
      'DOCUMENT_LINKED',
    );
    return res;
  }

  async unlinkDocument(ticketId: string, documentId: string, userId: string) {
    await this.prisma.ticketDocumentLink.delete({
      where: { ticketId_documentId: { ticketId, documentId } },
    });
    await this.publishUpdate(
      ticketId as string,
      userId as string,
      'DOCUMENT_UNLINKED',
    );
    return true;
  }

  // ── Fokera Links ──────────────────────────────────────────────────────

  async linkFokera(ticketId: string, fokeraId: string, userId: string) {
    const res = await this.prisma.ticketFokeraLink.create({
      data: { ticketId, fokeraId },
    });
    await this.publishUpdate(
      ticketId as string,
      userId as string,
      'FOKERA_LINKED',
    );
    return res;
  }

  async unlinkFokera(ticketId: string, fokeraId: string, userId: string) {
    await this.prisma.ticketFokeraLink.delete({
      where: { ticketId_fokeraId: { ticketId, fokeraId } },
    });
    await this.publishUpdate(
      ticketId as string,
      userId as string,
      'FOKERA_UNLINKED',
    );
    return true;
  }

  // ── Attachments ───────────────────────────────────────────────────────

  async addAttachment(ticketId: string, uploadId: string, userId: string) {
    const res = await this.prisma.ticketAttachment.create({
      data: { ticketId, uploadId },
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
    await this.prisma.ticketAttachment.delete({
      where: { ticketId_uploadId: { ticketId, uploadId } },
    });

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
    const existing = await this.prisma.ticketWatcher.findFirst({
      where: { ticketId, userId },
    });

    if (existing) {
      await this.prisma.ticketWatcher.delete({
        where: { id: existing.id },
      });
      return false; // removed
    }

    await this.prisma.ticketWatcher.create({
      data: { ticketId, userId },
    });
    await this.publishUpdate(
      ticketId as string,
      userId as string,
      'WATCHER_ADDED',
    );
    return true; // added
  }
}
