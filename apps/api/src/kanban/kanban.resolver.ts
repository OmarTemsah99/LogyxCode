import { Inject, UseGuards } from '@nestjs/common';
import {
  Args,
  Context,
  ID,
  Int,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type {
  CoreRepositories,
  KanbanTicketDetails,
  KanbanTicketListItem,
  TicketCommentWithAuthor,
} from '@logyx/core';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  getCoreEntityDataLoaders,
  type GraphQLRequestContext,
} from '../common/dataloaders/entity-dataloaders.js';
import {
  toActorContext,
  type RequestActorFlags,
} from '../core/actor-context.helper.js';
import { CORE_REPOSITORIES } from '../core/core.tokens.js';
import { User } from '../users/entities/user.entity.js';
import { CreateCommentInput } from './dto/create-comment.input.js';
import { CreateTicketInput } from './dto/create-ticket.input.js';
import { MoveTicketInput } from './dto/move-ticket.input.js';
import { UpdateTicketInput } from './dto/update-ticket.input.js';
import { KanbanColumn } from './entities/kanban-column.entity.js';
import { KanbanTicket } from './entities/kanban-ticket.entity.js';
import { TicketComment } from './entities/ticket-comment.entity.js';
import { KanbanColumnsService } from './kanban-columns.service.js';
import { KanbanRelationsService } from './kanban-relations.service.js';
import {
  KanbanService,
  type KanbanColumnRecord,
  type KanbanTicketRecord,
} from './kanban.service.js';

interface KanbanGraphQLContext extends GraphQLRequestContext {
  readonly req?: RequestActorFlags & object;
}

/**
 * KanbanResolver provides the GraphQL interface for Kanban board operations.
 * All queries and mutations delegate authorization and domain logic to `core.kanban`.
 */
@Resolver(() => KanbanTicket)
export class KanbanResolver {
  constructor(
    private readonly kanbanService: KanbanService,
    private readonly kanbanColumnsService: KanbanColumnsService,
    private readonly kanbanRelationsService: KanbanRelationsService,
    @Inject(CORE_REPOSITORIES) private readonly repos: CoreRepositories,
  ) {}

  // ── Queries ─────────────────────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Query(() => [KanbanTicket], { name: 'kanbanTickets' })
  async findTickets(
    @Args('projectId', { type: () => String }) projectId: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<KanbanTicketListItem[]> {
    // PERF: Exclude 'description' (Json) when fetching multiple tickets.
    // Reduces database payload size and transmission time for large boards.
    return this.kanbanService.findTicketsByProject(
      projectId,
      {
        includeDescription: false,
        includeAuthor: true,
        includeAssignees: false,
        includeCounts: true,
      },
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => KanbanTicket, { name: 'kanbanTicket' })
  async findTicket(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<KanbanTicketDetails | null> {
    return this.kanbanService.findTicketById(
      id,
      toActorContext(session, context?.req),
    );
  }

  // ── Ticket Mutations ──────────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Mutation(() => KanbanTicket)
  async createKanbanTicket(
    @Args('input') input: CreateTicketInput,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<KanbanTicketRecord> {
    return this.kanbanService.createTicket(
      {
        title: input.title,
        projectId: input.projectId,
        description: input.description,
        priority: input.priority,
        assigneeIds: input.assigneeIds,
        dueDate: input.dueDate,
      },
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => KanbanTicket)
  async updateKanbanTicket(
    @Args('input') input: UpdateTicketInput,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<KanbanTicketRecord> {
    const { id, ...data } = input;
    return this.kanbanService.updateTicket(
      id,
      data,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => KanbanTicket)
  async moveKanbanTicket(
    @Args('input') input: MoveTicketInput,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<KanbanTicketRecord> {
    return this.kanbanService.moveTicket(
      input.id,
      input.status,
      input.position,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteKanbanTicket(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<boolean> {
    return this.kanbanService.deleteTicket(
      id,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async clearCompletedTickets(
    @Args('projectId', { type: () => String }) projectId: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<boolean> {
    return this.kanbanService.clearCompletedTickets(
      projectId,
      toActorContext(session, context?.req),
    );
  }

  // ── Comment Mutations ─────────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Mutation(() => TicketComment)
  async addTicketComment(
    @Args('input') input: CreateCommentInput,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<TicketCommentWithAuthor> {
    return this.kanbanRelationsService.addComment(
      input.ticketId,
      input.content,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteTicketComment(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<boolean> {
    return this.kanbanRelationsService.deleteComment(
      id,
      toActorContext(session, context?.req),
    );
  }

  // ── Link Mutations ────────────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async linkDocumentToTicket(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('documentId', { type: () => ID }) documentId: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<boolean> {
    return this.kanbanRelationsService.linkDocument(
      ticketId,
      documentId,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async unlinkDocumentFromTicket(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('documentId', { type: () => ID }) documentId: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<boolean> {
    return this.kanbanRelationsService.unlinkDocument(
      ticketId,
      documentId,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async linkFokeraToTicket(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('fokeraId', { type: () => ID }) fokeraId: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<boolean> {
    return this.kanbanRelationsService.linkFokera(
      ticketId,
      fokeraId,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async unlinkFokeraFromTicket(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('fokeraId', { type: () => ID }) fokeraId: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<boolean> {
    return this.kanbanRelationsService.unlinkFokera(
      ticketId,
      fokeraId,
      toActorContext(session, context?.req),
    );
  }

  // ── Attachment Mutations ──────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async addTicketAttachment(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('uploadId', { type: () => ID }) uploadId: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<boolean> {
    return this.kanbanRelationsService.addAttachment(
      ticketId,
      uploadId,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async removeTicketAttachment(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('uploadId', { type: () => ID }) uploadId: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<boolean> {
    return this.kanbanRelationsService.removeAttachment(
      ticketId,
      uploadId,
      toActorContext(session, context?.req),
    );
  }

  // ── Watcher Mutations ─────────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async toggleTicketWatcher(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('userId', { type: () => ID }) userId: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<boolean> {
    return this.kanbanRelationsService.toggleWatcher(
      ticketId,
      userId,
      toActorContext(session, context?.req),
    );
  }

  // ── Resolved Fields ───────────────────────────────────────────────────

  @ResolveField(() => User)
  async author(
    @Parent() ticket: KanbanTicket & { author?: User },
    @Context() context?: KanbanGraphQLContext,
  ): Promise<User | null> {
    if (ticket.author) return ticket.author;
    const loaders = getCoreEntityDataLoaders(this.repos, context);
    return loaders.userByIdLoader.load(ticket.authorId);
  }

  @ResolveField(() => Int)
  commentCount(
    @Parent()
    ticket: KanbanTicket & {
      _count?: { comments: number };
      comments?: unknown[];
    },
  ): number {
    return ticket._count?.comments ?? ticket.comments?.length ?? 0;
  }

  @ResolveField(() => Int)
  attachmentCount(
    @Parent()
    ticket: KanbanTicket & {
      _count?: { attachments: number };
      attachments?: unknown[];
    },
  ): number {
    return ticket._count?.attachments ?? ticket.attachments?.length ?? 0;
  }

  @ResolveField(() => [String])
  async assigneeIds(
    @Parent()
    ticket: Omit<KanbanTicket, 'assignees'> & {
      assignees?: { userId?: string }[];
    },
    @Context() context?: KanbanGraphQLContext,
  ): Promise<string[]> {
    if (
      ticket.assignees &&
      (ticket.assignees.length === 0 ||
        ticket.assignees.every((a) => Boolean(a?.userId)))
    ) {
      return ticket.assignees.map((a) => a.userId as string);
    }
    const loaders = getCoreEntityDataLoaders(this.repos, context);
    const assignees = await loaders.assigneesByTicketIdLoader.load(ticket.id);
    return assignees.map((a) => a.userId);
  }

  @ResolveField(() => [User])
  async assignees(
    @Parent()
    ticket: Omit<KanbanTicket, 'assignees'> & {
      assignees?: { user?: User }[];
    },
    @Context() context?: KanbanGraphQLContext,
  ): Promise<User[]> {
    if (
      ticket.assignees &&
      (ticket.assignees.length === 0 ||
        ticket.assignees.every((a) => Boolean(a?.user)))
    ) {
      return ticket.assignees.map((a) => a.user as User);
    }
    const loaders = getCoreEntityDataLoaders(this.repos, context);
    const assignees = await loaders.assigneesByTicketIdLoader.load(ticket.id);
    return assignees.map((a) => a.user).filter((u): u is User => Boolean(u));
  }

  // ── Columns ─────────────────────────────────────────────────────────────

  @UseGuards(CustomAuthGuard)
  @Query(() => [KanbanColumn], { name: 'kanbanColumns' })
  async findColumns(
    @Args('projectId', { type: () => String }) projectId: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<KanbanColumnRecord[]> {
    return this.kanbanColumnsService.findColumnsByProject(
      projectId,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => KanbanColumn)
  async createKanbanColumn(
    @Args('name', { type: () => String }) name: string,
    @Args('projectId', { type: () => String }) projectId: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<KanbanColumnRecord> {
    return this.kanbanColumnsService.createColumn(
      projectId,
      name,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => KanbanColumn)
  async updateKanbanColumn(
    @Args('id', { type: () => ID }) id: string,
    @Args('name', { type: () => String }) name: string,
    @Args('color', { type: () => String, nullable: true }) color: string | null,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<KanbanColumnRecord> {
    return this.kanbanColumnsService.updateColumn(
      id,
      name,
      color,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteKanbanColumn(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<boolean> {
    return this.kanbanColumnsService.deleteColumn(
      id,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => KanbanColumn)
  async moveKanbanColumn(
    @Args('id', { type: () => ID }) id: string,
    @Args('position', { type: () => Int }) position: number,
    @Session() session: UserSession,
    @Context() context?: KanbanGraphQLContext,
  ): Promise<KanbanColumnRecord> {
    return this.kanbanColumnsService.moveColumn(
      id,
      position,
      toActorContext(session, context?.req),
    );
  }
}
