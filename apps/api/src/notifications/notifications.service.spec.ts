import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { createPrismaMock } from '../test-utils/prisma.mock.js';

jest.unstable_mockModule('../pubsub.js', () => ({
  pubSub: {
    publish: jest.fn(),
  },
}));

const { pubSub } = await import('../pubsub.js');
const { NotificationService: MockedNotificationService } = await import('./notifications.service.js');
type NotificationServiceType = import('./notifications.service.js').NotificationService;

describe('NotificationService', () => {
  let service: NotificationServiceType;

  const mockPrisma = createPrismaMock();

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MockedNotificationService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<NotificationServiceType>(MockedNotificationService);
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

      (mockPrisma.user.findUnique as any).mockResolvedValue(actor);
      (mockPrisma.notification.create as any).mockResolvedValue(notification);
      (pubSub.publish as any) = jest.fn().mockResolvedValue(undefined as never);

      const result = await service.createNotification(data);
      expect(result).toEqual(notification);
      expect(mockPrisma.notification.create).toHaveBeenCalled();
      expect(pubSub.publish).toHaveBeenCalledWith(
        'onNotification',
        expect.any(Object),
      );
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

      (mockPrisma.user.findUnique as any).mockResolvedValue(actor);
      (mockPrisma.notification.create as any).mockResolvedValue(notification);
      (pubSub.publish as any) = jest.fn().mockResolvedValue(undefined as never);

      await service.createNotification(data);
      expect(pubSub.publish).toHaveBeenCalledWith(
        'onNotification',
        expect.objectContaining({
          onNotification: expect.objectContaining({
            actorName: 'actor1@test.com',
          }),
        }),
      );
    });
  });

  describe('createNotifications', () => {
    it('should create multiple notifications and publish events', async () => {
      const commonData = {
        actorId: 'a1',
        type: 'TEST',
        message: 'Hello',
        action: 'CREATED',
      };
      const userIds = ['u1', 'u2'];
      const actor = { name: 'Actor 1', email: 'actor1@test.com' };

      (mockPrisma.user.findUnique as any).mockResolvedValue(actor);
      (mockPrisma.notification.createMany as any).mockResolvedValue({
        count: 2,
      });
      (pubSub.publish as any) = jest.fn().mockResolvedValue(undefined as never);

      const result = await service.createNotifications(commonData, userIds);
      expect(result).toHaveLength(2);
      expect(mockPrisma.notification.createMany).toHaveBeenCalled();
      expect(pubSub.publish).toHaveBeenCalledTimes(2);
      expect(pubSub.publish).toHaveBeenCalledWith(
        'onNotification',
        expect.any(Object),
      );
    });
  });

  describe('getNotifications', () => {
    it('should return notifications with mapped actorName', async () => {
      const notifications = [
        {
          id: 'n1',
          message: 'Hello',
          actor: { name: 'Actor 1', email: 'actor1@test.com' },
        },
        {
          id: 'n2',
          message: 'World',
          actor: { name: null, email: 'actor2@test.com' },
        },
        { id: 'n3', message: 'No actor', actor: null },
      ];
      (mockPrisma.notification.findMany as any).mockResolvedValue(
        notifications,
      );

      const result = await service.getNotifications('u1');
      expect(result).toHaveLength(3);
      expect(result[0].actorName).toBe('Actor 1');
      expect(result[1].actorName).toBe('actor2@test.com');
      expect(result[2].actorName).toBe('Unknown');
    });
  });

  describe('markAsRead', () => {
    it('should return the deleted notification when found and ownership matches', async () => {
      const n = { id: '1', userId: 'u1' };
      (mockPrisma.notification.findUnique as any).mockResolvedValue(n);
      (mockPrisma.notification.delete as any).mockResolvedValue(n);

      const res = await service.markAsRead('1', 'u1');
      expect(res).toBe(n);
    });

    it('should return null when notification belongs to another user', async () => {
      const n = { id: '1', userId: 'u2' };
      (mockPrisma.notification.findUnique as any).mockResolvedValue(n);

      const res = await service.markAsRead('1', 'u1');
      expect(res).toBeNull();
      expect(mockPrisma.notification.delete).not.toHaveBeenCalled();
    });

    it('should return null when notification to delete is not found (P2025)', async () => {
      const n = { id: '1', userId: 'u1' };
      (mockPrisma.notification.findUnique as any).mockResolvedValue(n);
      const error = new Error() as any;
      error.code = 'P2025';
      (mockPrisma.notification.delete as any).mockRejectedValue(error);

      const res = await service.markAsRead('1', 'u1');
      expect(res).toBeNull();
    });

    it('should rethrow other errors', async () => {
      const n = { id: '1', userId: 'u1' };
      (mockPrisma.notification.findUnique as any).mockResolvedValue(n);
      const error = new Error('Random error');
      (mockPrisma.notification.delete as any).mockRejectedValue(error);

      await expect(service.markAsRead('1', 'u1')).rejects.toThrow('Random error');
    });
  });

  describe('markAllAsRead', () => {
    it('should mark all as read and return true', async () => {
      (mockPrisma.notification.deleteMany as any).mockResolvedValue({
        count: 5,
      });

      const result = await service.markAllAsRead('u1');
      expect(result).toBe(true);
      expect(mockPrisma.notification.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'u1' },
      });
    });
  });
});
