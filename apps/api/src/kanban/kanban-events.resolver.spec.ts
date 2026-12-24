import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { GraphQLError } from 'graphql';
import { UnauthorizedError, type LogyxKernel } from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { pubSub } from '../pubsub.js';
import { KanbanEventsResolver } from './kanban-events.resolver.js';

describe('KanbanEventsResolver', () => {
  let resolver: KanbanEventsResolver;
  let mockKernel: { executeQuery: jest.Mock };

  const session = {
    user: {
      id: 'u1',
      name: 'User',
      email: 'u1@example.com',
      emailVerified: true,
    },
    session: { id: 's1', activeOrganizationId: 'org-1' },
  } as unknown as UserSession;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockKernel = {
      executeQuery: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KanbanEventsResolver,
        {
          provide: LOGYX_KERNEL,
          useValue: mockKernel as unknown as LogyxKernel,
        },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<KanbanEventsResolver>(KanbanEventsResolver);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('ticketUpdated', () => {
    it('should authorize via kernel and return asyncIterableIterator', async () => {
      mockKernel.executeQuery.mockResolvedValue(true as never);
      const iterator = {} as AsyncIterableIterator<unknown>;
      const iteratorSpy = jest
        .spyOn(pubSub, 'asyncIterableIterator')
        .mockReturnValue(iterator);

      const result = await resolver.ticketUpdated('t1', session, {
        req: { apiKeyReadOnly: true },
      });
      expect(result).toBe(iterator);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'kanban.assertTicketSubscriptionAccess',
        { ticketId: 't1' },
        {
          userId: 'u1',
          name: 'User',
          email: 'u1@example.com',
          emailVerified: true,
          activeOrganizationId: 'org-1',
          mode: 'cloud',
          readOnly: true,
        },
      );
      expect(iteratorSpy).toHaveBeenCalledWith('ticketUpdated');
    });

    it('should map UnauthorizedError to GraphQLError with UNAUTHORIZED code', async () => {
      mockKernel.executeQuery.mockRejectedValue(
        new UnauthorizedError('Unauthorized') as never,
      );

      let caught: unknown;
      try {
        await resolver.ticketUpdated('t1', session);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(GraphQLError);
      expect((caught as GraphQLError).extensions.code).toBe('UNAUTHORIZED');
    });
  });
});
