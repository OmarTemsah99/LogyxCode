import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { GraphQLError } from 'graphql';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  type ActorContext,
  type LogyxKernel,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { KanbanColumnsService } from './kanban-columns.service.js';
import { KanbanRelationsService } from './kanban-relations.service.js';
import { KanbanService } from './kanban.service.js';

describe('Kanban services', () => {
  let kanbanService: KanbanService;
  let columnsService: KanbanColumnsService;
  let relationsService: KanbanRelationsService;
  let mockKernel: {
    executeQuery: jest.Mock;
    executeCommand: jest.Mock;
  };

  const actor: ActorContext = {
    userId: 'u1',
    name: 'User One',
    email: 'u1@example.com',
    emailVerified: true,
    activeOrganizationId: 'org-1',
    mode: 'cloud',
    readOnly: false,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockKernel = {
      executeQuery: jest.fn(),
      executeCommand: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KanbanService,
        KanbanColumnsService,
        KanbanRelationsService,
        {
          provide: LOGYX_KERNEL,
          useValue: mockKernel as unknown as LogyxKernel,
        },
      ],
    }).compile();

    kanbanService = module.get<KanbanService>(KanbanService);
    columnsService = module.get<KanbanColumnsService>(KanbanColumnsService);
    relationsService = module.get<KanbanRelationsService>(
      KanbanRelationsService,
    );
  });

  describe('KanbanService', () => {
    it('should be defined', () => {
      expect(kanbanService).toBeDefined();
    });

    describe('isCompletedTicketExpired', () => {
      it('should delegate expiry calculation to @logyx/core', () => {
        const now = new Date('2026-06-10T12:00:00.000Z');
        expect(
          kanbanService.isCompletedTicketExpired(
            { completedAt: new Date('2026-06-06T11:00:00.000Z') },
            now,
          ),
        ).toBe(true);
        expect(
          kanbanService.isCompletedTicketExpired(
            { completedAt: new Date('2026-06-09T11:00:00.000Z') },
            now,
          ),
        ).toBe(false);
        expect(kanbanService.isCompletedTicketExpired({}, now)).toBe(false);
      });
    });

    describe('findTicketsByProject', () => {
      it('should default to full list options when options are omitted', async () => {
        const tickets = [{ id: 't1' }];
        mockKernel.executeQuery.mockResolvedValue(tickets as never);

        const result = await kanbanService.findTicketsByProject(
          'p1',
          undefined,
          actor,
        );
        expect(result).toEqual(tickets);
        expect(mockKernel.executeQuery).toHaveBeenCalledWith(
          'kanban.listTickets',
          {
            projectId: 'p1',
            includeDescription: true,
            includeAuthor: true,
            includeAssignees: true,
            includeCounts: false,
          },
          actor,
        );
      });

      it('should forward ListProjectTicketsOptions directly', async () => {
        mockKernel.executeQuery.mockResolvedValue([] as never);

        await kanbanService.findTicketsByProject(
          'p1',
          {
            includeDescription: false,
            includeAuthor: true,
            includeAssignees: false,
            includeCounts: true,
          },
          actor,
        );
        expect(mockKernel.executeQuery).toHaveBeenCalledWith(
          'kanban.listTickets',
          {
            projectId: 'p1',
            includeDescription: false,
            includeAuthor: true,
            includeAssignees: false,
            includeCounts: true,
          },
          actor,
        );

        await kanbanService.findTicketsByProject('p1', {
          includeDescription: true,
        });
        expect(mockKernel.executeQuery).toHaveBeenLastCalledWith(
          'kanban.listTickets',
          { projectId: 'p1', includeDescription: true },
          null,
        );
      });

      it('should normalize legacy select-object shapes', async () => {
        mockKernel.executeQuery.mockResolvedValue([] as never);

        await kanbanService.findTicketsByProject(
          'p1',
          { title: true, author: true },
          actor,
        );
        expect(mockKernel.executeQuery).toHaveBeenCalledWith(
          'kanban.listTickets',
          {
            projectId: 'p1',
            includeDescription: false,
            includeAuthor: true,
            includeAssignees: false,
            includeCounts: true,
          },
          actor,
        );

        await kanbanService.findTicketsByProject(
          'p1',
          { description: true, author: false, assignees: true, _count: false },
          actor,
        );
        expect(mockKernel.executeQuery).toHaveBeenLastCalledWith(
          'kanban.listTickets',
          {
            projectId: 'p1',
            includeDescription: true,
            includeAuthor: false,
            includeAssignees: true,
            includeCounts: false,
          },
          actor,
        );
      });
    });

    describe('findTicketById', () => {
      it('should delegate to kanban.getTicket', async () => {
        const ticket = { id: 't1', title: 'Test Ticket' };
        mockKernel.executeQuery.mockResolvedValue(ticket as never);

        const result = await kanbanService.findTicketById('t1', actor);
        expect(result).toEqual(ticket);
        expect(mockKernel.executeQuery).toHaveBeenCalledWith(
          'kanban.getTicket',
          { id: 't1' },
          actor,
        );
      });
    });

    describe('ticket mutations', () => {
      it('should delegate createTicket with optional fields preserved', async () => {
        const created = { id: 't1', title: 'New Ticket' };
        const dueDate = new Date('2026-07-01T00:00:00.000Z');
        mockKernel.executeCommand.mockResolvedValue(created as never);

        const result = await kanbanService.createTicket(
          {
            title: 'New Ticket',
            projectId: 'p1',
            description: 'Details',
            priority: 'HIGH',
            assigneeIds: ['u2'],
            dueDate,
            status: 'col_todo_p1',
          },
          actor,
        );
        expect(result).toEqual(created);
        expect(mockKernel.executeCommand).toHaveBeenCalledWith(
          'kanban.createTicket',
          {
            title: 'New Ticket',
            projectId: 'p1',
            description: 'Details',
            priority: 'HIGH',
            assigneeIds: ['u2'],
            dueDate,
            status: 'col_todo_p1',
          },
          actor,
        );

        await kanbanService.createTicket({ title: 'Min', projectId: 'p1' });
        expect(mockKernel.executeCommand).toHaveBeenLastCalledWith(
          'kanban.createTicket',
          { title: 'Min', projectId: 'p1' },
          null,
        );
      });

      it('should delegate updateTicket with optional fields preserved', async () => {
        const updated = { id: 't1', title: 'Updated' };
        const dueDate = new Date('2026-07-02T00:00:00.000Z');
        mockKernel.executeCommand.mockResolvedValue(updated as never);

        const result = await kanbanService.updateTicket(
          't1',
          {
            title: 'Updated',
            description: 'Body',
            status: 'col_inp_p1',
            priority: 'URGENT',
            assigneeIds: ['u2'],
            dueDate,
          },
          actor,
        );
        expect(result).toEqual(updated);
        expect(mockKernel.executeCommand).toHaveBeenCalledWith(
          'kanban.updateTicket',
          {
            id: 't1',
            title: 'Updated',
            description: 'Body',
            status: 'col_inp_p1',
            priority: 'URGENT',
            assigneeIds: ['u2'],
            dueDate,
          },
          actor,
        );

        await kanbanService.updateTicket('t1', { title: 'Only title' });
        expect(mockKernel.executeCommand).toHaveBeenLastCalledWith(
          'kanban.updateTicket',
          { id: 't1', title: 'Only title' },
          null,
        );
      });

      it('should delegate moveTicket, deleteTicket, and clearCompletedTickets', async () => {
        mockKernel.executeCommand
          .mockResolvedValueOnce({ id: 't1', position: 2 } as never)
          .mockResolvedValueOnce(true as never)
          .mockResolvedValueOnce(true as never);

        expect(
          await kanbanService.moveTicket('t1', 'col_inp_p1', 2, actor),
        ).toEqual({ id: 't1', position: 2 });
        expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
          1,
          'kanban.moveTicket',
          { id: 't1', status: 'col_inp_p1', position: 2 },
          actor,
        );

        expect(await kanbanService.deleteTicket('t1', actor)).toBe(true);
        expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
          2,
          'kanban.deleteTicket',
          { id: 't1' },
          actor,
        );

        expect(await kanbanService.clearCompletedTickets('p1', actor)).toBe(
          true,
        );
        expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
          3,
          'kanban.clearCompletedTickets',
          { projectId: 'p1' },
          actor,
        );
      });

      it('should delegate cleanupExpiredCompleted using a system actor', async () => {
        const cleanupResult = { backfilledCount: 2, deletedCount: 3 };
        mockKernel.executeCommand.mockResolvedValue(cleanupResult as never);

        const result = await kanbanService.cleanupExpiredCompleted();
        expect(result).toEqual(cleanupResult);
        expect(mockKernel.executeCommand).toHaveBeenCalledWith(
          'kanban.cleanupExpiredCompleted',
          {},
          expect.objectContaining({
            userId: 'system',
            mode: 'cloud',
            readOnly: false,
          }),
        );
      });
    });

    describe('error mapping', () => {
      it('should map domain errors to Nest and GraphQL exceptions', async () => {
        mockKernel.executeQuery.mockRejectedValueOnce(
          new NotFoundError('Ticket not found') as never,
        );
        await expect(
          kanbanService.findTicketById('missing', actor),
        ).rejects.toThrow(NotFoundException);

        mockKernel.executeCommand.mockRejectedValueOnce(
          new ForbiddenError('Denied') as never,
        );
        await expect(
          kanbanService.deleteTicket('t1', actor),
        ).rejects.toThrow(ForbiddenException);

        mockKernel.executeCommand.mockRejectedValueOnce(
          new ValidationError('Bad input') as never,
        );
        await expect(
          kanbanService.moveTicket('t1', 'col', -1, actor),
        ).rejects.toThrow(BadRequestException);

        mockKernel.executeCommand.mockRejectedValueOnce(
          new UnauthorizedError('Unauthorized') as never,
        );
        await expect(
          kanbanService.deleteTicket('t1', actor),
        ).rejects.toThrow(GraphQLError);

        mockKernel.executeCommand.mockRejectedValueOnce(
          new ConflictError('Conflict') as never,
        );
        await expect(
          kanbanService.createTicket({ title: 'Dup', projectId: 'p1' }, actor),
        ).rejects.toThrow(GraphQLError);
      });
    });
  });

  describe('KanbanColumnsService', () => {
    it('should delegate column queries and commands', async () => {
      const col = { id: 'col1', name: 'Todo', projectId: 'p1', position: 0 };
      mockKernel.executeQuery.mockResolvedValue([col] as never);
      mockKernel.executeCommand
        .mockResolvedValueOnce(col as never)
        .mockResolvedValueOnce({ ...col, name: 'Done', color: '#fff' } as never)
        .mockResolvedValueOnce({ ...col, name: 'OnlyName' } as never)
        .mockResolvedValueOnce(true as never)
        .mockResolvedValueOnce({ ...col, position: 2 } as never);

      expect(await columnsService.findColumnsByProject('p1', actor)).toEqual([
        col,
      ]);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'kanban.listColumns',
        { projectId: 'p1' },
        actor,
      );

      expect(await columnsService.createColumn('p1', 'Todo', actor)).toEqual(
        col,
      );
      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        1,
        'kanban.createColumn',
        { projectId: 'p1', name: 'Todo' },
        actor,
      );

      expect(
        await columnsService.updateColumn('col1', 'Done', '#fff', actor),
      ).toEqual({ ...col, name: 'Done', color: '#fff' });
      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        2,
        'kanban.updateColumn',
        { id: 'col1', name: 'Done', color: '#fff' },
        actor,
      );

      expect(await columnsService.updateColumn('col1', 'OnlyName')).toEqual({
        ...col,
        name: 'OnlyName',
      });
      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        3,
        'kanban.updateColumn',
        { id: 'col1', name: 'OnlyName' },
        null,
      );

      expect(await columnsService.deleteColumn('col1', actor)).toBe(true);
      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        4,
        'kanban.deleteColumn',
        { id: 'col1' },
        actor,
      );

      expect(await columnsService.moveColumn('col1', 2, actor)).toEqual({
        ...col,
        position: 2,
      });
      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        5,
        'kanban.moveColumn',
        { id: 'col1', position: 2 },
        actor,
      );
    });

    it('should map domain errors from column operations', async () => {
      mockKernel.executeQuery.mockRejectedValueOnce(
        new NotFoundError('Project not found') as never,
      );
      await expect(
        columnsService.findColumnsByProject('missing', actor),
      ).rejects.toThrow(NotFoundException);

      mockKernel.executeCommand.mockRejectedValueOnce(
        new ForbiddenError('Read-only') as never,
      );
      await expect(
        columnsService.createColumn('p1', 'Blocked', actor),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('KanbanRelationsService', () => {
    it('should delegate comments, links, attachments, and watchers', async () => {
      const comment = { id: 'c1', ticketId: 't1', content: 'Hello' };
      mockKernel.executeCommand
        .mockResolvedValueOnce(comment as never)
        .mockResolvedValueOnce(true as never)
        .mockResolvedValueOnce(true as never)
        .mockResolvedValueOnce(true as never)
        .mockResolvedValueOnce(true as never)
        .mockResolvedValueOnce(true as never)
        .mockResolvedValueOnce(true as never)
        .mockResolvedValueOnce(true as never)
        .mockResolvedValueOnce(false as never);

      expect(await relationsService.addComment('t1', 'Hello', actor)).toEqual(
        comment,
      );
      expect(await relationsService.deleteComment('c1', actor)).toBe(true);
      expect(await relationsService.linkDocument('t1', 'd1', actor)).toBe(true);
      expect(await relationsService.unlinkDocument('t1', 'd1', actor)).toBe(
        true,
      );
      expect(await relationsService.linkFokera('t1', 'f1', actor)).toBe(true);
      expect(await relationsService.unlinkFokera('t1', 'f1', actor)).toBe(true);
      expect(await relationsService.addAttachment('t1', 'up1', actor)).toBe(
        true,
      );
      expect(await relationsService.removeAttachment('t1', 'up1', actor)).toBe(
        true,
      );
      expect(await relationsService.toggleWatcher('t1', 'u1', actor)).toBe(
        false,
      );

      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        1,
        'kanban.addComment',
        { ticketId: 't1', content: 'Hello' },
        actor,
      );
      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        2,
        'kanban.deleteComment',
        { id: 'c1' },
        actor,
      );
      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        3,
        'kanban.linkDocument',
        { ticketId: 't1', documentId: 'd1' },
        actor,
      );
      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        4,
        'kanban.unlinkDocument',
        { ticketId: 't1', documentId: 'd1' },
        actor,
      );
      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        5,
        'kanban.linkFokera',
        { ticketId: 't1', fokeraId: 'f1' },
        actor,
      );
      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        6,
        'kanban.unlinkFokera',
        { ticketId: 't1', fokeraId: 'f1' },
        actor,
      );
      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        7,
        'kanban.addAttachment',
        { ticketId: 't1', uploadId: 'up1' },
        actor,
      );
      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        8,
        'kanban.removeAttachment',
        { ticketId: 't1', uploadId: 'up1' },
        actor,
      );
      expect(mockKernel.executeCommand).toHaveBeenNthCalledWith(
        9,
        'kanban.toggleWatcher',
        { ticketId: 't1', userId: 'u1' },
        actor,
      );
    });

    it('should map domain errors from relation operations', async () => {
      mockKernel.executeCommand.mockRejectedValueOnce(
        new UnauthorizedError('Unauthorized') as never,
      );
      await expect(
        relationsService.deleteComment('c1', actor),
      ).rejects.toThrow(GraphQLError);
    });
  });
});
