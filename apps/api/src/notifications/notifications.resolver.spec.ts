import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsResolver } from './notifications.resolver.js';
import { NotificationService } from './notifications.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { GraphQLError } from 'graphql';

describe('NotificationsResolver', () => {
  let resolver: NotificationsResolver;
  let service: NotificationService;

  const mockNotificationService = {
    getNotifications: jest.fn(),
    markAsRead: jest.fn(),
    markAllAsRead: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsResolver,
        { provide: NotificationService, useValue: mockNotificationService },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<NotificationsResolver>(NotificationsResolver);
    service = module.get<NotificationService>(NotificationService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('getNotifications', () => {
    it('should return mapped notifications', async () => {
      const notifications = [
        {
          id: 'n1',
          actorId: 'a1',
          actorName: 'Actor 1',
          createdAt: new Date(),
        },
      ];
      (service.getNotifications as any).mockResolvedValue(notifications);
      const session = { user: { id: 'u1' } };

      const result = await resolver.getNotifications('u1', session as unknown as UserSession);
      expect(result).toEqual(notifications);
      expect(service.getNotifications).toHaveBeenCalledWith('u1');
    });

    it('should throw Unauthorized when userId does not match session', async () => {
      const session = { user: { id: 'u2' } };
      await expect(
        resolver.getNotifications('u1', session as unknown as UserSession),
      ).rejects.toThrow(GraphQLError);
    });
  });

  describe('markNotificationAsRead', () => {
    it('should call service to mark as read', async () => {
      const notification = { id: 'n1' };
      (service.markAsRead as any).mockResolvedValue(notification);
      const session = { user: { id: 'u1' } };

      const result = await resolver.markNotificationAsRead(
        'n1',
        session as unknown as UserSession,
      );
      expect(result).toEqual(notification);
      expect(service.markAsRead).toHaveBeenCalledWith('n1', 'u1');
    });
  });

  describe('markAllNotificationsAsRead', () => {
    it('should call service to mark all as read', async () => {
      (service.markAllAsRead as any).mockResolvedValue(true);
      const session = { user: { id: 'u1' } };

      const result = await resolver.markAllNotificationsAsRead(
        'u1',
        session as unknown as UserSession,
      );
      expect(result).toBe(true);
      expect(service.markAllAsRead).toHaveBeenCalledWith('u1');
    });

    it('should throw Unauthorized when userId does not match session', async () => {
      const session = { user: { id: 'u2' } };
      await expect(
        resolver.markAllNotificationsAsRead('u1', session as unknown as UserSession),
      ).rejects.toThrow(GraphQLError);
    });
  });
});
