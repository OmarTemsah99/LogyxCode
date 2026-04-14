import { Test, TestingModule } from '@nestjs/testing';
import { KanbanResolver } from './kanban.resolver.js';
import { KanbanService } from './kanban.service.js';
import { AuthGuard, AUTH_MODULE_OPTIONS_KEY } from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('KanbanResolver', () => {
  let resolver: KanbanResolver;
  let service: KanbanService;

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
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KanbanResolver,
        { provide: KanbanService, useValue: mockKanbanService },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<KanbanResolver>(KanbanResolver);
    service = module.get<KanbanService>(KanbanService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('queries', () => {
    it('findTickets should return tickets for a project', async () => {
      const tickets = [{ id: 't1' }];
      (service.findTicketsByProject as any).mockResolvedValue(tickets);

      const result = await resolver.findTickets('p1');
      expect(result).toEqual(tickets);
      expect(service.findTicketsByProject).toHaveBeenCalledWith('p1', expect.any(Object));
    });

    it('findTicket should return a ticket by id', async () => {
      const ticket = { id: 't1' };
      (service.findTicketById as any).mockResolvedValue(ticket);

      const result = await resolver.findTicket('t1');
      expect(result).toEqual(ticket);
      expect(service.findTicketById).toHaveBeenCalledWith('t1');
    });
  });

  describe('ticket mutations', () => {
    it('createKanbanTicket should call service.createTicket', async () => {
      const input = { title: 'New', projectId: 'p1' };
      const session = { user: { id: 'u1' } };
      (service.createTicket as any).mockResolvedValue({ id: 't1' });

      await resolver.createKanbanTicket(input as any, session as any);
      expect(service.createTicket).toHaveBeenCalledWith({
        title: 'New',
        projectId: 'p1',
        authorId: 'u1',
        description: undefined,
        priority: undefined,
        assigneeIds: undefined,
        dueDate: undefined,
      });
    });

    it('updateKanbanTicket should call service.updateTicket', async () => {
      const input = { id: 't1', title: 'Updated' };
      const session = { user: { id: 'u1' } };
      (service.updateTicket as any).mockResolvedValue({ id: 't1' });

      await resolver.updateKanbanTicket(input as any, session as any);
      expect(service.updateTicket).toHaveBeenCalledWith('t1', { title: 'Updated' }, 'u1');
    });

    it('moveKanbanTicket should call service.moveTicket', async () => {
      const input = { id: 't1', status: 'IN_PROGRESS', position: 2 };
      const session = { user: { id: 'u1' } };
      (service.moveTicket as any).mockResolvedValue({ id: 't1' });

      await resolver.moveKanbanTicket(input as any, session as any);
      expect(service.moveTicket).toHaveBeenCalledWith('t1', 'IN_PROGRESS', 2, 'u1');
    });

    it('deleteKanbanTicket should call service.deleteTicket', async () => {
      (service.deleteTicket as any).mockResolvedValue(true);
      await resolver.deleteKanbanTicket('t1');
      expect(service.deleteTicket).toHaveBeenCalledWith('t1');
    });
  });

  describe('resolved fields', () => {
    it('should resolve commentCount', () => {
      expect(resolver.commentCount({ _count: { comments: 5 } } as any)).toBe(5);
      expect(resolver.commentCount({} as any)).toBe(0);
    });

    it('should resolve attachmentCount', () => {
      expect(resolver.attachmentCount({ _count: { attachments: 2 } } as any)).toBe(2);
      expect(resolver.attachmentCount({} as any)).toBe(0);
    });

    it('should resolve assigneeIds', () => {
      expect(resolver.assigneeIds({ assignees: [{ userId: 'u1' }] } as any)).toEqual(['u1']);
      expect(resolver.assigneeIds({} as any)).toEqual([]);
    });

    it('should resolve assignees', () => {
      const user = { id: 'u1' };
      expect(resolver.assignees({ assignees: [{ user }] } as any)).toEqual([user]);
      expect(resolver.assignees({} as any)).toEqual([]);
    });
  });
});
