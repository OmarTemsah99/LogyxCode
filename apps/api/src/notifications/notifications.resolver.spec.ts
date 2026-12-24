import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import type { NotificationWithActor } from '@logyx/core';
import { GraphQLError } from 'graphql';
import { toActorContext } from '../core/actor-context.helper.js';
import { NotificationsResolver } from './notifications.resolver.js';
import { NotificationService } from './notifications.service.js';

function makeNotification(
  overrides: Partial<NotificationWithActor> = {},
): NotificationWithActor {
  return {
    id: 'n1',
    userId: 'u1',
    actorId: 'a1',
    actorName: 'Actor 1',
    type: 'TEST',
    message: 'Hello',
    action: 'CREATED',
    priority: null,
    projectId: null,
    ticketId: null,
    ticketTitle: null,
    docId: null,
    docName: null,
    boardId: null,
    metadata: {},
    read: false,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('NotificationsResolver', () => {
  let resolver: NotificationsResolver;
  let mockNotificationService: {
    getNotifications: jest.MockedFunction<
      NotificationService['getNotifications']
    >;
    markAsRead: jest.MockedFunction<NotificationService['markAsRead']>;
    markAllAsRead: jest.MockedFunction<NotificationService['markAllAsRead']>;
  };

  beforeEach(async () => {
    mockNotificationService = {
      getNotifications: jest.fn<NotificationService['getNotifications']>(),
      markAsRead: jest.fn<NotificationService['markAsRead']>(),
      markAllAsRead: jest.fn<NotificationService['markAllAsRead']>(),
    };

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
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('getNotifications', () => {
    it('should return mapped notifications and forward actor context', async () => {
      const notifications = [makeNotification()];
      mockNotificationService.getNotifications.mockResolvedValue(notifications);
      const session = { user: { id: 'u1' } } as unknown as UserSession;
      const context = { req: { apiKeyReadOnly: true } };

      const result = await resolver.getNotifications('u1', session, context);

      expect(result).toEqual(notifications);
      expect(mockNotificationService.getNotifications).toHaveBeenCalledWith(
        'u1',
        toActorContext(session, context.req),
      );
    });

    it('should throw Unauthorized when userId does not match session', async () => {
      const session = { user: { id: 'u2' } } as unknown as UserSession;
      await expect(resolver.getNotifications('u1', session)).rejects.toThrow(
        GraphQLError,
      );
    });
  });

  describe('markNotificationAsRead', () => {
    it('should call service with actor context to mark as read', async () => {
      const notification = makeNotification();
      mockNotificationService.markAsRead.mockResolvedValue(notification);
      const session = { user: { id: 'u1' } } as unknown as UserSession;

      const result = await resolver.markNotificationAsRead('n1', session);

      expect(result).toEqual(notification);
      expect(mockNotificationService.markAsRead).toHaveBeenCalledWith(
        'n1',
        'u1',
        toActorContext(session),
      );
    });
  });

  describe('markAllNotificationsAsRead', () => {
    it('should call service with actor context to mark all as read', async () => {
      mockNotificationService.markAllAsRead.mockResolvedValue(true);
      const session = { user: { id: 'u1' } } as unknown as UserSession;

      const result = await resolver.markAllNotificationsAsRead('u1', session);

      expect(result).toBe(true);
      expect(mockNotificationService.markAllAsRead).toHaveBeenCalledWith(
        'u1',
        toActorContext(session),
      );
    });

    it('should throw Unauthorized when userId does not match session', async () => {
      const session = { user: { id: 'u2' } } as unknown as UserSession;
      await expect(
        resolver.markAllNotificationsAsRead('u1', session),
      ).rejects.toThrow(GraphQLError);
    });
  });

  describe('onNotification', () => {
    it('should throw Unauthorized when userId does not match session', () => {
      const session = { user: { id: 'u2' } } as unknown as UserSession;
      expect(() => resolver.onNotification('u1', session)).toThrow(
        GraphQLError,
      );
    });

    it('should return an async iterable iterator for the authenticated user', () => {
      const session = { user: { id: 'u1' } } as unknown as UserSession;
      const iterator = resolver.onNotification('u1', session);
      expect(typeof iterator.next).toBe('function');
    });
  });
});
