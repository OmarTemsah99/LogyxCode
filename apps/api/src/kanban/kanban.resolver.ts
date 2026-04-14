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
import { AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { KanbanService } from './kanban.service.js';
import { KanbanTicket } from './entities/kanban-ticket.entity.js';
import { TicketComment } from './entities/ticket-comment.entity.js';
import { User } from '../users/entities/user.entity.js';
import { CreateTicketInput } from './dto/create-ticket.input.js';
import { UpdateTicketInput } from './dto/update-ticket.input.js';
import { MoveTicketInput } from './dto/move-ticket.input.js';
import { CreateCommentInput } from './dto/create-comment.input.js';

/**
 * KanbanResolver provides the GraphQL interface for Kanban board operations.
 * All mutations require authentication via AuthGuard.
 */
@Resolver(() => KanbanTicket)
export class KanbanResolver {
  constructor(private readonly kanbanService: KanbanService) {}

  // ── Queries ─────────────────────────────────────────────────────────────

  @UseGuards(AuthGuard)
  @Query(() => [KanbanTicket], { name: 'kanbanTickets' })
  findTickets(@Args('projectId', { type: () => String }) projectId: string) {
    // PERF: Exclude 'description' (Json) when fetching multiple tickets.
    // Reduces database payload size and transmission time for large boards.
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
      assignees: { include: { user: true } },
      _count: { select: { comments: true, attachments: true } },
    });
  }

  @UseGuards(AuthGuard)
  @Query(() => KanbanTicket, { name: 'kanbanTicket' })
  findTicket(@Args('id', { type: () => String }) id: string) {
    return this.kanbanService.findTicketById(id);
  }

  // ── Ticket Mutations ──────────────────────────────────────────────────

  @UseGuards(AuthGuard)
  @Mutation(() => KanbanTicket)
  createKanbanTicket(
    @Args('input') input: CreateTicketInput,
    @Session() session: UserSession,
  ) {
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

  @UseGuards(AuthGuard)
  @Mutation(() => KanbanTicket)
  updateKanbanTicket(
    @Args('input') input: UpdateTicketInput,
    @Session() session: UserSession,
  ) {
    const { id, ...data } = input;
    return this.kanbanService.updateTicket(id, data, session.user.id);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => KanbanTicket)
  moveKanbanTicket(
    @Args('input') input: MoveTicketInput,
    @Session() session: UserSession,
  ) {
    return this.kanbanService.moveTicket(
      input.id,
      input.status,
      input.position,
      session.user.id,
    );
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  deleteKanbanTicket(@Args('id', { type: () => ID }) id: string) {
    return this.kanbanService.deleteTicket(id);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  clearCompletedTickets(@Args('projectId', { type: () => String }) projectId: string) {
    return this.kanbanService.clearCompletedTickets(projectId);
  }

  // ── Comment Mutations ─────────────────────────────────────────────────

  @UseGuards(AuthGuard)
  @Mutation(() => TicketComment)
  addTicketComment(
    @Args('input') input: CreateCommentInput,
    @Session() session: UserSession,
  ) {
    return this.kanbanService.addComment(
      input.ticketId,
      session.user.id,
      input.content,
    );
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  deleteTicketComment(@Args('id', { type: () => ID }) id: string) {
    return this.kanbanService.deleteComment(id);
  }

  // ── Link Mutations ────────────────────────────────────────────────────

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  linkDocumentToTicket(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('documentId', { type: () => ID }) documentId: string,
    @Session() session: UserSession,
  ) {
    return this.kanbanService
      .linkDocument(ticketId, documentId, session.user.id)
      .then(() => true);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  unlinkDocumentFromTicket(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('documentId', { type: () => ID }) documentId: string,
    @Session() session: UserSession,
  ) {
    return this.kanbanService.unlinkDocument(
      ticketId,
      documentId,
      session.user.id,
    );
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  linkFokeraToTicket(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('fokeraId', { type: () => ID }) fokeraId: string,
    @Session() session: UserSession,
  ) {
    return this.kanbanService
      .linkFokera(ticketId, fokeraId, session.user.id)
      .then(() => true);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  unlinkFokeraFromTicket(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('fokeraId', { type: () => ID }) fokeraId: string,
    @Session() session: UserSession,
  ) {
    return this.kanbanService.unlinkFokera(ticketId, fokeraId, session.user.id);
  }

  // ── Attachment Mutations ──────────────────────────────────────────────

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  addTicketAttachment(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('uploadId', { type: () => ID }) uploadId: string,
    @Session() session: UserSession,
  ) {
    return this.kanbanService
      .addAttachment(ticketId, uploadId, session.user.id)
      .then(() => true);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  removeTicketAttachment(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('uploadId', { type: () => ID }) uploadId: string,
    @Session() session: UserSession,
  ) {
    return this.kanbanService.removeAttachment(
      ticketId,
      uploadId,
      session.user.id,
    );
  }

  // ── Watcher Mutations ─────────────────────────────────────────────────

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  toggleTicketWatcher(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('userId', { type: () => ID }) userId: string,
  ) {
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
  assigneeIds(
    @Parent()
    ticket: Omit<KanbanTicket, 'assignees'> & {
      assignees?: { userId: string }[];
    },
  ) {
    return ticket.assignees?.map((a) => a.userId) ?? [];
  }

  @ResolveField(() => [User])
  assignees(
    @Parent()
    ticket: Omit<KanbanTicket, 'assignees'> & {
      assignees?: { user: User }[];
    },
  ) {
    return ticket.assignees?.map((a) => a.user) ?? [];
  }
}
