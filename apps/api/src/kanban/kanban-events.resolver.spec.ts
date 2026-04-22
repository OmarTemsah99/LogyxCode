import { Test, TestingModule } from '@nestjs/testing';
import { KanbanEventsResolver } from './kanban-events.resolver.js';
import { PrismaService } from '../prisma.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { pubSub } from '../pubsub.js';
import { GraphQLError } from 'graphql';

describe('KanbanEventsResolver', () => {
  let resolver: KanbanEventsResolver;
  let prisma: PrismaService;

  const mockPrisma = {
    kanbanTicket: { findUnique: jest.fn() },
    member: { findFirst: jest.fn() },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KanbanEventsResolver,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<KanbanEventsResolver>(KanbanEventsResolver);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('ticketUpdated', () => {
    it('should return asyncIterator if authorized', async () => {
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue({
        id: 't1',
        project: { organizationId: 'org1' },
      });
      (prisma.member.findFirst as any).mockResolvedValue({ id: 'm1' });

      // pubSub.asyncIterableIterator is part of GraphQL pubsub
      jest
        .spyOn(pubSub as any, 'asyncIterableIterator')
        .mockReturnValue({} as any);

      const result = await resolver.ticketUpdated('t1', {
        user: { id: 'u1' },
      } as any);
      expect(result).toBeDefined();
      expect((pubSub as any).asyncIterableIterator).toHaveBeenCalledWith(
        'ticketUpdated',
      );
    });

    it('should throw unauthorized if ticket is not found', async () => {
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue(null);

      await expect(
        resolver.ticketUpdated('t1', { user: { id: 'u1' } } as any),
      ).rejects.toThrow(GraphQLError);
    });

    it('should throw unauthorized if user is not member of project org', async () => {
      (prisma.kanbanTicket.findUnique as any).mockResolvedValue({
        id: 't1',
        project: { organizationId: 'org1' },
      });
      (prisma.member.findFirst as any).mockResolvedValue(null);

      await expect(
        resolver.ticketUpdated('t1', { user: { id: 'u1' } } as any),
      ).rejects.toThrow(GraphQLError);
    });
  });
});
