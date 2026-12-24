import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { GraphQLError } from 'graphql';
import {
  UnauthorizedError,
  type ActorContext,
  type NotificationEntity,
  type NotificationWithActor,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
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

type KernelDispatchFn = (
  name: string,
  rawInput: unknown,
  actor: ActorContext,
) => Promise<unknown>;

describe('NotificationService', () => {
  let service: NotificationService;
  let mockKernel: {
    executeCommand: jest.MockedFunction<KernelDispatchFn>;
    executeQuery: jest.MockedFunction<KernelDispatchFn>;
  };

  beforeEach(async () => {
    mockKernel = {
      executeCommand: jest.fn<KernelDispatchFn>(),
      executeQuery: jest.fn<KernelDispatchFn>(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationService,
        { provide: LOGYX_KERNEL, useValue: mockKernel },
      ],
    }).compile();

    service = module.get<NotificationService>(NotificationService);
  });

  describe('createNotification', () => {
    it('should dispatch notifications.create with system actor by default', async () => {
      const data = {
        userId: 'u1',
        actorId: 'a1',
        type: 'TEST',
        message: 'Hello',
        action: 'CREATED',
      };
      const expected = makeNotification();
      mockKernel.executeCommand.mockResolvedValue(expected);

      const result = await service.createNotification(data);

      expect(result).toEqual(expected);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'notifications.create',
        data,
        expect.objectContaining({ userId: 'system', mode: 'cloud' }),
      );
    });

    it('should forward explicit actor when provided', async () => {
      const data = {
        userId: 'u1',
        actorId: 'a1',
        type: 'TEST',
        message: 'Hello',
        action: 'CREATED',
      };
      const actor: ActorContext = {
        userId: 'a1',
        name: 'Actor 1',
        email: 'a1@test.com',
        emailVerified: true,
        activeOrganizationId: 'org1',
        mode: 'cloud',
        readOnly: false,
      };
      mockKernel.executeCommand.mockResolvedValue(makeNotification());

      await service.createNotification(data, actor);

      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'notifications.create',
        data,
        actor,
      );
    });
  });

  describe('createNotifications', () => {
    it('should dispatch notifications.createMany with system actor by default', async () => {
      const commonData = {
        actorId: 'a1',
        type: 'TEST',
        message: 'Hello',
        action: 'CREATED',
      };
      const userIds = ['u1', 'u2'];
      const expected = [
        makeNotification({ id: 'n1', userId: 'u1' }),
        makeNotification({ id: 'n2', userId: 'u2' }),
      ];
      mockKernel.executeCommand.mockResolvedValue(expected);

      const result = await service.createNotifications(commonData, userIds);

      expect(result).toEqual(expected);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'notifications.createMany',
        { commonData, userIds },
        expect.objectContaining({ userId: 'system', mode: 'cloud' }),
      );
    });
  });

  describe('getNotifications', () => {
    it('should dispatch notifications.list with default local actor', async () => {
      const notifications = [
        makeNotification({ id: 'n1', actorName: 'Actor 1' }),
        makeNotification({ id: 'n2', actorName: 'actor2@test.com' }),
        makeNotification({ id: 'n3', actorName: 'Unknown' }),
      ];
      mockKernel.executeQuery.mockResolvedValue(notifications);

      const result = await service.getNotifications('u1');

      expect(result).toEqual(notifications);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'notifications.list',
        { userId: 'u1', limit: 50 },
        expect.objectContaining({ userId: 'u1', mode: 'local' }),
      );
    });

    it('should map UnauthorizedError to GraphQLError', async () => {
      mockKernel.executeQuery.mockRejectedValue(
        new UnauthorizedError('Unauthorized'),
      );

      await expect(service.getNotifications('u1')).rejects.toThrow(
        GraphQLError,
      );
    });
  });

  describe('markAsRead', () => {
    it('should dispatch notifications.markAsRead and return entity', async () => {
      const entity: NotificationEntity = makeNotification();
      mockKernel.executeCommand.mockResolvedValue(entity);

      const res = await service.markAsRead('n1', 'u1');

      expect(res).toBe(entity);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'notifications.markAsRead',
        { id: 'n1' },
        expect.objectContaining({ userId: 'u1', mode: 'local' }),
      );
    });

    it('should return null when notification is not found', async () => {
      mockKernel.executeCommand.mockResolvedValue(null);

      const res = await service.markAsRead('missing', 'u1');
      expect(res).toBeNull();
    });

    it('should forward explicit actor and rethrow unexpected errors', async () => {
      const actor: ActorContext = {
        userId: 'u1',
        name: 'User 1',
        email: 'u1@test.com',
        emailVerified: true,
        activeOrganizationId: null,
        mode: 'cloud',
        readOnly: false,
      };
      mockKernel.executeCommand.mockRejectedValue(new Error('Random error'));

      await expect(service.markAsRead('n1', 'u1', actor)).rejects.toThrow(
        'Random error',
      );
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'notifications.markAsRead',
        { id: 'n1' },
        actor,
      );
    });
  });

  describe('markAllAsRead', () => {
    it('should dispatch notifications.markAllAsRead and return true', async () => {
      mockKernel.executeCommand.mockResolvedValue(true);

      const result = await service.markAllAsRead('u1');

      expect(result).toBe(true);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'notifications.markAllAsRead',
        { userId: 'u1' },
        expect.objectContaining({ userId: 'u1', mode: 'local' }),
      );
    });

    it('should map UnauthorizedError to GraphQLError', async () => {
      mockKernel.executeCommand.mockRejectedValue(
        new UnauthorizedError('Unauthorized'),
      );

      await expect(service.markAllAsRead('u1')).rejects.toThrow(GraphQLError);
    });
  });
});
