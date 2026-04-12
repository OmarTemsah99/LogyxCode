import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsResolver } from './notifications.resolver.js';
import { NotificationService } from './notifications.service.js';
import { AuthGuard, AUTH_MODULE_OPTIONS_KEY } from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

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
      const notifications = [{ id: 'n1', actorId: 'a1', actorName: 'Actor 1', createdAt: new Date() }];
      (service.getNotifications as any).mockResolvedValue(notifications);

      const mockSession = { user: { id: 'u1' } } as any;
      const result = await resolver.getNotifications('u1', mockSession);
      expect(result).toEqual(notifications);
      expect(service.getNotifications).toHaveBeenCalledWith('u1');
    });
  });

  describe('markNotificationAsRead', () => {
    it('should call service to mark as read', async () => {
      const notification = { id: 'n1' };
      (service.markAsRead as any).mockResolvedValue(notification);

      const mockSession = { user: { id: 'u1' } } as any;
      const result = await resolver.markNotificationAsRead('n1', mockSession);
      expect(result).toEqual(notification);
      expect(service.markAsRead).toHaveBeenCalledWith('n1', 'u1');
    });
  });

  describe('markAllNotificationsAsRead', () => {
    it('should call service to mark all as read', async () => {
      (service.markAllAsRead as any).mockResolvedValue(true);

      const mockSession = { user: { id: 'u1' } } as any;
      const result = await resolver.markAllNotificationsAsRead('u1', mockSession);
      expect(result).toBe(true);
      expect(service.markAllAsRead).toHaveBeenCalledWith('u1');
    });
  });
});
