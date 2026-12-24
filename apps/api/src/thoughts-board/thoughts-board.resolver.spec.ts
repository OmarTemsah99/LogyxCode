import { Test, TestingModule } from '@nestjs/testing';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { toActorContext } from '../core/actor-context.helper.js';
import { DataloaderService } from '../dataloader/dataloader.service.js';
import type { ThoughtsBoard } from './entities/thoughts-board.entity.js';
import { ThoughtsBoardResolver } from './thoughts-board.resolver.js';
import { ThoughtsBoardService } from './thoughts-board.service.js';

const mockFokerasLoader = { load: jest.fn<() => Promise<unknown[]>>() };
const mockBubblesLoader = { load: jest.fn<() => Promise<unknown[]>>() };

const mockDataloaderService = {
  createFokerasByBoardIdLoader: jest.fn().mockReturnValue(mockFokerasLoader),
  createBubblesByBoardIdLoader: jest.fn().mockReturnValue(mockBubblesLoader),
};

describe('ThoughtsBoardResolver', () => {
  let resolver: ThoughtsBoardResolver;

  const mockThoughtsBoardService = {
    findByShareToken: jest.fn<ThoughtsBoardService['findByShareToken']>(),
    getBoardByProject: jest.fn<ThoughtsBoardService['getBoardByProject']>(),
    getOrCreateBoard: jest.fn<ThoughtsBoardService['getOrCreateBoard']>(),
    getOrCreatePersonalBoard:
      jest.fn<ThoughtsBoardService['getOrCreatePersonalBoard']>(),
    updateStrings: jest.fn<ThoughtsBoardService['updateStrings']>(),
    toggleBoardPublic: jest.fn<ThoughtsBoardService['toggleBoardPublic']>(),
    importFromPersonalBoard:
      jest.fn<ThoughtsBoardService['importFromPersonalBoard']>(),
    clearBoard: jest.fn<ThoughtsBoardService['clearBoard']>(),
  };

  const session = {
    user: { id: 'u1', name: 'User', email: 'u1@logyx.dev', emailVerified: true },
    session: { activeOrganizationId: 'org-1' },
  } as unknown as UserSession;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ThoughtsBoardResolver,
        { provide: ThoughtsBoardService, useValue: mockThoughtsBoardService },
        { provide: DataloaderService, useValue: mockDataloaderService },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<ThoughtsBoardResolver>(ThoughtsBoardResolver);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('thoughtsBoard', () => {
    it('should return board by share token anonymously', async () => {
      const board = { id: 'b1' } as unknown as Awaited<
        ReturnType<ThoughtsBoardService['findByShareToken']>
      >;
      mockThoughtsBoardService.findByShareToken.mockResolvedValueOnce(board);

      const result = await resolver.thoughtsBoard(
        undefined,
        undefined,
        'token',
      );
      expect(result).toEqual(board);
      expect(mockThoughtsBoardService.findByShareToken).toHaveBeenCalledWith(
        'token',
      );
    });

    it('should reject projectId lookup when unauthenticated', async () => {
      await expect(resolver.thoughtsBoard(undefined, 'p1')).rejects.toThrow(
        'Unauthorized',
      );
      expect(mockThoughtsBoardService.getOrCreateBoard).not.toHaveBeenCalled();
    });

    it('should return board by project id with ActorContext', async () => {
      const board = { id: 'b1' } as unknown as Awaited<
        ReturnType<ThoughtsBoardService['getOrCreateBoard']>
      >;
      mockThoughtsBoardService.getOrCreateBoard.mockResolvedValueOnce(board);

      const result = await resolver.thoughtsBoard(session, 'p1', undefined);
      expect(result).toEqual(board);
      expect(mockThoughtsBoardService.getOrCreateBoard).toHaveBeenCalledWith(
        'p1',
        toActorContext(session),
      );
    });

    it('should verify project access before falling back to shareToken', async () => {
      const shared = { id: 'shared-b1' } as unknown as Awaited<
        ReturnType<ThoughtsBoardService['findByShareToken']>
      >;
      mockThoughtsBoardService.getBoardByProject.mockResolvedValueOnce(null);
      mockThoughtsBoardService.findByShareToken.mockResolvedValueOnce(shared);

      const result = await resolver.thoughtsBoard(session, 'p1', 'tok-1');
      expect(result).toEqual(shared);
      expect(mockThoughtsBoardService.getBoardByProject).toHaveBeenCalledWith(
        'p1',
        toActorContext(session),
      );
      expect(mockThoughtsBoardService.findByShareToken).toHaveBeenCalledWith(
        'tok-1',
      );
    });

    it('should throw BAD_REQUEST if neither projectId nor shareToken is provided', async () => {
      await expect(resolver.thoughtsBoard(undefined)).rejects.toThrow(
        'Either projectId or shareToken must be provided',
      );
    });
  });

  describe('queries and mutations', () => {
    it('personalThoughtsBoard passes ActorContext', async () => {
      const board = { id: 'pb1' } as unknown as Awaited<
        ReturnType<ThoughtsBoardService['getOrCreatePersonalBoard']>
      >;
      mockThoughtsBoardService.getOrCreatePersonalBoard.mockResolvedValueOnce(
        board,
      );

      const result = await resolver.personalThoughtsBoard(session);
      expect(result).toEqual(board);
      expect(
        mockThoughtsBoardService.getOrCreatePersonalBoard,
      ).toHaveBeenCalledWith('u1', toActorContext(session));
    });

    it('updateBoardStrings delegates with ActorContext', async () => {
      const board = { id: 'b1' } as unknown as Awaited<
        ReturnType<ThoughtsBoardService['updateStrings']>
      >;
      mockThoughtsBoardService.updateStrings.mockResolvedValueOnce(board);

      const result = await resolver.updateBoardStrings('b1', [], session);
      expect(result).toEqual(board);
      expect(mockThoughtsBoardService.updateStrings).toHaveBeenCalledWith(
        'b1',
        [],
        'u1',
        toActorContext(session),
      );
    });

    it('toggleBoardPublic delegates with ActorContext', async () => {
      const board = { id: 'b1', isPublic: true } as unknown as Awaited<
        ReturnType<ThoughtsBoardService['toggleBoardPublic']>
      >;
      mockThoughtsBoardService.toggleBoardPublic.mockResolvedValueOnce(board);

      const result = await resolver.toggleBoardPublic('b1', true, session);
      expect(result).toEqual(board);
      expect(mockThoughtsBoardService.toggleBoardPublic).toHaveBeenCalledWith(
        'b1',
        'u1',
        true,
        toActorContext(session),
      );
    });

    it('importFromPersonalBoard delegates directly without Prisma lookup', async () => {
      const board = { id: 'tb1' } as unknown as Awaited<
        ReturnType<ThoughtsBoardService['importFromPersonalBoard']>
      >;
      mockThoughtsBoardService.importFromPersonalBoard.mockResolvedValueOnce(
        board,
      );

      const result = await resolver.importFromPersonalBoard(
        session,
        'p1',
        ['f1'],
        ['bub1'],
      );
      expect(result).toEqual(board);
      expect(
        mockThoughtsBoardService.importFromPersonalBoard,
      ).toHaveBeenCalledWith(
        'u1',
        'p1',
        ['f1'],
        ['bub1'],
        toActorContext(session),
      );
    });

    it('clearBoard delegates with ActorContext', async () => {
      mockThoughtsBoardService.clearBoard.mockResolvedValueOnce(true);

      const result = await resolver.clearBoard('b1', session);
      expect(result).toBe(true);
      expect(mockThoughtsBoardService.clearBoard).toHaveBeenCalledWith(
        'b1',
        'u1',
        toActorContext(session),
      );
    });

    it('fokeras and bubbles resolve fields use dataloaders', async () => {
      mockFokerasLoader.load.mockResolvedValueOnce([{ id: 'f1' }]);
      mockBubblesLoader.load.mockResolvedValueOnce([{ id: 'bub1' }]);

      const parent = { id: 'b1' } as ThoughtsBoard;
      await expect(resolver.fokeras(parent)).resolves.toEqual([{ id: 'f1' }]);
      await expect(resolver.bubbles(parent)).resolves.toEqual([{ id: 'bub1' }]);
      expect(mockFokerasLoader.load).toHaveBeenCalledWith('b1');
      expect(mockBubblesLoader.load).toHaveBeenCalledWith('b1');
    });
  });
});
