import { Test, TestingModule } from '@nestjs/testing';
import { KanbanService } from './kanban.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('./kanban-events.resolver.js', () => ({
  kanbanPubSub: { publish: jest.fn() },
}));

import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('KanbanService', () => {
  let service: KanbanService;
  let mockPrisma8: any;

  const mockUploadsService = { hardDeleteUpload: jest.fn() };
  const mockNotificationService = {
    createNotification: jest.fn(),
    createNotifications: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KanbanService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
        { provide: UploadsService, useValue: mockUploadsService },
        { provide: NotificationService, useValue: mockNotificationService },
      ],
    }).compile();

    service = module.get<KanbanService>(KanbanService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findTicketsByProject', () => {
    it('should return tickets', async () => {
      const tickets = [{ id: 't1' }];
      mockPrisma8.orm.public.KanbanTicket.all.mockResolvedValue(tickets);

      const result = await service.findTicketsByProject('p1');
      expect(result).toEqual(tickets);
    });

    it('should purge expired completed tickets older than 3 days on board load', async () => {
      const fourDaysAgo = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000);
      const oneDayAgo = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000);
      const tickets = [
        {
          id: 'expired_done',
          status: 'col_cmp_p1',
          completedAt: fourDaysAgo,
          updatedAt: fourDaysAgo,
        },
        {
          id: 'recent_done',
          status: 'col_cmp_p1',
          completedAt: oneDayAgo,
          updatedAt: oneDayAgo,
        },
      ];
      mockPrisma8.orm.public.KanbanTicket.all.mockResolvedValue(tickets);
      mockPrisma8.orm.public.KanbanTicket.deleteAll.mockResolvedValue({
        count: 1,
      });

      const result = await service.findTicketsByProject('p1');
      expect(
        mockPrisma8.orm.public.KanbanTicket.deleteAll,
      ).toHaveBeenCalledTimes(1);
      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe('recent_done');
    });
  });

  describe('findTicketById', () => {
    it('should return a ticket by id', async () => {
      const ticket = { id: 't1', title: 'Test Ticket' };
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue(ticket);

      const result = await service.findTicketById('t1');
      expect(result).toEqual(ticket);
    });
  });

  describe('createTicket', () => {
    it('should calculate position and create a ticket', async () => {
      mockPrisma8.orm.public.KanbanColumn.all.mockResolvedValue([
        { id: 'col_todo', name: 'Todo' },
      ]);
      mockPrisma8.orm.public.KanbanColumn.first.mockResolvedValue({
        id: 'col_todo',
        name: 'Todo',
      });
      mockPrisma8.orm.public.KanbanTicket.aggregate.mockResolvedValue({
        maxPosition: 5,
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
      mockPrisma8.orm.public.KanbanTicket.create.mockResolvedValue(ticket);
      mockPrisma8.orm.public.User.first.mockResolvedValue({ name: 'User' });
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue(ticket);

      const result = await service.createTicket({
        title: 'New',
        projectId: 'p1',
        authorId: 'u1',
      });
      expect(result).toEqual(ticket);
      expect(mockPrisma8.orm.public.KanbanTicket.aggregate).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.KanbanTicket.create).toHaveBeenCalledWith(
        expect.objectContaining({ position: 6, status: 'col_todo' }),
      );
    });
  });

  describe('updateTicket', () => {
    it('should update assignees via TicketAssignee if provided, and update ticket', async () => {
      const ticket = {
        id: 't1',
        title: 'Updated',
        assignees: [],
        watchers: [],
      };
      mockPrisma8.orm.public.KanbanTicket.updateFirst.mockResolvedValue(ticket);
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue(ticket);
      mockPrisma8.orm.public.TicketAssignee.deleteAll.mockResolvedValue({});
      mockPrisma8.orm.public.TicketAssignee.createAll.mockResolvedValue({});

      const result = await service.updateTicket(
        't1',
        { title: 'Updated', assigneeIds: ['u2'] },
        'u1',
      );
      expect(result).toEqual(ticket);
      expect(mockPrisma8.orm.public.KanbanTicket.where).toHaveBeenCalledWith({ id: 't1' });
      expect(mockPrisma8.orm.public.KanbanTicket.updateFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Updated',
        }),
      );
      expect(mockPrisma8.orm.public.TicketAssignee.where).toHaveBeenCalledWith({
        ticketId: 't1',
      });
      expect(mockPrisma8.orm.public.TicketAssignee.deleteAll).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.TicketAssignee.createAll).toHaveBeenCalledWith([
        { ticketId: 't1', userId: 'u2' },
      ]);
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
      mockPrisma8.orm.public.KanbanColumn.first.mockResolvedValue({
        id: 'col_inp',
        name: 'In Progress',
      });
      mockPrisma8.orm.public.KanbanTicket.updateFirst.mockResolvedValue(ticket);
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue(ticket);

      const result = await service.moveTicket('t1', 'col_inp', 2, 'u1');
      expect(result).toEqual(ticket);
      expect(mockPrisma8.orm.public.KanbanTicket.where).toHaveBeenCalledWith({ id: 't1' });
      expect(mockPrisma8.orm.public.KanbanTicket.updateFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'col_inp',
          position: 2,
          completedAt: null,
        }),
      );
    });
  });

  describe('deleteTicket', () => {
    it('should delete ticket', async () => {
      await service.deleteTicket('t1');
      expect(mockPrisma8.orm.public.KanbanTicket.where).toHaveBeenCalledWith({
        id: 't1',
      });
      expect(mockPrisma8.orm.public.KanbanTicket.deleteFirst).toHaveBeenCalled();
    });
  });

  describe('comments', () => {
    it('should add comment', async () => {
      const comment = { id: 'c1' };
      mockPrisma8.orm.public.TicketComment.create.mockResolvedValue(comment);
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue({
        id: 't1',
        assignees: [],
        watchers: [],
      });

      const result = await service.addComment('t1', 'u1', 'Hello');
      expect(result).toEqual(comment);
      expect(mockPrisma8.orm.public.TicketComment.create).toHaveBeenCalledWith({
        ticketId: 't1',
        authorId: 'u1',
        content: 'Hello',
      });
    });

    it('should delete comment', async () => {
      await service.deleteComment('c1');
      expect(mockPrisma8.orm.public.TicketComment.where).toHaveBeenCalledWith({
        id: 'c1',
      });
      expect(mockPrisma8.orm.public.TicketComment.deleteFirst).toHaveBeenCalled();
    });
  });

  describe('links and attachments', () => {
    it('should add and remove attachment', async () => {
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue({
        id: 't1',
        assignees: [],
        watchers: [],
      });
      await service.addAttachment('t1', 'u1', 'u1');
      expect(mockPrisma8.orm.public.TicketAttachment.create).toHaveBeenCalledWith({
        ticketId: 't1',
        uploadId: 'u1',
      });

      await service.removeAttachment('t1', 'u1', 'u1');
      expect(mockPrisma8.orm.public.TicketAttachment.where).toHaveBeenCalledWith({
        ticketId: 't1',
        uploadId: 'u1',
      });
      expect(mockPrisma8.orm.public.TicketAttachment.deleteFirst).toHaveBeenCalled();
      expect(mockUploadsService.hardDeleteUpload).toHaveBeenCalled();
    });
  });

  describe('linkDocument', () => {
    it('should link a document', async () => {
      mockPrisma8.orm.public.TicketDocumentLink.create.mockResolvedValue({
        ticketId: 't1',
        documentId: 'd1',
      });
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue({
        id: 't1',
        projectId: 'p1',
        assignees: [],
        watchers: [],
      });

      await service.linkDocument('t1', 'd1', 'u1');
      expect(mockPrisma8.orm.public.TicketDocumentLink.create).toHaveBeenCalledWith({
        ticketId: 't1',
        documentId: 'd1',
      });
    });
  });

  describe('unlinkDocument', () => {
    it('should unlink a document', async () => {
      mockPrisma8.orm.public.TicketDocumentLink.deleteFirst.mockResolvedValue({
        ticketId: 't1',
        documentId: 'd1',
      });
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue({
        id: 't1',
        projectId: 'p1',
        assignees: [],
        watchers: [],
      });

      await service.unlinkDocument('t1', 'd1', 'u1');
      expect(mockPrisma8.orm.public.TicketDocumentLink.where).toHaveBeenCalledWith({
        ticketId: 't1',
        documentId: 'd1',
      });
      expect(mockPrisma8.orm.public.TicketDocumentLink.deleteFirst).toHaveBeenCalled();
    });
  });

  describe('linkFokera', () => {
    it('should link a fokera', async () => {
      mockPrisma8.orm.public.TicketFokeraLink.create.mockResolvedValue({
        ticketId: 't1',
        fokeraId: 'f1',
      });
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue({
        id: 't1',
        projectId: 'p1',
        assignees: [],
        watchers: [],
      });

      await service.linkFokera('t1', 'f1', 'u1');
      expect(mockPrisma8.orm.public.TicketFokeraLink.create).toHaveBeenCalledWith({
        ticketId: 't1',
        fokeraId: 'f1',
      });
    });
  });

  describe('unlinkFokera', () => {
    it('should unlink a fokera', async () => {
      mockPrisma8.orm.public.TicketFokeraLink.deleteFirst.mockResolvedValue({
        ticketId: 't1',
        fokeraId: 'f1',
      });
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue({
        id: 't1',
        projectId: 'p1',
        assignees: [],
        watchers: [],
      });

      await service.unlinkFokera('t1', 'f1', 'u1');
      expect(mockPrisma8.orm.public.TicketFokeraLink.where).toHaveBeenCalledWith({
        ticketId: 't1',
        fokeraId: 'f1',
      });
      expect(mockPrisma8.orm.public.TicketFokeraLink.deleteFirst).toHaveBeenCalled();
    });
  });

  describe('toggleWatcher', () => {
    it('should add watcher if not exists', async () => {
      mockPrisma8.orm.public.TicketWatcher.first.mockResolvedValue(null);
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue({
        id: 't1',
        assignees: [],
        watchers: [],
      });
      const res = await service.toggleWatcher('t1', 'u1');
      expect(res).toBe(true);
      expect(mockPrisma8.orm.public.TicketWatcher.create).toHaveBeenCalledWith({
        ticketId: 't1',
        userId: 'u1',
      });
    });

    it('should remove watcher if exists', async () => {
      mockPrisma8.orm.public.TicketWatcher.first.mockResolvedValue({ id: 'w1' });
      const res = await service.toggleWatcher('t1', 'u1');
      expect(res).toBe(false);
      expect(mockPrisma8.orm.public.TicketWatcher.where).toHaveBeenCalledWith({
        id: 'w1',
      });
      expect(mockPrisma8.orm.public.TicketWatcher.deleteFirst).toHaveBeenCalled();
    });
  });

  describe('columns CRUD', () => {
    describe('findColumnsByProject', () => {
      it('should return existing columns if they exist', async () => {
        const cols = [{ id: 'col1', name: 'Custom' }];
        mockPrisma8.orm.public.KanbanColumn.all.mockResolvedValue(cols);

        const res = await service.findColumnsByProject('p1');
        expect(res).toEqual(cols);
        expect(mockPrisma8.orm.public.KanbanColumn.where).toHaveBeenCalledWith({
          projectId: 'p1',
        });
        expect(mockPrisma8.orm.public.KanbanColumn.all).toHaveBeenCalled();
      });

      it('should initialize 4 default columns if none exist', async () => {
        mockPrisma8.orm.public.KanbanColumn.all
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

        const res = await service.findColumnsByProject('p1');
        expect(res.length).toBe(4);
        expect(res[0].name).toBe('Todo');
        expect(mockPrisma8.orm.public.KanbanColumn.create).toHaveBeenCalledTimes(4);
      });
    });

    describe('deleteColumn', () => {
      it('should delete columns successfully', async () => {
        mockPrisma8.orm.public.KanbanColumn.deleteFirst.mockResolvedValue({
          id: 'col1',
        });

        const res = await service.deleteColumn('col1');
        expect(res).toBe(true);
        expect(mockPrisma8.orm.public.KanbanColumn.where).toHaveBeenCalledWith({
          id: 'col1',
        });
        expect(mockPrisma8.orm.public.KanbanColumn.deleteFirst).toHaveBeenCalled();
      });
    });

    describe('updateColumn', () => {
      it('should update columns name and color successfully', async () => {
        mockPrisma8.orm.public.KanbanColumn.updateFirst.mockResolvedValue({
          id: 'col1',
          name: 'New Name',
          color: '#3b82f6',
        });

        const res = await service.updateColumn('col1', 'New Name', '#3b82f6');
        expect(res.name).toBe('New Name');
        expect(res.color).toBe('#3b82f6');
        expect(mockPrisma8.orm.public.KanbanColumn.where).toHaveBeenCalledWith({
          id: 'col1',
        });
        expect(mockPrisma8.orm.public.KanbanColumn.updateFirst).toHaveBeenCalledWith({
          name: 'New Name',
          color: '#3b82f6',
        });
      });
    });
  });
});
