import { Test, TestingModule } from '@nestjs/testing';
import { KanbanCleanupService } from './kanban-cleanup.service.js';
import { PrismaService } from '../prisma.service.js';
import { KanbanService } from './kanban.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('KanbanCleanupService', () => {
  let service: KanbanCleanupService;
  let prisma: PrismaService;

  const mockPrisma = {
    kanbanTicket: {
      findMany: jest.fn(),
      deleteMany: jest.fn(),
      update: jest.fn(),
    },
    kanbanColumn: {
      findMany: jest.fn(),
    },
  };

  const mockKanbanService = {};

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KanbanCleanupService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: KanbanService, useValue: mockKanbanService },
      ],
    }).compile();

    service = module.get<KanbanCleanupService>(KanbanCleanupService);
    prisma = module.get<PrismaService>(PrismaService);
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

      (prisma.kanbanColumn.findMany as any).mockResolvedValue([
        { id: 'col_cmp' },
      ]);
      (prisma.kanbanTicket.findMany as any).mockResolvedValue(tickets);
      (prisma.kanbanTicket.deleteMany as any).mockResolvedValue({ count: 2 });
      (prisma.kanbanTicket.update as any).mockResolvedValue({});

      await service.handleCleanup();

      expect(prisma.kanbanColumn.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            {
              name: {
                in: ['Completed', 'Done', 'Complete', 'Finished'],
                mode: 'insensitive',
              },
            },
            { id: { startsWith: 'col_cmp_' } },
          ],
        },
        select: { id: true },
      });

      expect(prisma.kanbanTicket.findMany).toHaveBeenCalledWith({
        where: {
          status: { in: ['col_cmp'] },
        },
        select: {
          id: true,
          completedAt: true,
          dueDate: true,
          updatedAt: true,
        },
      });

      expect(prisma.kanbanTicket.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['late_ticket', 'ontime_old'] } },
      });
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
      (prisma.kanbanColumn.findMany as any).mockResolvedValue([
        { id: 'col_cmp' },
      ]);
      (prisma.kanbanTicket.findMany as any).mockResolvedValue(tickets);

      // Setup deleteMany and update to be monitored
      (prisma.kanbanTicket.deleteMany as any).mockClear();
      (prisma.kanbanTicket.update as any).mockClear();
      (prisma.kanbanTicket.update as any).mockResolvedValue({});

      await service.handleCleanup();

      expect(prisma.kanbanTicket.deleteMany).not.toHaveBeenCalled();
      expect(prisma.kanbanTicket.update).toHaveBeenCalledWith({
        where: { id: 't1' },
        data: { completedAt: updatedAtDate },
      });
    });
  });
});
