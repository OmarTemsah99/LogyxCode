import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import type {
  ActorContext,
  CoreRepositories,
  ThoughtsBoardEntity,
} from '@logyx/core';
import { CORE_REPOSITORIES } from '../core/core.tokens.js';
import { DataloaderService } from '../dataloader/dataloader.service.js';
import type { ThoughtBubble } from './entities/thought-bubble.entity.js';
import { ThoughtBubbleResolver } from './thought-bubble.resolver.js';
import { ThoughtBubbleService } from './thought-bubble.service.js';

describe('ThoughtBubbleResolver', () => {
  let resolver: ThoughtBubbleResolver;
  let mockThoughtBubbleService: Record<keyof ThoughtBubbleService, jest.Mock>;
  let mockRepos: {
    thoughtsBoards: { findByIds: jest.Mock };
  };
  let mockFokerasLoader: { load: jest.Mock };
  let mockSubBubblesLoader: { load: jest.Mock };
  let mockDataloaderService: {
    createFokerasByBubbleIdLoader: jest.Mock;
    createSubBubblesByBubbleIdLoader: jest.Mock;
  };

  const mockSession = {
    user: {
      id: 'u1',
      name: 'User',
      email: 'u1@example.com',
      emailVerified: true,
    },
    session: { id: 's1', activeOrganizationId: 'org-1' },
  } as unknown as UserSession;

  const expectedActor: ActorContext = {
    userId: 'u1',
    name: 'User',
    email: 'u1@example.com',
    emailVerified: true,
    activeOrganizationId: 'org-1',
    mode: 'cloud',
    readOnly: false,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockFokerasLoader = { load: jest.fn() };
    mockSubBubblesLoader = { load: jest.fn() };
    mockDataloaderService = {
      createFokerasByBubbleIdLoader: jest
        .fn()
        .mockReturnValue(mockFokerasLoader),
      createSubBubblesByBubbleIdLoader: jest
        .fn()
        .mockReturnValue(mockSubBubblesLoader),
    };
    mockThoughtBubbleService = {
      getById: jest.fn(),
      createThoughtBubble: jest.fn(),
      updateThoughtBubble: jest.fn(),
      updateThoughtBubblePosition: jest.fn(),
      updateThoughtBubbleSize: jest.fn(),
      deleteThoughtBubble: jest.fn(),
      deleteThoughtBubbles: jest.fn(),
    };
    mockRepos = {
      thoughtsBoards: { findByIds: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ThoughtBubbleResolver,
        { provide: ThoughtBubbleService, useValue: mockThoughtBubbleService },
        {
          provide: CORE_REPOSITORIES,
          useValue: mockRepos as unknown as CoreRepositories,
        },
        { provide: DataloaderService, useValue: mockDataloaderService },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<ThoughtBubbleResolver>(ThoughtBubbleResolver);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('createThoughtBubble', () => {
    it('should create a thought bubble with actor context', async () => {
      const bubble = { id: 'tb1', thoughtsBoardId: 'b1' };
      mockThoughtBubbleService.createThoughtBubble.mockResolvedValue(
        bubble as never,
      );

      const result = await resolver.createThoughtBubble(
        'b1',
        10,
        20,
        mockSession,
        'Test',
        'tb_parent',
        { req: { apiKeyReadOnly: true } },
      );
      expect(result).toEqual(bubble);
      expect(mockThoughtBubbleService.createThoughtBubble).toHaveBeenCalledWith(
        'b1',
        10,
        20,
        { ...expectedActor, readOnly: true },
        'Test',
        'tb_parent',
      );
    });
  });

  describe('update operations', () => {
    const bubble = { id: 'tb1', thoughtsBoardId: 'b1' };

    it('should update thought bubble with actor context', async () => {
      mockThoughtBubbleService.updateThoughtBubble.mockResolvedValue(
        bubble as never,
      );
      const result = await resolver.updateThoughtBubble(
        'tb1',
        mockSession,
        'NewLabel',
        '#fff',
        'parent1',
      );
      expect(result).toEqual(bubble);
      expect(mockThoughtBubbleService.updateThoughtBubble).toHaveBeenCalledWith(
        'tb1',
        expectedActor,
        'NewLabel',
        '#fff',
        'parent1',
      );
    });

    it('should update position with actor context', async () => {
      mockThoughtBubbleService.updateThoughtBubblePosition.mockResolvedValue(
        bubble as never,
      );
      const result = await resolver.updateThoughtBubblePosition(
        'tb1',
        10,
        20,
        mockSession,
        'parent1',
      );
      expect(result).toEqual(bubble);
      expect(
        mockThoughtBubbleService.updateThoughtBubblePosition,
      ).toHaveBeenCalledWith('tb1', 10, 20, expectedActor, 'parent1');
    });

    it('should update size with actor context', async () => {
      mockThoughtBubbleService.updateThoughtBubbleSize.mockResolvedValue(
        bubble as never,
      );
      const result = await resolver.updateThoughtBubbleSize(
        'tb1',
        800,
        600,
        mockSession,
      );
      expect(result).toEqual(bubble);
      expect(
        mockThoughtBubbleService.updateThoughtBubbleSize,
      ).toHaveBeenCalledWith('tb1', 800, 600, expectedActor);
    });
  });

  describe('delete operations', () => {
    it('should delete a bubble with actor context', async () => {
      mockThoughtBubbleService.deleteThoughtBubble.mockResolvedValue(
        true as never,
      );

      const result = await resolver.deleteThoughtBubble(
        'tb1',
        true,
        mockSession,
      );
      expect(result).toBe(true);
      expect(mockThoughtBubbleService.deleteThoughtBubble).toHaveBeenCalledWith(
        'tb1',
        true,
        expectedActor,
      );
    });

    it('should delete multiple bubbles with actor context', async () => {
      mockThoughtBubbleService.deleteThoughtBubbles.mockResolvedValue(
        true as never,
      );

      const result = await resolver.deleteThoughtBubbles(
        ['tb1', 'tb2'],
        true,
        mockSession,
      );
      expect(result).toBe(true);
      expect(
        mockThoughtBubbleService.deleteThoughtBubbles,
      ).toHaveBeenCalledWith(['tb1', 'tb2'], true, expectedActor);
    });
  });

  describe('field resolvers', () => {
    it('should batch resolve thoughtsBoard via core DataLoader', async () => {
      const updatedAt = new Date('2026-01-01T00:00:00.000Z');
      const board: ThoughtsBoardEntity = {
        id: 'b1',
        type: 'PERSONAL',
        projectId: null,
        userId: 'u1',
        isPublic: false,
        shareToken: null,
        strings: [],
        seq: 1,
        engineVersion: 2,
        updatedAt,
      };
      mockRepos.thoughtsBoards.findByIds.mockResolvedValue([board] as never);

      const reqContext = { req: {} };
      const bubble1 = {
        id: 'tb1',
        thoughtsBoardId: 'b1',
      } as unknown as ThoughtBubble;
      const bubble2 = {
        id: 'tb2',
        thoughtsBoardId: 'b1',
      } as unknown as ThoughtBubble;

      const [res1, res2] = await Promise.all([
        resolver.thoughtsBoard(bubble1, reqContext),
        resolver.thoughtsBoard(bubble2, reqContext),
      ]);

      expect(res1).toEqual({
        id: 'b1',
        type: 'PERSONAL',
        projectId: undefined,
        userId: 'u1',
        isPublic: false,
        shareToken: undefined,
        strings: [],
        seq: 1,
        engineVersion: 2,
        updatedAt,
      });
      expect(res2).toEqual(res1);
      expect(mockRepos.thoughtsBoards.findByIds).toHaveBeenCalledTimes(1);
      expect(mockRepos.thoughtsBoards.findByIds).toHaveBeenCalledWith(['b1']);
    });

    it('should delegate fokeras and subBubbles to DataloaderService loaders', async () => {
      const bubble = {
        id: 'tb1',
        thoughtsBoardId: 'b1',
      } as unknown as ThoughtBubble;
      mockFokerasLoader.load.mockResolvedValue([{ id: 'f1' }] as never);
      mockSubBubblesLoader.load.mockResolvedValue([{ id: 'tb2' }] as never);

      expect(await resolver.fokeras(bubble)).toEqual([{ id: 'f1' }]);
      expect(await resolver.subBubbles(bubble)).toEqual([{ id: 'tb2' }]);
      expect(mockFokerasLoader.load).toHaveBeenCalledWith('tb1');
      expect(mockSubBubblesLoader.load).toHaveBeenCalledWith('tb1');
    });
  });
});
