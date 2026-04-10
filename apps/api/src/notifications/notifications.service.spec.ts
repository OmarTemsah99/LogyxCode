import { Test, TestingModule } from '@nestjs/testing';
import { NotificationService } from './notifications.service.js';
import { PrismaService } from '../prisma.service.js';
import { kanbanPubSub } from '../kanban/kanban-events.resolver.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('../kanban/kanban-events.resolver.js', () => ({
  kanbanPubSub: {
    publish: jest.fn(),
  },
}));

describe('NotificationService', () => {
  let service: NotificationService;
  let prisma: PrismaService;

  const mockPrisma = {
    notification: {
      delete: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<NotificationService>(NotificationService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  describe('createNotification', () => {
    it('should create a notification and publish an event', async () => {
      const data = {
        userId: 'u1',
        actorId: 'a1',
        type: 'TEST',
        message: 'Hello',
        action: 'CREATED',
      };
      const actor = { name: 'Actor 1', email: 'actor1@test.com' };
      const notification = { id: 'n1', ...data };

      mockPrisma.user.findUnique.mockResolvedValue(actor);
      mockPrisma.notification.create.mockResolvedValue(notification);
      (kanbanPubSub.publish as any).mockResolvedValue();

      const result = await service.createNotification(data);
      expect(result).toEqual(notification);
      expect(mockPrisma.notification.create).toHaveBeenCalled();
      expect(kanbanPubSub.publish).toHaveBeenCalledWith('kanbanNotification', expect.any(Object));
    });

    it('should handle actor without name', async () => {
      const data = {
        userId: 'u1',
        actorId: 'a1',
        type: 'TEST',
        message: 'Hello',
        action: 'CREATED',
      };
      const actor = { name: null, email: 'actor1@test.com' };
      const notification = { id: 'n1', ...data };

      mockPrisma.user.findUnique.mockResolvedValue(actor);
      mockPrisma.notification.create.mockResolvedValue(notification);

      await service.createNotification(data);
      expect(kanbanPubSub.publish).toHaveBeenCalledWith('kanbanNotification', expect.objectContaining({
        kanbanNotification: expect.objectContaining({ actorName: 'actor1@test.com' })
      }));
    });
  });

  describe('getNotifications', () => {
    it('should return notifications with mapped actorName', async () => {
      const notifications = [
        { id: 'n1', message: 'Hello', actor: { name: 'Actor 1', email: 'actor1@test.com' } },
        { id: 'n2', message: 'World', actor: { name: null, email: 'actor2@test.com' } },
        { id: 'n3', message: 'No actor', actor: null },
      ];
      mockPrisma.notification.findMany.mockResolvedValue(notifications);

      const result = await service.getNotifications('u1');
      expect(result).toHaveLength(3);
      expect(result[0].actorName).toBe('Actor 1');
      expect(result[1].actorName).toBe('actor2@test.com');
      expect(result[2].actorName).toBe('Unknown');
    });
  });

  describe('markAsRead', () => {
    it('should return the deleted notification when found', async () => {
      const n = { id: '1' };
      mockPrisma.notification.delete.mockResolvedValue(n);

      const res = await service.markAsRead('1');
      expect(res).toBe(n);
    });

    it('should return null when notification to delete is not found (P2025)', async () => {
      const error = new Error() as any;
      error.code = 'P2025';
      mockPrisma.notification.delete.mockRejectedValue(error);

      const res = await service.markAsRead('1');
      expect(res).toBeNull();
    });

    it('should rethrow other errors', async () => {
      const error = new Error('Random error');
      mockPrisma.notification.delete.mockRejectedValue(error);

      await expect(service.markAsRead('1')).rejects.toThrow('Random error');
    });
  });

  describe('markAllAsRead', () => {
    it('should mark all as read and return true', async () => {
      mockPrisma.notification.deleteMany.mockResolvedValue({ count: 5 });

      const result = await service.markAllAsRead('u1');
      expect(result).toBe(true);
      expect(mockPrisma.notification.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
    });
  });
});
