import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  Resolver,
  Query,
  Mutation,
  Args,
  Int,
  ResolveField,
  Parent,
  ID,
} from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { KanbanService } from './kanban.service.js';
import { PrismaService } from '../prisma.service.js';
import { DataloaderService } from '../dataloader/dataloader.service.js';
import { GraphQLError } from 'graphql';
import { KanbanTicket } from './entities/kanban-ticket.entity.js';
import { TicketComment } from './entities/ticket-comment.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CreateTicketInput } from './dto/create-ticket.input.js';
import { UpdateTicketInput } from './dto/update-ticket.input.js';
import { MoveTicketInput } from './dto/move-ticket.input.js';
import { CreateCommentInput } from './dto/create-comment.input.js';
import { KanbanColumn } from './entities/kanban-column.entity.js';

/**
 * KanbanResolver provides the GraphQL interface for Kanban board operations.
 * All mutations require authentication via AuthGuard.
 */
@Resolver(() => KanbanTicket)
export class KanbanResolver {
  private assigneesLoader: ReturnType<
    DataloaderService['createAssigneesByTicketIdLoader']
  >;
  constructor(
    private readonly kanbanService: KanbanService,
    private readonly prisma: PrismaService,
    private readonly dataloaderService: DataloaderService,
  ) {
    this.assigneesLoader =
      this.dataloaderService.createAssigneesByTicketIdLoader();
  }

  // ── Authorization Helpers ───────────────────────────────────────────────

  private async assertCanAccessProject(projectId: string, userId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { organizationId: true },
    });

    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: project.organizationId,
        userId: userId,
      },
    });

    if (!member) {
      throw new GraphQLError('Unauthorized', {
        extensions: { code: 'UNAUTHORIZED' },
      });
    }
  }

  private async assertCanAccessTicket(ticketId: string, userId: string) {
    const ticket = await this.prisma.kanbanTicket.findUnique({
      where: { id: ticketId },
      select: { projectId: true },
    });

    if (!ticket) {
      throw new GraphQLError('Ticket not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    await this.assertCanAccessProject(ticket.projectId, userId);
  }

  private async assertCanAccessComment(commentId: string, userId: string) {
    const comment = await this.prisma.ticketComment.findUnique({
      where: { id: commentId },
      select: { ticketId: true },
    });

    if (!comment) {
      throw new GraphQLError('Comment not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    await this.assertCanAccessTicket(comment.ticketId, userId);
  }

  private async assertCanAccessDocument(documentId: string, userId: string) {
    const document = await this.prisma.document.findUnique({
      where: { id: documentId },
      select: { project: { select: { organizationId: true } } },
    });

    if (!document) {
      throw new GraphQLError('Document not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: document.project.organizationId,
        userId: userId,
      },
    });

    if (!member) {
      throw new GraphQLError('Unauthorized', {
        extensions: { code: 'UNAUTHORIZED' },
      });
    }
  }

  private async assertCanAccessFokera(fokeraId: string, userId: string) {
    const fokera = await this.prisma.fokera.findUnique({
      where: { id: fokeraId },
      select: {
        thoughtsBoard: {
          select: {
            type: true,
            userId: true,
            project: { select: { organizationId: true } },
          },
        },
      },
    });

    if (!fokera) {
      throw new GraphQLError('Fokera not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    if (fokera.thoughtsBoard.type === 'PERSONAL') {
      if (fokera.thoughtsBoard.userId !== userId) {
        throw new GraphQLError('Unauthorized', {
          extensions: { code: 'UNAUTHORIZED' },
        });
      }
    } else if (fokera.thoughtsBoard.project) {
      const member = await this.prisma.member.findFirst({
        where: {
          organizationId: fokera.thoughtsBoard.project.organizationId,
          userId: userId,
        },
      });

      if (!member) {
        throw new GraphQLError('Unauthorized', {
          extensions: { code: 'UNAUTHORIZED' },
        });
      }
    } else {
      throw new GraphQLError('Unauthorized', {
        extensions: { code: 'UNAUTHORIZED' },
      });
    }
  }

  private async assertCanAccessUpload(uploadId: string, userId: string) {
    const upload = await this.prisma.upload.findUnique({
      where: { id: uploadId },
      select: {
        uploadedBy: true,
        project: { select: { organizationId: true } },
        document: { select: { project: { select: { organizationId: true } } } },
      },
    });

    if (!upload) {
      throw new GraphQLError('Upload not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    // Owner always has access
    if (upload.uploadedBy === userId) return;

    // Check project access if it belongs to one
    let organizationId: string | undefined;

    if (upload.project) {
      organizationId = upload.project.organizationId;
    } else if (upload.document?.project) {
      organizationId = upload.document.project.organizationId;
    }

    if (organizationId) {
      const member = await this.prisma.member.findFirst({
        where: {
          organizationId,
          userId,
        },
      });

      if (member) return;
    }

    throw new GraphQLError('Unauthorized', {
      extensions: { code: 'UNAUTHORIZED' },
    });
  }

  // ── Queries ─────────────────────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Query(() => [KanbanTicket], { name: 'kanbanTickets' })
  async findTickets(
    @Args('projectId', { type: () => String }) projectId: string,
    @Session() session: UserSession,
  ) {
    // PERF: Exclude 'description' (Json) when fetching multiple tickets.
    // Reduces database payload size and transmission time for large boards.
    await this.assertCanAccessProject(projectId, session.user.id);
    return this.kanbanService.findTicketsByProject(projectId, {
      id: true,
      title: true,
      status: true,
      priority: true,
      position: true,
      projectId: true,
      authorId: true,
      dueDate: true,
      completedAt: true,
      createdAt: true,
      updatedAt: true,
      author: true,
      // PERF: Exclude 'assignees' here. It's fetched dynamically via the @ResolveField handlers if needed.
      _count: { select: { comments: true, attachments: true } },
    });
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => KanbanTicket, { name: 'kanbanTicket' })
  async findTicket(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessTicket(id, session.user.id);
    return this.kanbanService.findTicketById(id);
  }

  // ── Ticket Mutations ──────────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Mutation(() => KanbanTicket)
  async createKanbanTicket(
    @Args('input') input: CreateTicketInput,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessProject(input.projectId, session.user.id);

    return this.kanbanService.createTicket({
      title: input.title,
      projectId: input.projectId,
      authorId: session.user.id,
      description: input.description,
      priority: input.priority,
      assigneeIds: input.assigneeIds,
      dueDate: input.dueDate,
    });
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => KanbanTicket)
  async updateKanbanTicket(
    @Args('input') input: UpdateTicketInput,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessTicket(input.id, session.user.id);

    const { id, ...data } = input;
    return this.kanbanService.updateTicket(id, data, session.user.id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => KanbanTicket)
  async moveKanbanTicket(
    @Args('input') input: MoveTicketInput,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessTicket(input.id, session.user.id);

    return this.kanbanService.moveTicket(
      input.id,
      input.status,
      input.position,
      session.user.id,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteKanbanTicket(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessTicket(id, session.user.id);
    return this.kanbanService.deleteTicket(id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async clearCompletedTickets(
    @Args('projectId', { type: () => String }) projectId: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessProject(projectId, session.user.id);
    return this.kanbanService.clearCompletedTickets(projectId);
  }

  // ── Comment Mutations ─────────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Mutation(() => TicketComment)
  async addTicketComment(
    @Args('input') input: CreateCommentInput,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessTicket(input.ticketId, session.user.id);

    return this.kanbanService.addComment(
      input.ticketId,
      session.user.id,
      input.content,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteTicketComment(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessComment(id, session.user.id);
    return this.kanbanService.deleteComment(id);
  }

  // ── Link Mutations ────────────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async linkDocumentToTicket(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('documentId', { type: () => ID }) documentId: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessTicket(ticketId, session.user.id);
    await this.assertCanAccessDocument(documentId, session.user.id);

    return this.kanbanService
      .linkDocument(ticketId, documentId, session.user.id)
      .then(() => true);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async unlinkDocumentFromTicket(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('documentId', { type: () => ID }) documentId: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessTicket(ticketId, session.user.id);
    // SECURITY: Verify user has access to target document before unlinking to prevent IDOR
    await this.assertCanAccessDocument(documentId, session.user.id);

    return this.kanbanService.unlinkDocument(
      ticketId,
      documentId,
      session.user.id,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async linkFokeraToTicket(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('fokeraId', { type: () => ID }) fokeraId: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessTicket(ticketId, session.user.id);
    await this.assertCanAccessFokera(fokeraId, session.user.id);

    return this.kanbanService
      .linkFokera(ticketId, fokeraId, session.user.id)
      .then(() => true);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async unlinkFokeraFromTicket(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('fokeraId', { type: () => ID }) fokeraId: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessTicket(ticketId, session.user.id);
    // SECURITY: Verify user has access to target fokera before unlinking to prevent IDOR
    await this.assertCanAccessFokera(fokeraId, session.user.id);

    return this.kanbanService.unlinkFokera(ticketId, fokeraId, session.user.id);
  }

  // ── Attachment Mutations ──────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async addTicketAttachment(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('uploadId', { type: () => ID }) uploadId: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessTicket(ticketId, session.user.id);
    await this.assertCanAccessUpload(uploadId, session.user.id);

    return this.kanbanService
      .addAttachment(ticketId, uploadId, session.user.id)
      .then(() => true);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async removeTicketAttachment(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('uploadId', { type: () => ID }) uploadId: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessTicket(ticketId, session.user.id);
    // SECURITY: Verify user has access to target upload before removing attachment to prevent IDOR
    await this.assertCanAccessUpload(uploadId, session.user.id);

    return this.kanbanService.removeAttachment(
      ticketId,
      uploadId,
      session.user.id,
    );
  }

  // ── Watcher Mutations ─────────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async toggleTicketWatcher(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('userId', { type: () => ID }) userId: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessTicket(ticketId, session.user.id);

    return this.kanbanService.toggleWatcher(ticketId, userId);
  }

  // ── Resolved Fields ───────────────────────────────────────────────────

  @ResolveField(() => Int)
  commentCount(
    @Parent() ticket: KanbanTicket & { _count?: { comments: number } },
  ) {
    return ticket._count?.comments ?? 0;
  }

  @ResolveField(() => Int)
  attachmentCount(
    @Parent() ticket: KanbanTicket & { _count?: { attachments: number } },
  ) {
    return ticket._count?.attachments ?? 0;
  }

  @ResolveField(() => [String])
  async assigneeIds(
    @Parent()
    ticket: Omit<KanbanTicket, 'assignees'> & {
      assignees?: { userId: string }[];
    },
  ) {
    if (ticket.assignees) return ticket.assignees.map((a) => a.userId);
    // PERF: Replaced Prisma `findMany` with DataLoader to avoid N+1 query problem.
    const assignees = await this.assigneesLoader.load(ticket.id);
    return assignees.map((a) => a.userId);
  }

  @ResolveField(() => [User])
  async assignees(
    @Parent()
    ticket: Omit<KanbanTicket, 'assignees'> & {
      assignees?: { user: User }[];
    },
  ) {
    if (ticket.assignees) return ticket.assignees.map((a) => a.user);
    // PERF: Replaced Prisma `findMany` with DataLoader to avoid N+1 query problem.
    const assignees = await this.assigneesLoader.load(ticket.id);
    return assignees.map((a) => a.user);
  }

  // ── Columns ─────────────────────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Query(() => [KanbanColumn], { name: 'kanbanColumns' })
  async findColumns(
    @Args('projectId', { type: () => String }) projectId: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessProject(projectId, session.user.id);
    return this.kanbanService.findColumnsByProject(projectId);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => KanbanColumn)
  async createKanbanColumn(
    @Args('name', { type: () => String }) name: string,
    @Args('projectId', { type: () => String }) projectId: string,
    @Session() session: UserSession,
  ) {
    await this.assertCanAccessProject(projectId, session.user.id);
    return this.kanbanService.createColumn(projectId, name);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => KanbanColumn)
  async updateKanbanColumn(
    @Args('id', { type: () => ID }) id: string,
    @Args('name', { type: () => String }) name: string,
    @Args('color', { type: () => String, nullable: true }) color: string | null,
    @Session() session: UserSession,
  ) {
    const column = await this.prisma.kanbanColumn.findUnique({
      where: { id },
      select: { projectId: true },
    });
    if (!column) {
      throw new GraphQLError('Column not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }
    await this.assertCanAccessProject(column.projectId, session.user.id);
    return this.kanbanService.updateColumn(id, name, color);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteKanbanColumn(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
  ) {
    const column = await this.prisma.kanbanColumn.findUnique({
      where: { id },
      select: { projectId: true },
    });
    if (!column) {
      throw new GraphQLError('Column not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }
    await this.assertCanAccessProject(column.projectId, session.user.id);
    return this.kanbanService.deleteColumn(id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => KanbanColumn)
  async moveKanbanColumn(
    @Args('id', { type: () => ID }) id: string,
    @Args('position', { type: () => Int }) position: number,
    @Session() session: UserSession,
  ) {
    const column = await this.prisma.kanbanColumn.findUnique({
      where: { id },
      select: { projectId: true },
    });
    if (!column) {
      throw new GraphQLError('Column not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }
    await this.assertCanAccessProject(column.projectId, session.user.id);
    return this.kanbanService.moveColumn(id, position);
  }
}
