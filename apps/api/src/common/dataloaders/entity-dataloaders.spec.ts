import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import type { CoreRepositories, TicketAssigneeWithUser } from '@logyx/core';
import {
  createEntityDataLoaders,
  getCoreEntityDataLoaders,
  getEntityDataLoaders,
} from './entity-dataloaders.js';
import { createPrisma8Mock } from '../../test-utils/prisma.mock.js';
import type { Prisma8Service } from '../../prisma8.service.js';

function createCoreReposMock(
  findAssigneesByTicketIds: jest.MockedFunction<
    CoreRepositories['ticketCollaboration']['findAssigneesByTicketIds']
  >,
): CoreRepositories {
  return {
    ticketCollaboration: {
      findAssigneesByTicketIds,
    },
  } as unknown as CoreRepositories;
}

function makeAssignee(
  overrides: Partial<TicketAssigneeWithUser> & {
    id: string;
    ticketId: string;
    userId: string;
  },
): TicketAssigneeWithUser {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return {
    id: overrides.id,
    ticketId: overrides.ticketId,
    userId: overrides.userId,
    user: overrides.user ?? {
      id: overrides.userId,
      email: `${overrides.userId}@example.com`,
      name: `User ${overrides.userId}`,
      image: null,
      emailVerified: true,
      settings: null,
      createdAt: now,
      updatedAt: now,
    },
  };
}

describe('EntityDataLoaders', () => {
  let mockPrisma8: ReturnType<typeof createPrisma8Mock>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma8 = createPrisma8Mock();
  });

  describe('createEntityDataLoaders', () => {
    it('should batch load boards by id and preserve type mapping', async () => {
      const loaders = createEntityDataLoaders(
        mockPrisma8 as unknown as Prisma8Service,
      );
      const mockBoards = [
        { id: 'b1', name: 'Board 1', _type: 'PERSONAL' },
        { id: 'b2', name: 'Board 2', type: 'TEAM' },
      ];

      mockPrisma8.orm.public.ThoughtsBoard.all.mockResolvedValue(mockBoards);

      const [res1, res2, res3] = await Promise.all([
        loaders.boardByIdLoader.load('b1'),
        loaders.boardByIdLoader.load('b2'),
        loaders.boardByIdLoader.load('b3'),
      ]);

      expect(res1).toEqual({ id: 'b1', name: 'Board 1', _type: 'PERSONAL', type: 'PERSONAL' });
      expect(res2).toEqual({ id: 'b2', name: 'Board 2', type: 'TEAM' });
      expect(res3).toBeNull();
      expect(mockPrisma8.orm.public.ThoughtsBoard.where).toHaveBeenCalledTimes(1);
    });

    it('should batch load bubbles by id', async () => {
      const loaders = createEntityDataLoaders(
        mockPrisma8 as unknown as Prisma8Service,
      );
      const mockBubbles = [
        { id: 'tb1', label: 'Bubble 1' },
        { id: 'tb2', label: 'Bubble 2' },
      ];

      mockPrisma8.orm.public.ThoughtBubble.all.mockResolvedValue(mockBubbles);

      const [res1, res2] = await Promise.all([
        loaders.bubbleByIdLoader.load('tb1'),
        loaders.bubbleByIdLoader.load('tb2'),
      ]);

      expect(res1).toEqual(mockBubbles[0]);
      expect(res2).toEqual(mockBubbles[1]);
      expect(mockPrisma8.orm.public.ThoughtBubble.where).toHaveBeenCalledTimes(1);
    });

    it('should batch load users by id', async () => {
      const loaders = createEntityDataLoaders(
        mockPrisma8 as unknown as Prisma8Service,
      );
      const mockUsers = [
        { id: 'u1', name: 'Alice', email: 'alice@example.com' },
        { id: 'u2', name: 'Bob', email: 'bob@example.com' },
      ];

      mockPrisma8.orm.public.User.all.mockResolvedValue(mockUsers);

      const [res1, res2, res3] = await Promise.all([
        loaders.userByIdLoader.load('u1'),
        loaders.userByIdLoader.load('u2'),
        loaders.userByIdLoader.load('u3'),
      ]);

      expect(res1).toEqual(mockUsers[0]);
      expect(res2).toEqual(mockUsers[1]);
      expect(res3).toBeNull();
      expect(mockPrisma8.orm.public.User.where).toHaveBeenCalledTimes(1);
    });
  });

  describe('getEntityDataLoaders request scoping', () => {
    it('should return identical loader instances for the same request context', () => {
      const mockReq = { headers: {} };
      const context = { req: mockReq };

      const loaders1 = getEntityDataLoaders(
        mockPrisma8 as unknown as Prisma8Service,
        context,
      );
      const loaders2 = getEntityDataLoaders(
        mockPrisma8 as unknown as Prisma8Service,
        context,
      );

      expect(loaders1).toBe(loaders2);
      expect(loaders1.boardByIdLoader).toBe(loaders2.boardByIdLoader);
    });

    it('should isolate loader instances across different request contexts', () => {
      const contextA = { req: { id: 'reqA' } };
      const contextB = { req: { id: 'reqB' } };

      const loadersA = getEntityDataLoaders(
        mockPrisma8 as unknown as Prisma8Service,
        contextA,
      );
      const loadersB = getEntityDataLoaders(
        mockPrisma8 as unknown as Prisma8Service,
        contextB,
      );

      expect(loadersA).not.toBe(loadersB);
      expect(loadersA.boardByIdLoader).not.toBe(loadersB.boardByIdLoader);
    });
  });

  describe('getCoreEntityDataLoaders assigneesByTicketIdLoader', () => {
    it('should batch load assignees by ticket id, deduplicate keys, and map users', async () => {
      const findAssigneesByTicketIds = jest.fn<
        CoreRepositories['ticketCollaboration']['findAssigneesByTicketIds']
      >();
      const alice = makeAssignee({
        id: 'ta1',
        ticketId: 't1',
        userId: 'u1',
      });
      const bob = makeAssignee({
        id: 'ta2',
        ticketId: 't1',
        userId: 'u2',
        user: {
          id: 'u2',
          email: 'bob@example.com',
          name: null,
          image: 'https://example.com/bob.png',
          emailVerified: false,
          settings: null,
          createdAt: new Date('2026-01-02T00:00:00.000Z'),
          updatedAt: new Date('2026-01-03T00:00:00.000Z'),
        },
      });
      findAssigneesByTicketIds.mockResolvedValue([alice, bob]);

      const loaders = getCoreEntityDataLoaders(
        createCoreReposMock(findAssigneesByTicketIds),
        { req: { id: 'req-batch' } },
      );

      const [t1First, t1Dup, t2Empty] = await Promise.all([
        loaders.assigneesByTicketIdLoader.load('t1'),
        loaders.assigneesByTicketIdLoader.load('t1'),
        loaders.assigneesByTicketIdLoader.load('t2'),
      ]);

      expect(findAssigneesByTicketIds).toHaveBeenCalledTimes(1);
      expect(findAssigneesByTicketIds).toHaveBeenCalledWith(['t1', 't2']);
      expect(t1First).toEqual([
        {
          id: 'ta1',
          ticketId: 't1',
          userId: 'u1',
          user: {
            id: 'u1',
            email: 'u1@example.com',
            name: 'User u1',
            image: undefined,
            emailVerified: true,
            createdAt: alice.user.createdAt,
            updatedAt: alice.user.updatedAt,
          },
        },
        {
          id: 'ta2',
          ticketId: 't1',
          userId: 'u2',
          user: {
            id: 'u2',
            email: 'bob@example.com',
            name: undefined,
            image: 'https://example.com/bob.png',
            emailVerified: false,
            createdAt: bob.user.createdAt,
            updatedAt: bob.user.updatedAt,
          },
        },
      ]);
      expect(t1Dup).toBe(t1First);
      expect(t2Empty).toEqual([]);
    });

    it('should return empty arrays without querying when all ticket ids are blank', async () => {
      const findAssigneesByTicketIds = jest.fn<
        CoreRepositories['ticketCollaboration']['findAssigneesByTicketIds']
      >();
      const loaders = getCoreEntityDataLoaders(
        createCoreReposMock(findAssigneesByTicketIds),
        { req: { id: 'req-empty' } },
      );

      const [blankResult, emptyMany] = await Promise.all([
        loaders.assigneesByTicketIdLoader.load(''),
        loaders.assigneesByTicketIdLoader.loadMany([]),
      ]);

      expect(blankResult).toEqual([]);
      expect(emptyMany).toEqual([]);
      expect(findAssigneesByTicketIds).not.toHaveBeenCalled();
    });

    it('should scope core loaders per request context and per fallback repos instance', () => {
      const findA = jest.fn<
        CoreRepositories['ticketCollaboration']['findAssigneesByTicketIds']
      >();
      const findB = jest.fn<
        CoreRepositories['ticketCollaboration']['findAssigneesByTicketIds']
      >();
      const reposA = createCoreReposMock(findA);
      const reposB = createCoreReposMock(findB);
      const contextA = { req: { id: 'coreReqA' } };
      const contextB = { req: { id: 'coreReqB' } };

      const reqA1 = getCoreEntityDataLoaders(reposA, contextA);
      const reqA2 = getCoreEntityDataLoaders(reposA, contextA);
      const reqB = getCoreEntityDataLoaders(reposA, contextB);

      expect(reqA1).toBe(reqA2);
      expect(reqA1.assigneesByTicketIdLoader).toBe(
        reqA2.assigneesByTicketIdLoader,
      );
      expect(reqA1).not.toBe(reqB);
      expect(reqA1.assigneesByTicketIdLoader).not.toBe(
        reqB.assigneesByTicketIdLoader,
      );

      const fallbackA1 = getCoreEntityDataLoaders(reposA);
      const fallbackA2 = getCoreEntityDataLoaders(reposA);
      const fallbackB = getCoreEntityDataLoaders(reposB);

      expect(fallbackA1).toBe(fallbackA2);
      expect(fallbackA1).not.toBe(fallbackB);
    });
  });
});
