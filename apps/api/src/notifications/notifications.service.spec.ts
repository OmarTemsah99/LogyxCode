import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { createPrismaMock } from '../test-utils/prisma.mock.js';

import { NotificationService } from './notifications.service.js';
import { pubSub } from '../pubsub.js';

describe('NotificationService', () => {
  let service: NotificationService;

  const mockPrisma = createPrismaMock();
  const mockPublish = jest.spyOn(pubSub, 'publish');

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<NotificationService>(NotificationService);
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
      mockPublish.mockResolvedValue(undefined as never);

      const result = await service.createNotification(data);
      expect(result).toEqual(notification);
      expect(mockPrisma.notification.create).toHaveBeenCalled();
      expect(mockPublish).toHaveBeenCalledWith(
        'onNotification',
        expect.objectContaining({
          onNotification: expect.objectContaining({
            id: 'n1',
            actorName: 'Actor 1',
          }),
        }),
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

      await service.createNotification(data);
      expect(mockPublish).toHaveBeenCalledWith(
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

      const result = await service.createNotifications(commonData, userIds);
      expect(result).toHaveLength(2);
      expect(mockPrisma.notification.createMany).toHaveBeenCalled();
      expect(mockPublish).toHaveBeenCalledTimes(2);
      expect(mockPublish).toHaveBeenCalledWith(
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
    it('should return the deleted notification when found and owner', async () => {
      const n = { id: '1', userId: 'u1' };
      (mockPrisma.notification.delete as any).mockResolvedValue(n);

      const res = await service.markAsRead('1', 'u1');
      expect(res).toBe(n);
      expect(mockPrisma.notification.delete).toHaveBeenCalledWith({
        where: { id: '1', userId: 'u1' },
      });
    });

    it('should return null when notification to delete is not found (P2025)', async () => {
      const error = new Error() as any;
      error.code = 'P2025';
      (mockPrisma.notification.delete as any).mockRejectedValue(error);

      const res = await service.markAsRead('1', 'u1');
      expect(res).toBeNull();
    });

    it('should rethrow other errors', async () => {
      const error = new Error('Random error');
      (mockPrisma.notification.delete as any).mockRejectedValue(error);

      await expect(service.markAsRead('1', 'u1')).rejects.toThrow(
        'Random error',
      );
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
