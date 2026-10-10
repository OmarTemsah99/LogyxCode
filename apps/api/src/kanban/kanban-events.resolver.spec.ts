import { Test, TestingModule } from '@nestjs/testing';
import { KanbanEventsResolver } from './kanban-events.resolver.js';
import { Prisma8Service } from '../prisma8.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';
import { pubSub } from '../pubsub.js';
import { GraphQLError } from 'graphql';

describe('KanbanEventsResolver', () => {
  let resolver: KanbanEventsResolver;
  let mockPrisma8: any;

  beforeEach(async () => {
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KanbanEventsResolver,
        { provide: Prisma8Service, useValue: mockPrisma8 },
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
    it('should return asyncIterator if authorized', async () => {
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue({
        id: 't1',
        project: { organizationId: 'org1' },
      });
      mockPrisma8.orm.public.Member.first.mockResolvedValue({ id: 'm1' });

      // pubSub.asyncIterableIterator is part of GraphQL pubsub
      jest
        .spyOn(pubSub as any, 'asyncIterableIterator')
        .mockReturnValue({} as any);

      const result = await resolver.ticketUpdated('t1', {
        user: { id: 'u1' },
      } as unknown as UserSession);
      expect(result).toBeDefined();
      expect((pubSub as any).asyncIterableIterator).toHaveBeenCalledWith(
        'ticketUpdated',
      );
    });

    it('should throw unauthorized if ticket is not found', async () => {
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue(null);

      await expect(
        resolver.ticketUpdated('t1', { user: { id: 'u1' } } as unknown as UserSession),
      ).rejects.toThrow(GraphQLError);
    });

    it('should throw unauthorized if user is not member of project org', async () => {
      mockPrisma8.orm.public.KanbanTicket.first.mockResolvedValue({
        id: 't1',
        project: { organizationId: 'org1' },
      });
      mockPrisma8.orm.public.Member.first.mockResolvedValue(null);

      await expect(
        resolver.ticketUpdated('t1', { user: { id: 'u1' } } as unknown as UserSession),
      ).rejects.toThrow(GraphQLError);
    });
  });
});
