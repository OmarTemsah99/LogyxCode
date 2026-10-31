import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import {
  createEntityDataLoaders,
  getEntityDataLoaders,
} from './entity-dataloaders.js';
import { createPrisma8Mock } from '../../test-utils/prisma.mock.js';
import type { Prisma8Service } from '../../prisma8.service.js';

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
});
