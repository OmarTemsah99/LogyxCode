import { Test, TestingModule } from '@nestjs/testing';
import { Prisma8Service } from '../prisma8.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

import { NotificationService } from './notifications.service.js';
import { pubSub } from '../pubsub.js';

describe('NotificationService', () => {
  let service: NotificationService;
  let mockPrisma8: any;

  const mockPublish = jest.spyOn(pubSub, 'publish');

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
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

      mockPrisma8.orm.public.User.first.mockResolvedValue(actor);
      mockPrisma8.orm.public.Notification.create.mockResolvedValue(notification);
      mockPublish.mockResolvedValue(undefined as never);

      const result = await service.createNotification(data);
      expect(result).toEqual(expect.objectContaining({ id: 'n1', actorName: 'Actor 1' }));
      expect(mockPrisma8.orm.public.Notification.create).toHaveBeenCalled();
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

      mockPrisma8.orm.public.User.first.mockResolvedValue(actor);
      mockPrisma8.orm.public.Notification.create.mockResolvedValue(notification);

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

      mockPrisma8.orm.public.User.first.mockResolvedValue(actor);
      mockPrisma8.orm.public.Notification.createAll.mockResolvedValue({
        count: 2,
      });

      const result = await service.createNotifications(commonData, userIds);
      expect(result).toHaveLength(2);
      expect(mockPrisma8.orm.public.Notification.createAll).toHaveBeenCalled();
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
          type: 'TEST',
          message: 'Hello',
          actor: { name: 'Actor 1', email: 'actor1@test.com' },
        },
        {
          id: 'n2',
          type: 'TEST',
          message: 'World',
          actor: { name: null, email: 'actor2@test.com' },
        },
        { id: 'n3', type: 'TEST', message: 'No actor', actor: null },
      ];
      mockPrisma8.orm.public.Notification.all.mockResolvedValue(notifications);

      const result = await service.getNotifications('u1');
      expect(result).toHaveLength(3);
      expect(result[0].actorName).toBe('Actor 1');
      expect(result[1].actorName).toBe('actor2@test.com');
      expect(result[2].actorName).toBe('Unknown');
      expect(mockPrisma8.orm.public.Notification.where).toHaveBeenCalledWith({
        userId: 'u1',
      });
      expect(mockPrisma8.orm.public.Notification.all).toHaveBeenCalled();
    });
  });

  describe('markAsRead', () => {
    it('should return the deleted notification when found and owner', async () => {
      const n = { id: '1', userId: 'u1' };
      mockPrisma8.orm.public.Notification.deleteFirst.mockResolvedValue(n);

      const res = await service.markAsRead('1', 'u1');
      expect(res).toBe(n);
      expect(mockPrisma8.orm.public.Notification.where).toHaveBeenCalledWith({
        id: '1',
        userId: 'u1',
      });
      expect(mockPrisma8.orm.public.Notification.deleteFirst).toHaveBeenCalled();
    });

    it('should return null when notification to delete is not found (P2025)', async () => {
      const error = new Error() as any;
      error.code = 'P2025';
      mockPrisma8.orm.public.Notification.deleteFirst.mockRejectedValue(error);

      const res = await service.markAsRead('1', 'u1');
      expect(res).toBeNull();
    });

    it('should rethrow other errors', async () => {
      const error = new Error('Random error');
      mockPrisma8.orm.public.Notification.deleteFirst.mockRejectedValue(error);

      await expect(service.markAsRead('1', 'u1')).rejects.toThrow(
        'Random error',
      );
    });
  });

  describe('markAllAsRead', () => {
    it('should mark all as read and return true', async () => {
      mockPrisma8.orm.public.Notification.deleteAll.mockResolvedValue({
        count: 5,
      });

      const result = await service.markAllAsRead('u1');
      expect(result).toBe(true);
      expect(mockPrisma8.orm.public.Notification.where).toHaveBeenCalledWith({
        userId: 'u1',
      });
      expect(mockPrisma8.orm.public.Notification.deleteAll).toHaveBeenCalled();
    });
  });
});

