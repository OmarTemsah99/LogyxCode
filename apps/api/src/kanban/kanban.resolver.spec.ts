import { Test, TestingModule } from '@nestjs/testing';
import { KanbanResolver } from './kanban.resolver.js';
import { KanbanService } from './kanban.service.js';
import { PrismaService } from '../prisma.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  UserSession,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { GraphQLError } from 'graphql';
import { DataloaderService } from '../dataloader/dataloader.service.js';

describe('KanbanResolver', () => {
  let resolver: KanbanResolver;
  let service: KanbanService;
  let prisma: PrismaService;

  const mockKanbanService = {
    findTicketsByProject: jest.fn(),
    findTicketById: jest.fn(),
    createTicket: jest.fn(),
    updateTicket: jest.fn(),
    moveTicket: jest.fn(),
    deleteTicket: jest.fn(),
    addComment: jest.fn(),
    deleteComment: jest.fn(),
    linkDocument: jest.fn(),
    unlinkDocument: jest.fn(),
    linkFokera: jest.fn(),
    unlinkFokera: jest.fn(),
    addAttachment: jest.fn(),
    removeAttachment: jest.fn(),
    toggleWatcher: jest.fn(),
    findColumnsByProject: jest.fn(),
    createColumn: jest.fn(),
    updateColumn: jest.fn(),
    deleteColumn: jest.fn(),
    moveColumn: jest.fn(),
  };

  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = {
      project: { findUnique: jest.fn() },
      member: { findFirst: jest.fn() },
      kanbanTicket: { findUnique: jest.fn() },
      ticketComment: { findUnique: jest.fn() },
      document: { findUnique: jest.fn() },
      fokera: { findUnique: jest.fn() },
      upload: { findUnique: jest.fn() },
      kanbanColumn: { findUnique: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KanbanResolver,
        { provide: KanbanService, useValue: mockKanbanService },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
        {
          provide: DataloaderService,
          useValue: {
            createAssigneesByTicketIdLoader: jest.fn(() => ({
              load: jest.fn<any>().mockResolvedValue([]),
            })),
          },
        },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<KanbanResolver>(KanbanResolver);
    service = module.get<KanbanService>(KanbanService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  const setupAssertCanAccessProject = (hasAccess = true) => {
    (prisma.project.findUnique as any).mockResolvedValue({
      id: 'p1',
      organizationId: 'org1',
    });
    (prisma.member.findFirst as any).mockResolvedValue(
      hasAccess ? { id: 'm1' } : null,
    );
  };

  const setupAssertCanAccessTicket = (hasAccess = true) => {
    (prisma.kanbanTicket.findUnique as any).mockResolvedValue({
      id: 't1',
      projectId: 'p1',
    });
    setupAssertCanAccessProject(hasAccess);
    mockPrisma.document.findUnique.mockResolvedValue({
      project: { organizationId: 'org1' },
    });
    mockPrisma.fokera.findUnique.mockResolvedValue({
      thoughtsBoard: { type: 'TEAM', project: { organizationId: 'org1' } },
    });
    mockPrisma.upload.findUnique.mockResolvedValue({ uploadedBy: 'u1' });
  };

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('findTickets', () => {
    it('should return tickets if user has access', async () => {
      setupAssertCanAccessProject();
      const tickets = [{ id: 't1' }];
      (service.findTicketsByProject as any).mockResolvedValue(tickets);

      const result = await resolver.findTickets('p1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toEqual(tickets);
      expect(service.findTicketsByProject).toHaveBeenCalledWith(
        'p1',
        expect.any(Object),
      );
    });

    it('should throw an error if user does not have access', async () => {
      setupAssertCanAccessProject(false);
      await expect(
        resolver.findTickets('p1', {
          user: { id: 'u1' },
        } as unknown as UserSession),
      ).rejects.toThrow(GraphQLError);
    });
  });

  describe('findTicket', () => {
    it('should return ticket if user has access', async () => {
      setupAssertCanAccessTicket();
      const ticket = { id: 't1' };
      (service.findTicketById as any).mockResolvedValue(ticket);

      const result = await resolver.findTicket('t1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toEqual(ticket);
      expect(service.findTicketById).toHaveBeenCalledWith('t1');
    });
  });

  describe('createKanbanTicket', () => {
    it('should create ticket if user has access', async () => {
      setupAssertCanAccessProject();
      const input = { projectId: 'p1', title: 'Test Ticket' };
      const createdTicket = { id: 't1', ...input };
      (service.createTicket as any).mockResolvedValue(createdTicket);

      const result = await resolver.createKanbanTicket(input, {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toEqual(createdTicket);
      expect(service.createTicket).toHaveBeenCalledWith({
        ...input,
        authorId: 'u1',
      });
    });
  });

  describe('updateKanbanTicket', () => {
    it('should update ticket if user has access', async () => {
      setupAssertCanAccessTicket();
      const input = { id: 't1', title: 'Updated Ticket' };
      const updatedTicket = { ...input };
      (service.updateTicket as any).mockResolvedValue(updatedTicket);

      const result = await resolver.updateKanbanTicket(input, {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toEqual(updatedTicket);
      expect(service.updateTicket).toHaveBeenCalledWith(
        't1',
        { title: 'Updated Ticket' },
        'u1',
      );
    });
  });

  describe('moveKanbanTicket', () => {
    it('should move ticket if user has access', async () => {
      setupAssertCanAccessTicket();
      const input = { id: 't1', status: 'IN_PROGRESS' as any, position: 2 };
      const movedTicket = { ...input };
      (service.moveTicket as any).mockResolvedValue(movedTicket);

      const result = await resolver.moveKanbanTicket(input, {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toEqual(movedTicket);
      expect(service.moveTicket).toHaveBeenCalledWith(
        't1',
        'IN_PROGRESS',
        2,
        'u1',
      );
    });
  });

  describe('deleteKanbanTicket', () => {
    it('should delete ticket if user has access', async () => {
      setupAssertCanAccessTicket();
      (service.deleteTicket as any).mockResolvedValue(true);

      const result = await resolver.deleteKanbanTicket('t1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toBe(true);
      expect(service.deleteTicket).toHaveBeenCalledWith('t1');
    });
  });

  describe('addTicketComment', () => {
    it('should add comment if user has access', async () => {
      setupAssertCanAccessTicket();
      const input = { ticketId: 't1', content: 'New comment' };
      const comment = { id: 'c1', ...input };
      (service.addComment as any).mockResolvedValue(comment);

      const result = await resolver.addTicketComment(input, {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toEqual(comment);
      expect(service.addComment).toHaveBeenCalledWith(
        't1',
        'u1',
        'New comment',
      );
    });
  });

  describe('deleteTicketComment', () => {
    it('should delete comment if user has access', async () => {
      (prisma.ticketComment.findUnique as any).mockResolvedValue({
        id: 'c1',
        ticketId: 't1',
      });
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue({
        id: 't1',
        projectId: 'p1',
      });
      (prisma.project.findUnique as any).mockResolvedValue({
        id: 'p1',
        organizationId: 'org1',
      });
      (prisma.member.findFirst as any).mockResolvedValue({ id: 'm1' });

      (service.deleteComment as any).mockResolvedValue(true);

      const result = await resolver.deleteTicketComment('c1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toBe(true);
      expect(service.deleteComment).toHaveBeenCalledWith('c1');
    });
  });

  describe('linkDocumentToTicket', () => {
    it('should link document if user has access', async () => {
      setupAssertCanAccessTicket();
      (service.linkDocument as any).mockResolvedValue(true);

      const result = await resolver.linkDocumentToTicket('t1', 'd1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toBe(true);
      expect(service.linkDocument).toHaveBeenCalledWith('t1', 'd1', 'u1');
    });
  });

  describe('unlinkDocumentFromTicket', () => {
    it('should unlink document if user has access', async () => {
      setupAssertCanAccessTicket();
      (service.unlinkDocument as any).mockResolvedValue(true);

      const result = await resolver.unlinkDocumentFromTicket('t1', 'd1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toBe(true);
      expect(service.unlinkDocument).toHaveBeenCalledWith('t1', 'd1', 'u1');
    });
  });

  describe('linkFokeraToTicket', () => {
    it('should link fokera if user has access', async () => {
      setupAssertCanAccessTicket();
      (service.linkFokera as any).mockResolvedValue(true);

      const result = await resolver.linkFokeraToTicket('t1', 'f1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toBe(true);
      expect(service.linkFokera).toHaveBeenCalledWith('t1', 'f1', 'u1');
    });
  });

  describe('unlinkFokeraFromTicket', () => {
    it('should unlink fokera if user has access', async () => {
      setupAssertCanAccessTicket();
      (service.unlinkFokera as any).mockResolvedValue(true);

      const result = await resolver.unlinkFokeraFromTicket('t1', 'f1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toBe(true);
      expect(service.unlinkFokera).toHaveBeenCalledWith('t1', 'f1', 'u1');
    });
  });

  describe('addTicketAttachment', () => {
    it('should add attachment if user has access', async () => {
      setupAssertCanAccessTicket();
      (service.addAttachment as any).mockResolvedValue(true);

      const result = await resolver.addTicketAttachment('t1', 'a1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toBe(true);
      expect(service.addAttachment).toHaveBeenCalledWith('t1', 'a1', 'u1');
    });
  });

  describe('removeTicketAttachment', () => {
    it('should remove attachment if user has access', async () => {
      setupAssertCanAccessTicket();
      (service.removeAttachment as any).mockResolvedValue(true);

      const result = await resolver.removeTicketAttachment('t1', 'a1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toBe(true);
      expect(service.removeAttachment).toHaveBeenCalledWith('t1', 'a1', 'u1');
    });
  });

  describe('toggleTicketWatcher', () => {
    it('should toggle watcher if user has access', async () => {
      setupAssertCanAccessTicket();
      (service.toggleWatcher as any).mockResolvedValue(true);

      const result = await resolver.toggleTicketWatcher('t1', 'u1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toBe(true);
      expect(service.toggleWatcher).toHaveBeenCalledWith('t1', 'u1');
    });
  });

  describe('columns query & mutations', () => {
    describe('kanbanColumns', () => {
      it('should return project columns if user has access', async () => {
        setupAssertCanAccessProject();
        const cols = [{ id: 'col1', name: 'Todo' }];
        (service.findColumnsByProject as any).mockResolvedValue(cols);

        const result = await resolver.findColumns('p1', {
          user: { id: 'u1' },
        } as unknown as UserSession);
        expect(result).toEqual(cols);
        expect(service.findColumnsByProject).toHaveBeenCalledWith('p1');
      });
    });

    describe('createKanbanColumn', () => {
      it('should create a column if user has access', async () => {
        setupAssertCanAccessProject();
        const col = { id: 'col1', name: 'Todo', projectId: 'p1' };
        (service.createColumn as any).mockResolvedValue(col);

        const result = await resolver.createKanbanColumn('Todo', 'p1', {
          user: { id: 'u1' },
        } as unknown as UserSession);
        expect(result).toEqual(col);
        expect(service.createColumn).toHaveBeenCalledWith('p1', 'Todo');
      });
    });

    describe('updateKanbanColumn', () => {
      it('should update column if user has access', async () => {
        (prisma.kanbanColumn.findUnique as any).mockResolvedValue({
          id: 'col1',
          projectId: 'p1',
        });
        setupAssertCanAccessProject();
        const col = { id: 'col1', name: 'New Name' };
        (service.updateColumn as any).mockResolvedValue(col);

        const result = await resolver.updateKanbanColumn(
          'col1',
          'New Name',
          null,
          {
            user: { id: 'u1' },
          } as unknown as UserSession,
        );
        expect(result).toEqual(col);
        expect(service.updateColumn).toHaveBeenCalledWith(
          'col1',
          'New Name',
          null,
        );
      });
    });

    describe('deleteKanbanColumn', () => {
      it('should delete column if user has access', async () => {
        (prisma.kanbanColumn.findUnique as any).mockResolvedValue({
          id: 'col1',
          projectId: 'p1',
        });
        setupAssertCanAccessProject();
        (service.deleteColumn as any).mockResolvedValue(true);

        const result = await resolver.deleteKanbanColumn('col1', {
          user: { id: 'u1' },
        } as unknown as UserSession);
        expect(result).toBe(true);
        expect(service.deleteColumn).toHaveBeenCalledWith('col1');
      });
    });

    describe('moveKanbanColumn', () => {
      it('should move column if user has access', async () => {
        (prisma.kanbanColumn.findUnique as any).mockResolvedValue({
          id: 'col1',
          projectId: 'p1',
        });
        setupAssertCanAccessProject();
        const col = { id: 'col1', position: 2 };
        (service.moveColumn as any).mockResolvedValue(col);

        const result = await resolver.moveKanbanColumn('col1', 2, {
          user: { id: 'u1' },
        } as unknown as UserSession);
        expect(result).toEqual(col);
        expect(service.moveColumn).toHaveBeenCalledWith('col1', 2);
      });
    });
  });
});
