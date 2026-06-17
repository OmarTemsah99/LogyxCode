import { Test, TestingModule } from '@nestjs/testing';
import { KanbanService } from './kanban.service.js';
import { PrismaService } from '../prisma.service.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('./kanban-events.resolver.js', () => ({
  kanbanPubSub: { publish: jest.fn() },
}));

import { createPrismaMock } from '../test-utils/prisma.mock.js';

describe('KanbanService', () => {
  let service: KanbanService;
  let prisma: PrismaService;

  const mockPrisma = createPrismaMock();

  const mockUploadsService = { hardDeleteUpload: jest.fn() };
  const mockNotificationService = {
    createNotification: jest.fn(),
    createNotifications: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KanbanService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: UploadsService, useValue: mockUploadsService },
        { provide: NotificationService, useValue: mockNotificationService },
      ],
    }).compile();

    service = module.get<KanbanService>(KanbanService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findTicketsByProject', () => {
    it('should return tickets', async () => {
      const tickets = [{ id: 't1' }];
      (prisma.kanbanTicket.findMany as any).mockResolvedValue(tickets);

      const result = await service.findTicketsByProject('p1');
      expect(result).toEqual(tickets);
    });
  });

  describe('findTicketById', () => {
    it('should return a ticket by id', async () => {
      const ticket = { id: 't1', title: 'Test Ticket' };
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue(ticket);

      const result = await service.findTicketById('t1');
      expect(result).toEqual(ticket);
    });
  });

  describe('createTicket', () => {
    it('should calculate position and create a ticket', async () => {
      (prisma.kanbanColumn.findMany as any).mockResolvedValue([
        { id: 'col_todo', name: 'Todo' },
      ]);
      (prisma.kanbanTicket.aggregate as any).mockResolvedValue({
        _max: { position: 5 },
      });
      const ticket = {
        id: 't1',
        title: 'New',
        projectId: 'p1',
        authorId: 'u1',
        assignees: [],
        watchers: [],
      };
      (prisma.kanbanTicket.create as any).mockResolvedValue(ticket);
      (prisma.user.findUnique as any).mockResolvedValue({ name: 'User' });
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue(ticket);

      const result = await service.createTicket({
        title: 'New',
        projectId: 'p1',
        authorId: 'u1',
      });
      expect(result).toEqual(ticket);
      expect(prisma.kanbanTicket.aggregate).toHaveBeenCalled();
      expect(prisma.kanbanTicket.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ position: 6, status: 'col_todo' }),
        }),
      );
    });
  });

  describe('updateTicket', () => {
    it('should update assignees via nested mutation if provided, and update ticket', async () => {
      const ticket = {
        id: 't1',
        title: 'Updated',
        assignees: [],
        watchers: [],
      };
      (prisma.kanbanTicket.update as any).mockResolvedValue(ticket);
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue(ticket);

      const result = await service.updateTicket(
        't1',
        { title: 'Updated', assigneeIds: ['u2'] },
        'u1',
      );
      expect(result).toEqual(ticket);
      expect(prisma.kanbanTicket.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 't1' },
          data: expect.objectContaining({
            assignees: {
              deleteMany: {},
              create: [{ userId: 'u2' }],
            },
          }),
        }),
      );
    });
  });

  describe('moveTicket', () => {
    it('should update position and status', async () => {
      const ticket = {
        id: 't1',
        status: 'col_inp',
        assignees: [],
        watchers: [],
      };
      (prisma.kanbanColumn.findUnique as any).mockResolvedValue({
        id: 'col_inp',
        name: 'In Progress',
      });
      (prisma.kanbanTicket.update as any).mockResolvedValue(ticket);
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue(ticket);

      const result = await service.moveTicket('t1', 'col_inp', 2, 'u1');
      expect(result).toEqual(ticket);
      expect(prisma.kanbanTicket.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: 'col_inp', position: 2, completedAt: null },
        }),
      );
    });
  });

  describe('deleteTicket', () => {
    it('should delete ticket', async () => {
      await service.deleteTicket('t1');
      expect(prisma.kanbanTicket.delete).toHaveBeenCalledWith({
        where: { id: 't1' },
      });
    });
  });

  describe('comments', () => {
    it('should add comment', async () => {
      const comment = { id: 'c1' };
      (prisma.ticketComment.create as any).mockResolvedValue(comment);
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue({
        id: 't1',
        assignees: [],
        watchers: [],
      });

      const result = await service.addComment('t1', 'u1', 'Hello');
      expect(result).toEqual(comment);
    });

    it('should delete comment', async () => {
      await service.deleteComment('c1');
      expect(prisma.ticketComment.delete).toHaveBeenCalledWith({
        where: { id: 'c1' },
      });
    });
  });

  describe('links and attachments', () => {
    it('should add and remove attachment', async () => {
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue({
        id: 't1',
        assignees: [],
        watchers: [],
      });
      await service.addAttachment('t1', 'u1', 'u1');
      expect(prisma.ticketAttachment.create).toHaveBeenCalled();

      await service.removeAttachment('t1', 'u1', 'u1');
      expect(prisma.ticketAttachment.delete).toHaveBeenCalled();
      expect(mockUploadsService.hardDeleteUpload).toHaveBeenCalled();
    });
  });

  describe('linkDocument', () => {
    it('should link a document', async () => {
      (prisma.ticketDocumentLink.create as any).mockResolvedValue({
        ticketId: 't1',
        documentId: 'd1',
      });
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue({
        id: 't1',
        projectId: 'p1',
        assignees: [],
        watchers: [],
      });

      await service.linkDocument('t1', 'd1', 'u1');
      expect(prisma.ticketDocumentLink.create).toHaveBeenCalled();
    });
  });

  describe('unlinkDocument', () => {
    it('should unlink a document', async () => {
      (prisma.ticketDocumentLink.delete as any).mockResolvedValue({
        ticketId: 't1',
        documentId: 'd1',
      });
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue({
        id: 't1',
        projectId: 'p1',
        assignees: [],
        watchers: [],
      });

      await service.unlinkDocument('t1', 'd1', 'u1');
      expect(prisma.ticketDocumentLink.delete).toHaveBeenCalled();
    });
  });

  describe('linkFokera', () => {
    it('should link a fokera', async () => {
      (prisma.ticketFokeraLink.create as any).mockResolvedValue({
        ticketId: 't1',
        fokeraId: 'f1',
      });
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue({
        id: 't1',
        projectId: 'p1',
        assignees: [],
        watchers: [],
      });

      await service.linkFokera('t1', 'f1', 'u1');
      expect(prisma.ticketFokeraLink.create).toHaveBeenCalled();
    });
  });

  describe('unlinkFokera', () => {
    it('should unlink a fokera', async () => {
      (prisma.ticketFokeraLink.delete as any).mockResolvedValue({
        ticketId: 't1',
        fokeraId: 'f1',
      });
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue({
        id: 't1',
        projectId: 'p1',
        assignees: [],
        watchers: [],
      });

      await service.unlinkFokera('t1', 'f1', 'u1');
      expect(prisma.ticketFokeraLink.delete).toHaveBeenCalled();
    });
  });

  describe('toggleWatcher', () => {
    it('should add watcher if not exists', async () => {
      (prisma.ticketWatcher.findFirst as any).mockResolvedValue(null);
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue({
        id: 't1',
        assignees: [],
        watchers: [],
      });
      const res = await service.toggleWatcher('t1', 'u1');
      expect(res).toBe(true);
      expect(prisma.ticketWatcher.create).toHaveBeenCalled();
    });

    it('should remove watcher if exists', async () => {
      (prisma.ticketWatcher.findFirst as any).mockResolvedValue({ id: 'w1' });
      const res = await service.toggleWatcher('t1', 'u1');
      expect(res).toBe(false);
      expect(prisma.ticketWatcher.delete).toHaveBeenCalledWith({
        where: { id: 'w1' },
      });
    });
  });

  describe('columns CRUD', () => {
    describe('findColumnsByProject', () => {
      it('should return existing columns if they exist', async () => {
        const cols = [{ id: 'col1', name: 'Custom' }];
        (prisma.kanbanColumn.findMany as any).mockResolvedValue(cols);

        const res = await service.findColumnsByProject('p1');
        expect(res).toEqual(cols);
        expect(prisma.kanbanColumn.findMany).toHaveBeenCalledWith({
          where: { projectId: 'p1' },
          orderBy: { position: 'asc' },
        });
      });

      it('should initialize 4 default columns if none exist', async () => {
        (prisma.kanbanColumn.findMany as any)
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([
            { id: 'col_todo_p1', name: 'Todo', projectId: 'p1', position: 0 },
            {
              id: 'col_inp_p1',
              name: 'In Progress',
              projectId: 'p1',
              position: 1,
            },
            {
              id: 'col_rev_p1',
              name: 'In Review',
              projectId: 'p1',
              position: 2,
            },
            {
              id: 'col_cmp_p1',
              name: 'Completed',
              projectId: 'p1',
              position: 3,
            },
          ]);

        (prisma.$transaction as any).mockResolvedValue([]);

        const res = await service.findColumnsByProject('p1');
        expect(res.length).toBe(4);
        expect(res[0].name).toBe('Todo');
        expect(prisma.kanbanColumn.create).toHaveBeenCalledTimes(4);
      });
    });

    describe('deleteColumn', () => {
      it('should delete columns successfully', async () => {
        (prisma.kanbanColumn.delete as any).mockResolvedValue({
          id: 'col1',
        });

        const res = await service.deleteColumn('col1');
        expect(res).toBe(true);
        expect(prisma.kanbanColumn.delete).toHaveBeenCalledWith({
          where: { id: 'col1' },
        });
      });
    });

    describe('updateColumn', () => {
      it('should update columns name and color successfully', async () => {
        (prisma.kanbanColumn.update as any).mockResolvedValue({
          id: 'col1',
          name: 'New Name',
          color: '#3b82f6',
        });

        const res = await service.updateColumn('col1', 'New Name', '#3b82f6');
        expect(res.name).toBe('New Name');
        expect(res.color).toBe('#3b82f6');
        expect(prisma.kanbanColumn.update).toHaveBeenCalledWith({
          where: { id: 'col1' },
          data: { name: 'New Name', color: '#3b82f6' },
        });
      });
    });
  });
});
