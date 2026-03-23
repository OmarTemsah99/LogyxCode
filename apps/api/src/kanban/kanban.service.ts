import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { TicketStatus, TicketPriority } from '@prisma/client';
import { kanbanPubSub } from './kanban-events.resolver.js';
import { UploadsService } from '../uploads/uploads.service.js';

/**
 * KanbanService handles domain logic for Kanban tickets,
 * comments, attachments, linked entities, and watchers.
 */
@Injectable()
export class KanbanService {
  constructor(
    private prisma: PrismaService,
    private uploadsService: UploadsService,
  ) {}

  private async publishUpdate(
    ticketId: string,
    authorId: string,
    changeType: string,
    metadata?: any,
  ) {
    const ticket = await this.prisma.kanbanTicket.findUnique({
      where: { id: ticketId },
      include: {
        author: true,
        assignees: true,
        watchers: true,
      },
    });
    const user = await this.prisma.user.findUnique({ where: { id: authorId } });

    if (ticket && user) {
      // 1. Existing ticketUpdated subscription
      await kanbanPubSub.publish('ticketUpdated', {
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

      let action = 'updated a ticket';

      if (changeType === 'COMMENT_ADDED') {
        action = 'added a comment';
        message = `"${ticket.title}": ${user.name || user.email} added a comment`;
      } else if (changeType === 'STATUS_CHANGED') {
        const status = metadata?.status || ticket.status;
        action = `moved to ${status}`;
        message = `"${ticket.title}" moved to ${status}`;
      } else if (changeType === 'ATTACHMENT_ADDED') {
        action = 'added an attachment';
        message = `"${ticket.title}": new attachment added`;
      } else if (changeType === 'DOCUMENT_LINKED') {
        action = 'linked a document';
        message = `"${ticket.title}": document linked`;
      } else if (changeType === 'FOKERA_LINKED') {
        action = 'linked a fokera';
        message = `"${ticket.title}": fokera linked`;
      }

      for (const userId of recipientIds) {
        await this.publishKanbanNotification({
          userId,
          type: changeType,
          ticketId,
          ticketTitle: ticket.title,
          actorName: user.name || user.email,
          action,
          message,
        });
      }
    }
  }

  private async publishKanbanNotification(data: {
    userId: string;
    type: string;
    ticketId: string;
    ticketTitle: string;
    actorName: string;
    action?: string;
    message?: string;
  }) {
    await kanbanPubSub.publish('kanbanNotification', {
      kanbanNotification: {
        id: Math.random().toString(36).substring(7),
        ...data,
        timestamp: new Date(),
      },
    });
  }

  // ── Tickets ─────────────────────────────────────────────────────────────

  async findTicketsByProject(projectId: string) {
    return this.prisma.kanbanTicket.findMany({
      where: { projectId },
      include: {
        author: true,
        assignees: { include: { user: true } },
        _count: { select: { comments: true, attachments: true } },
      },
      orderBy: [{ status: 'asc' }, { position: 'asc' }],
    });
  }

  async findTicketById(id: string) {
    return this.prisma.kanbanTicket.findUnique({
      where: { id },
      include: {
        author: true,
        assignees: { include: { user: true } },
        comments: {
          include: { author: true },
          orderBy: { createdAt: 'asc' },
        },
        attachments: { include: { upload: true } },
        documentLinks: { include: { document: true } },
        fokeraLinks: { include: { fokera: true } },
        watchers: { include: { user: true } },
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
        author: true,
        assignees: { include: { user: true } },
        _count: { select: { comments: true, attachments: true } },
      },
    });

    const user = await this.prisma.user.findUnique({
      where: { id: data.authorId },
    });
    const project = await this.prisma.project.findUnique({
      where: { id: data.projectId },
      select: { organizationId: true },
    });

    if (user && project) {
      // Notify all workspace members
      const members = await this.prisma.member.findMany({
        where: { organizationId: project.organizationId },
        select: { userId: true },
      });

      for (const member of members) {
        if (member.userId === data.authorId) continue;
        await this.publishKanbanNotification({
          userId: member.userId,
          type: 'TICKET_CREATED',
          action: 'created a ticket',
          ticketId: ticket.id,
          ticketTitle: ticket.title,
          actorName: user.name || user.email,
          message: `New ticket: ${ticket.title}`,
        });
      }
    }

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

    // To update assignees, we wipe the current ones and recreate if needed
    // In Prisma, modifying a M-N with explicit join table `TicketAssignee` usually means deleting existing and creating new.
    if (assigneeIds !== undefined) {
      await this.prisma.ticketAssignee.deleteMany({ where: { ticketId: id } });
    }

    const ticket = await this.prisma.kanbanTicket.update({
      where: { id },
      data: {
        ...restData,
        assignees:
          assigneeIds && assigneeIds.length > 0
            ? {
                create: assigneeIds.map((userId) => ({ userId })),
              }
            : undefined,
      },
      include: {
        author: true,
        assignees: { include: { user: true } },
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
    const ticket = await this.prisma.kanbanTicket.update({
      where: { id },
      data: { status, position },
      include: {
        author: true,
        assignees: { include: { user: true } },
        _count: { select: { comments: true, attachments: true } },
      },
    });

    await this.publishUpdate(id as string, userId as string, 'STATUS_CHANGED', {
      status,
    });

    return ticket;
  }

  async deleteTicket(id: string) {
    // We can't publish update for a deleted ticket easily as watchers might need the ID
    await this.prisma.kanbanTicket.delete({ where: { id } });
    return true;
  }

  // ── Comments ──────────────────────────────────────────────────────────

  async addComment(ticketId: string, authorId: string, content: string) {
    const comment = await this.prisma.ticketComment.create({
      data: { ticketId, authorId, content },
      include: { author: true },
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
