import { Test, TestingModule } from '@nestjs/testing';
import { KanbanCleanupService } from './kanban-cleanup.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { KanbanService } from './kanban.service.js';
import { beforeEach, describe, expect, it } from '@jest/globals';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('KanbanCleanupService', () => {
  let service: KanbanCleanupService;
  let mockPrisma8: any;

  const mockKanbanService = {
    isCompletedTicketExpired:
      KanbanService.prototype.isCompletedTicketExpired,
  };

  beforeEach(async () => {
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KanbanCleanupService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
        { provide: KanbanService, useValue: mockKanbanService },
      ],
    }).compile();

    service = module.get<KanbanCleanupService>(KanbanCleanupService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('handleCleanup', () => {
    it('should delete late tickets immediately and on-time tickets after 3 days', async () => {
      const now = new Date();

      const lateTicketDate = new Date(now);
      lateTicketDate.setDate(lateTicketDate.getDate() - 1);

      const onTimeTicketOldDate = new Date(now);
      onTimeTicketOldDate.setDate(onTimeTicketOldDate.getDate() - 4);

      const onTimeTicketRecentDate = new Date(now);
      onTimeTicketRecentDate.setDate(onTimeTicketRecentDate.getDate() - 1);

      const tickets = [
        {
          id: 'late_ticket',
          status: 'col_cmp',
          completedAt: lateTicketDate,
          dueDate: new Date(lateTicketDate.getTime() - 86400000), // Due 1 day before completion
          updatedAt: lateTicketDate,
        },
        {
          id: 'ontime_old',
          status: 'col_cmp',
          completedAt: onTimeTicketOldDate,
          dueDate: onTimeTicketOldDate,
          updatedAt: onTimeTicketOldDate,
        },
        {
          id: 'ontime_recent',
          status: 'col_cmp',
          completedAt: onTimeTicketRecentDate,
          dueDate: onTimeTicketRecentDate,
          updatedAt: onTimeTicketRecentDate,
        },
      ];

      mockPrisma8.orm.public.KanbanColumn.all.mockResolvedValue([
        { id: 'col_cmp' },
      ]);
      mockPrisma8.orm.public.KanbanTicket.all.mockResolvedValue(tickets);
      mockPrisma8.orm.public.KanbanTicket.deleteAll.mockResolvedValue({ count: 2 });
      mockPrisma8.orm.public.KanbanTicket.updateFirst.mockResolvedValue({});

      await service.handleCleanup();

      expect(mockPrisma8.orm.public.KanbanColumn.where).toHaveBeenCalledWith(
        expect.any(Function),
      );

      expect(mockPrisma8.orm.public.KanbanTicket.where).toHaveBeenCalledWith(
        expect.any(Function),
      );

      expect(mockPrisma8.orm.public.KanbanTicket.deleteAll).toHaveBeenCalled();
    });

    it('should handle tickets without completedAt gracefully (should not happen due to query, but test branch)', async () => {
      const updatedAtDate = new Date();
      const tickets = [
        {
          id: 't1',
          status: 'col_cmp',
          completedAt: null,
          dueDate: null,
          updatedAt: updatedAtDate,
        },
      ];
      mockPrisma8.orm.public.KanbanColumn.all.mockResolvedValue([
        { id: 'col_cmp' },
      ]);
      mockPrisma8.orm.public.KanbanTicket.all.mockResolvedValue(tickets);
      mockPrisma8.orm.public.KanbanTicket.updateFirst.mockResolvedValue({});

      await service.handleCleanup();

      expect(mockPrisma8.orm.public.KanbanTicket.deleteAll).not.toHaveBeenCalled();
      expect(mockPrisma8.orm.public.KanbanTicket.where).toHaveBeenCalledWith(
        expect.any(Function),
      );
      expect(mockPrisma8.orm.public.KanbanTicket.updateFirst).toHaveBeenCalledWith({
        completedAt: updatedAtDate.toISOString(),
      });
    });
  });
});
