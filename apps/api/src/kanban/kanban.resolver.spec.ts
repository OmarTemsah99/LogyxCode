import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import type {
  ActorContext,
  CoreRepositories,
  TicketAssigneeWithUser,
  UserEntity,
} from '@logyx/core';
import { CORE_REPOSITORIES } from '../core/core.tokens.js';
import type { User } from '../users/entities/user.entity.js';
import type { KanbanTicket } from './entities/kanban-ticket.entity.js';
import { KanbanColumnsService } from './kanban-columns.service.js';
import { KanbanRelationsService } from './kanban-relations.service.js';
import { KanbanResolver } from './kanban.resolver.js';
import { KanbanService } from './kanban.service.js';

describe('KanbanResolver', () => {
  let resolver: KanbanResolver;
  let mockKanbanService: Record<
    Exclude<keyof KanbanService, 'isCompletedTicketExpired'>,
    jest.Mock
  >;
  let mockColumnsService: Record<keyof KanbanColumnsService, jest.Mock>;
  let mockRelationsService: Record<keyof KanbanRelationsService, jest.Mock>;
  let mockRepos: {
    users: { findById: jest.Mock };
    ticketCollaboration: { findAssigneesByTicketIds: jest.Mock };
  };

  const mockSession = {
    user: {
      id: 'u1',
      name: 'User',
      email: 'u1@example.com',
      emailVerified: true,
    },
    session: { id: 's1', activeOrganizationId: 'org-1' },
  } as unknown as UserSession;

  const expectedActor: ActorContext = {
    userId: 'u1',
    name: 'User',
    email: 'u1@example.com',
    emailVerified: true,
    activeOrganizationId: 'org-1',
    mode: 'cloud',
    readOnly: false,
  };

  const baseDate = new Date('2026-01-01T00:00:00.000Z');

  const createUserEntity = (id: string, name: string): UserEntity => ({
    id,
    name,
    email: `${id}@example.com`,
    emailVerified: true,
    image: null,
    settings: null,
    createdAt: baseDate,
    updatedAt: baseDate,
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    mockKanbanService = {
      findTicketsByProject: jest.fn(),
      findTicketById: jest.fn(),
      createTicket: jest.fn(),
      updateTicket: jest.fn(),
      moveTicket: jest.fn(),
      deleteTicket: jest.fn(),
      clearCompletedTickets: jest.fn(),
      cleanupExpiredCompleted: jest.fn(),
    };
    mockColumnsService = {
      findColumnsByProject: jest.fn(),
      createColumn: jest.fn(),
      updateColumn: jest.fn(),
      deleteColumn: jest.fn(),
      moveColumn: jest.fn(),
    };
    mockRelationsService = {
      addComment: jest.fn(),
      deleteComment: jest.fn(),
      linkDocument: jest.fn(),
      unlinkDocument: jest.fn(),
      linkFokera: jest.fn(),
      unlinkFokera: jest.fn(),
      addAttachment: jest.fn(),
      removeAttachment: jest.fn(),
      toggleWatcher: jest.fn(),
    };
    mockRepos = {
      users: { findById: jest.fn() },
      ticketCollaboration: { findAssigneesByTicketIds: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KanbanResolver,
        { provide: KanbanService, useValue: mockKanbanService },
        { provide: KanbanColumnsService, useValue: mockColumnsService },
        { provide: KanbanRelationsService, useValue: mockRelationsService },
        {
          provide: CORE_REPOSITORIES,
          useValue: mockRepos as unknown as CoreRepositories,
        },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<KanbanResolver>(KanbanResolver);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('ticket queries & mutations', () => {
    it('should list tickets excluding description and forwarding actor flags', async () => {
      const tickets = [{ id: 't1' }];
      mockKanbanService.findTicketsByProject.mockResolvedValue(
        tickets as never,
      );

      const result = await resolver.findTickets('p1', mockSession, {
        req: { apiKeyReadOnly: true },
      });
      expect(result).toEqual(tickets);
      expect(mockKanbanService.findTicketsByProject).toHaveBeenCalledWith(
        'p1',
        {
          includeDescription: false,
          includeAuthor: true,
          includeAssignees: false,
          includeCounts: true,
        },
        { ...expectedActor, readOnly: true },
      );
    });

    it('should propagate errors from services', async () => {
      mockKanbanService.findTicketsByProject.mockRejectedValue(
        new ForbiddenException('Denied') as never,
      );
      await expect(resolver.findTickets('p1', mockSession)).rejects.toThrow(
        ForbiddenException,
      );

      mockKanbanService.findTicketById.mockRejectedValue(
        new NotFoundException('Ticket not found') as never,
      );
      await expect(resolver.findTicket('missing', mockSession)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should delegate findTicket, create, update, move, delete, and clearCompleted', async () => {
      const ticket = { id: 't1', title: 'Test Ticket' };
      mockKanbanService.findTicketById.mockResolvedValue(ticket as never);
      mockKanbanService.createTicket.mockResolvedValue(ticket as never);
      mockKanbanService.updateTicket.mockResolvedValue(ticket as never);
      mockKanbanService.moveTicket.mockResolvedValue(ticket as never);
      mockKanbanService.deleteTicket.mockResolvedValue(true as never);
      mockKanbanService.clearCompletedTickets.mockResolvedValue(true as never);

      expect(await resolver.findTicket('t1', mockSession)).toEqual(ticket);
      expect(mockKanbanService.findTicketById).toHaveBeenCalledWith(
        't1',
        expectedActor,
      );

      expect(
        await resolver.createKanbanTicket(
          {
            projectId: 'p1',
            title: 'Test Ticket',
            status: 'ignored_status_for_parity',
          },
          mockSession,
        ),
      ).toEqual(ticket);
      expect(mockKanbanService.createTicket).toHaveBeenCalledWith(
        {
          title: 'Test Ticket',
          projectId: 'p1',
          description: undefined,
          priority: undefined,
          assigneeIds: undefined,
          dueDate: undefined,
        },
        expectedActor,
      );

      expect(
        await resolver.updateKanbanTicket(
          { id: 't1', title: 'Updated Ticket' },
          mockSession,
        ),
      ).toEqual(ticket);
      expect(mockKanbanService.updateTicket).toHaveBeenCalledWith(
        't1',
        { title: 'Updated Ticket' },
        expectedActor,
      );

      expect(
        await resolver.moveKanbanTicket(
          { id: 't1', status: 'col_inp_p1', position: 2 },
          mockSession,
        ),
      ).toEqual(ticket);
      expect(mockKanbanService.moveTicket).toHaveBeenCalledWith(
        't1',
        'col_inp_p1',
        2,
        expectedActor,
      );

      expect(await resolver.deleteKanbanTicket('t1', mockSession)).toBe(true);
      expect(mockKanbanService.deleteTicket).toHaveBeenCalledWith(
        't1',
        expectedActor,
      );

      expect(await resolver.clearCompletedTickets('p1', mockSession)).toBe(
        true,
      );
      expect(mockKanbanService.clearCompletedTickets).toHaveBeenCalledWith(
        'p1',
        expectedActor,
      );
    });
  });

  describe('relation mutations', () => {
    it('should delegate comments, links, attachments, and watchers with actor context', async () => {
      const comment = { id: 'c1', ticketId: 't1', content: 'New comment' };
      mockRelationsService.addComment.mockResolvedValue(comment as never);
      mockRelationsService.deleteComment.mockResolvedValue(true as never);
      mockRelationsService.linkDocument.mockResolvedValue(true as never);
      mockRelationsService.unlinkDocument.mockResolvedValue(true as never);
      mockRelationsService.linkFokera.mockResolvedValue(true as never);
      mockRelationsService.unlinkFokera.mockResolvedValue(true as never);
      mockRelationsService.addAttachment.mockResolvedValue(true as never);
      mockRelationsService.removeAttachment.mockResolvedValue(true as never);
      mockRelationsService.toggleWatcher.mockResolvedValue(true as never);

      expect(
        await resolver.addTicketComment(
          { ticketId: 't1', content: 'New comment' },
          mockSession,
        ),
      ).toEqual(comment);
      expect(mockRelationsService.addComment).toHaveBeenCalledWith(
        't1',
        'New comment',
        expectedActor,
      );

      expect(await resolver.deleteTicketComment('c1', mockSession)).toBe(true);
      expect(
        await resolver.linkDocumentToTicket('t1', 'd1', mockSession),
      ).toBe(true);
      expect(
        await resolver.unlinkDocumentFromTicket('t1', 'd1', mockSession),
      ).toBe(true);
      expect(await resolver.linkFokeraToTicket('t1', 'f1', mockSession)).toBe(
        true,
      );
      expect(
        await resolver.unlinkFokeraFromTicket('t1', 'f1', mockSession),
      ).toBe(true);
      expect(await resolver.addTicketAttachment('t1', 'a1', mockSession)).toBe(
        true,
      );
      expect(
        await resolver.removeTicketAttachment('t1', 'a1', mockSession),
      ).toBe(true);
      expect(await resolver.toggleTicketWatcher('t1', 'u1', mockSession)).toBe(
        true,
      );
      expect(mockRelationsService.toggleWatcher).toHaveBeenCalledWith(
        't1',
        'u1',
        expectedActor,
      );
    });
  });

  describe('column query & mutations', () => {
    it('should delegate column operations with actor context', async () => {
      const col = { id: 'col1', name: 'Todo', projectId: 'p1', position: 0 };
      mockColumnsService.findColumnsByProject.mockResolvedValue([col] as never);
      mockColumnsService.createColumn.mockResolvedValue(col as never);
      mockColumnsService.updateColumn.mockResolvedValue(col as never);
      mockColumnsService.deleteColumn.mockResolvedValue(true as never);
      mockColumnsService.moveColumn.mockResolvedValue(col as never);

      expect(await resolver.findColumns('p1', mockSession)).toEqual([col]);
      expect(mockColumnsService.findColumnsByProject).toHaveBeenCalledWith(
        'p1',
        expectedActor,
      );

      expect(
        await resolver.createKanbanColumn('Todo', 'p1', mockSession),
      ).toEqual(col);
      expect(mockColumnsService.createColumn).toHaveBeenCalledWith(
        'p1',
        'Todo',
        expectedActor,
      );

      expect(
        await resolver.updateKanbanColumn('col1', 'New Name', null, mockSession),
      ).toEqual(col);
      expect(mockColumnsService.updateColumn).toHaveBeenCalledWith(
        'col1',
        'New Name',
        null,
        expectedActor,
      );

      expect(await resolver.deleteKanbanColumn('col1', mockSession)).toBe(true);
      expect(
        await resolver.moveKanbanColumn('col1', 2, mockSession),
      ).toEqual(col);
      expect(mockColumnsService.moveColumn).toHaveBeenCalledWith(
        'col1',
        2,
        expectedActor,
      );
    });
  });

  describe('field resolvers with core DataLoaders', () => {
    it('should return pre-fetched author directly without querying repo', async () => {
      const user = { id: 'u1', name: 'Alice' } as unknown as User;
      const ticket = {
        id: 't1',
        authorId: 'u1',
        author: user,
      } as unknown as KanbanTicket & { author?: User };

      expect(await resolver.author(ticket, { req: {} })).toEqual(user);
      expect(mockRepos.users.findById).not.toHaveBeenCalled();
    });

    it('should resolve and deduplicate author via core userByIdLoader', async () => {
      const alice = createUserEntity('u1', 'Alice');
      const bob = createUserEntity('u2', 'Bob');
      mockRepos.users.findById.mockImplementation(async (id: unknown) => {
        if (id === 'u1') return alice;
        if (id === 'u2') return bob;
        return null;
      });

      const context = { req: {} };
      const t1 = { id: 't1', authorId: 'u1' } as unknown as KanbanTicket;
      const t2 = { id: 't2', authorId: 'u1' } as unknown as KanbanTicket;
      const t3 = { id: 't3', authorId: 'u2' } as unknown as KanbanTicket;

      const [r1, r2, r3] = await Promise.all([
        resolver.author(t1, context),
        resolver.author(t2, context),
        resolver.author(t3, context),
      ]);

      expect(r1?.name).toBe('Alice');
      expect(r2?.name).toBe('Alice');
      expect(r3?.name).toBe('Bob');
      expect(mockRepos.users.findById).toHaveBeenCalledTimes(2);
    });

    it('should resolve commentCount and attachmentCount from _count or arrays', () => {
      expect(
        resolver.commentCount({
          _count: { comments: 4 },
        } as unknown as KanbanTicket & { _count?: { comments: number } }),
      ).toBe(4);
      expect(
        resolver.commentCount({
          comments: [{}, {}],
        } as unknown as KanbanTicket & { comments?: unknown[] }),
      ).toBe(2);
      expect(resolver.commentCount({} as unknown as KanbanTicket)).toBe(0);

      expect(
        resolver.attachmentCount({
          _count: { attachments: 3 },
        } as unknown as KanbanTicket & { _count?: { attachments: number } }),
      ).toBe(3);
      expect(
        resolver.attachmentCount({
          attachments: [{}],
        } as unknown as KanbanTicket & { attachments?: unknown[] }),
      ).toBe(1);
      expect(resolver.attachmentCount({} as unknown as KanbanTicket)).toBe(0);
    });

    it('should return pre-fetched assigneeIds and assignees directly', async () => {
      const user = { id: 'u2', name: 'Bob' } as unknown as User;
      const ticket = {
        id: 't1',
        assignees: [{ userId: 'u2', user }],
      } as unknown as Omit<KanbanTicket, 'assignees'> & {
        assignees?: { userId?: string; user?: User }[];
      };

      expect(await resolver.assigneeIds(ticket, { req: {} })).toEqual(['u2']);
      expect(await resolver.assignees(ticket, { req: {} })).toEqual([user]);
      expect(
        mockRepos.ticketCollaboration.findAssigneesByTicketIds,
      ).not.toHaveBeenCalled();
    });

    it('should batch assigneeIds and assignees via core assigneesByTicketIdLoader', async () => {
      const alice = createUserEntity('u1', 'Alice');
      const bob = createUserEntity('u2', 'Bob');
      const rows: TicketAssigneeWithUser[] = [
        { id: 'a1', ticketId: 't1', userId: 'u1', user: alice },
        { id: 'a2', ticketId: 't1', userId: 'u2', user: bob },
        { id: 'a3', ticketId: 't2', userId: 'u2', user: bob },
      ];
      mockRepos.ticketCollaboration.findAssigneesByTicketIds.mockResolvedValue(
        rows as never,
      );

      const context = { req: {} };
      const t1 = { id: 't1' } as unknown as Omit<KanbanTicket, 'assignees'>;
      const t2 = { id: 't2' } as unknown as Omit<KanbanTicket, 'assignees'>;
      const t3 = { id: 't3' } as unknown as Omit<KanbanTicket, 'assignees'>;

      const [ids1, ids2, ids3, users1, users2] = await Promise.all([
        resolver.assigneeIds(t1, context),
        resolver.assigneeIds(t2, context),
        resolver.assigneeIds(t3, context),
        resolver.assignees(t1, context),
        resolver.assignees(t2, context),
      ]);

      expect(ids1).toEqual(['u1', 'u2']);
      expect(ids2).toEqual(['u2']);
      expect(ids3).toEqual([]);
      expect(users1.map((u) => u.id)).toEqual(['u1', 'u2']);
      expect(users2.map((u) => u.id)).toEqual(['u2']);
      expect(
        mockRepos.ticketCollaboration.findAssigneesByTicketIds,
      ).toHaveBeenCalledTimes(1);
      expect(
        mockRepos.ticketCollaboration.findAssigneesByTicketIds,
      ).toHaveBeenCalledWith(['t1', 't2', 't3']);
    });
  });
});
