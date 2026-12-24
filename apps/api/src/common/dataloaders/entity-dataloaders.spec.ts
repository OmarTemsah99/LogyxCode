import { describe, expect, it, jest } from '@jest/globals';
import type {
  CoreRepositories,
  ThoughtBubbleEntity,
  ThoughtsBoardEntity,
  TicketAssigneeWithUser,
  UserEntity,
} from '@logyx/core';
import {
  createCoreEntityDataLoaders,
  getCoreEntityDataLoaders,
} from './entity-dataloaders.js';

const NOW = new Date('2026-01-01T00:00:00.000Z');

function createCoreReposMock() {
  const findBoardsByIds = jest.fn<CoreRepositories['thoughtsBoards']['findByIds']>();
  const findBubblesByIds = jest.fn<CoreRepositories['thoughtBubbles']['findByIds']>();
  const findUserById = jest.fn<CoreRepositories['users']['findById']>();
  const findAssigneesByTicketIds = jest.fn<
    CoreRepositories['ticketCollaboration']['findAssigneesByTicketIds']
  >();

  const repos = {
    thoughtsBoards: { findByIds: findBoardsByIds },
    thoughtBubbles: { findByIds: findBubblesByIds },
    users: { findById: findUserById },
    ticketCollaboration: { findAssigneesByTicketIds },
  } as unknown as CoreRepositories;

  return {
    repos,
    findBoardsByIds,
    findBubblesByIds,
    findUserById,
    findAssigneesByTicketIds,
  };
}

function makeBoard(
  overrides: Partial<ThoughtsBoardEntity> = {},
): ThoughtsBoardEntity {
  return {
    id: 'b1',
    type: 'PERSONAL',
    projectId: null,
    userId: 'u1',
    isPublic: false,
    shareToken: null,
    strings: [],
    seq: 1,
    engineVersion: 2,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeBubble(
  overrides: Partial<ThoughtBubbleEntity> = {},
): ThoughtBubbleEntity {
  return {
    id: 'tb1',
    thoughtsBoardId: 'b1',
    label: 'Bubble 1',
    color: null,
    positionX: 10,
    positionY: 20,
    width: 100,
    height: 100,
    thoughtBubbleId: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeUser(overrides: Partial<UserEntity> = {}): UserEntity {
  return {
    id: 'u1',
    email: 'u1@example.com',
    name: 'User 1',
    image: null,
    emailVerified: true,
    settings: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeAssignee(
  overrides: Partial<TicketAssigneeWithUser> & {
    id: string;
    ticketId: string;
    userId: string;
  },
): TicketAssigneeWithUser {
  return {
    id: overrides.id,
    ticketId: overrides.ticketId,
    userId: overrides.userId,
    user: overrides.user ?? makeUser({ id: overrides.userId }),
  };
}

describe('CoreEntityDataLoaders', () => {
  describe('createCoreEntityDataLoaders', () => {
    it('should batch load boards by id, deduplicate keys, and map nullables', async () => {
      const { repos, findBoardsByIds } = createCoreReposMock();
      findBoardsByIds.mockResolvedValue([
        makeBoard({ id: 'b1', projectId: null, shareToken: 'tok1' }),
        makeBoard({ id: 'b2', type: 'TEAM', projectId: 'p1', userId: null }),
      ]);
      const loaders = createCoreEntityDataLoaders(repos);

      const [res1, res1Dup, res2, res3] = await Promise.all([
        loaders.boardByIdLoader.load('b1'),
        loaders.boardByIdLoader.load('b1'),
        loaders.boardByIdLoader.load('b2'),
        loaders.boardByIdLoader.load('b3'),
      ]);

      expect(findBoardsByIds).toHaveBeenCalledTimes(1);
      expect(findBoardsByIds).toHaveBeenCalledWith(['b1', 'b2', 'b3']);
      expect(res1?.projectId).toBeUndefined();
      expect(res1?.shareToken).toBe('tok1');
      expect(res1Dup).toBe(res1);
      expect(res2?.type).toBe('TEAM');
      expect(res2?.userId).toBeUndefined();
      expect(res3).toBeNull();
    });

    it('should return null for blank board ids without querying', async () => {
      const { repos, findBoardsByIds } = createCoreReposMock();
      const loaders = createCoreEntityDataLoaders(repos);

      expect(await loaders.boardByIdLoader.load('')).toBeNull();
      expect(findBoardsByIds).not.toHaveBeenCalled();
    });

    it('should batch load bubbles by id and handle blank ids', async () => {
      const { repos, findBubblesByIds } = createCoreReposMock();
      findBubblesByIds.mockResolvedValue([
        makeBubble({ id: 'tb1', label: null, color: '#fff', thoughtBubbleId: 'p1' }),
      ]);
      const loaders = createCoreEntityDataLoaders(repos);

      expect(await loaders.bubbleByIdLoader.load('')).toBeNull();
      expect(findBubblesByIds).not.toHaveBeenCalled();

      const [res1, res2] = await Promise.all([
        loaders.bubbleByIdLoader.load('tb1'),
        loaders.bubbleByIdLoader.load('tb2'),
      ]);

      expect(findBubblesByIds).toHaveBeenCalledTimes(1);
      expect(res1?.label).toBeUndefined();
      expect(res1?.color).toBe('#fff');
      expect(res1?.thoughtBubbleId).toBe('p1');
      expect(res2).toBeNull();
    });

    it('should batch load users by id, deduplicate keys, and handle blank ids', async () => {
      const { repos, findUserById } = createCoreReposMock();
      findUserById.mockImplementation(async (id: string) => {
        if (id === 'u1') {
          return makeUser({ id: 'u1', name: null, image: 'https://a.test/1.png' });
        }
        return null;
      });
      const loaders = createCoreEntityDataLoaders(repos);

      expect(await loaders.userByIdLoader.load('')).toBeNull();
      expect(findUserById).not.toHaveBeenCalled();

      const [u1, u1Dup, u2] = await Promise.all([
        loaders.userByIdLoader.load('u1'),
        loaders.userByIdLoader.load('u1'),
        loaders.userByIdLoader.load('u2'),
      ]);

      expect(findUserById).toHaveBeenCalledTimes(2);
      expect(u1?.name).toBeUndefined();
      expect(u1?.image).toBe('https://a.test/1.png');
      expect(u1Dup).toBe(u1);
      expect(u2).toBeNull();
    });

    it('should batch load assignees by ticket id, deduplicate keys, and map users', async () => {
      const { repos, findAssigneesByTicketIds } = createCoreReposMock();
      const alice = makeAssignee({
        id: 'ta1',
        ticketId: 't1',
        userId: 'u1',
      });
      const bob = makeAssignee({
        id: 'ta2',
        ticketId: 't1',
        userId: 'u2',
        user: makeUser({
          id: 'u2',
          email: 'bob@example.com',
          name: null,
          image: 'https://example.com/bob.png',
          emailVerified: false,
        }),
      });
      findAssigneesByTicketIds.mockResolvedValue([alice, bob]);
      const loaders = createCoreEntityDataLoaders(repos);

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
            name: 'User 1',
            image: undefined,
            emailVerified: true,
            createdAt: NOW,
            updatedAt: NOW,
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
            createdAt: NOW,
            updatedAt: NOW,
          },
        },
      ]);
      expect(t1Dup).toBe(t1First);
      expect(t2Empty).toEqual([]);
    });

    it('should return empty arrays without querying when all ticket ids are blank', async () => {
      const { repos, findAssigneesByTicketIds } = createCoreReposMock();
      const loaders = createCoreEntityDataLoaders(repos);

      const [blankResult, emptyMany] = await Promise.all([
        loaders.assigneesByTicketIdLoader.load(''),
        loaders.assigneesByTicketIdLoader.loadMany([]),
      ]);

      expect(blankResult).toEqual([]);
      expect(emptyMany).toEqual([]);
      expect(findAssigneesByTicketIds).not.toHaveBeenCalled();
    });
  });

  describe('getCoreEntityDataLoaders request scoping', () => {
    it('should scope loaders per context.req, per direct context object, and per fallback repos instance', () => {
      const { repos: reposA } = createCoreReposMock();
      const { repos: reposB } = createCoreReposMock();
      const contextA = { req: { id: 'coreReqA' } };
      const contextB = { req: { id: 'coreReqB' } };
      const directContext = { id: 'direct' };

      const reqA1 = getCoreEntityDataLoaders(reposA, contextA);
      const reqA2 = getCoreEntityDataLoaders(reposA, contextA);
      const reqB = getCoreEntityDataLoaders(reposA, contextB);
      const direct1 = getCoreEntityDataLoaders(reposA, directContext);
      const direct2 = getCoreEntityDataLoaders(reposA, directContext);

      expect(reqA1).toBe(reqA2);
      expect(reqA1).not.toBe(reqB);
      expect(direct1).toBe(direct2);
      expect(direct1).not.toBe(reqA1);

      const fallbackA1 = getCoreEntityDataLoaders(reposA);
      const fallbackA2 = getCoreEntityDataLoaders(reposA);
      const fallbackB = getCoreEntityDataLoaders(reposB);

      expect(fallbackA1).toBe(fallbackA2);
      expect(fallbackA1).not.toBe(fallbackB);
    });
  });
});
