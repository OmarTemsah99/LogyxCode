import { Test, TestingModule } from '@nestjs/testing';
import { ThoughtsBoardResolver } from './thoughts-board.resolver.js';
import { ThoughtsBoardService } from './thoughts-board.service.js';
import { PrismaService } from '../prisma.service.js';
import { DataloaderService } from '../dataloader/dataloader.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('../documents/document-events.resolver.js', () => ({
  pubSub: {
    publish: jest.fn(),
  },
}));

const mockDataloaderService = {
  createFokerasByBoardIdLoader: jest.fn().mockReturnValue({ load: jest.fn() }),
  createBubblesByBoardIdLoader: jest.fn().mockReturnValue({ load: jest.fn() }),
};

describe('ThoughtsBoardResolver', () => {
  let resolver: ThoughtsBoardResolver;
  let service: ThoughtsBoardService;

  const mockThoughtsBoardService: Partial<
    Record<keyof ThoughtsBoardService, jest.Mock>
  > = {
    findByShareToken: jest.fn(),
    getOrCreateBoard: jest.fn(),
    getOrCreatePersonalBoard: jest.fn(),
    updateStrings: jest.fn(),
    toggleBoardPublic: jest.fn(),
    importFromPersonalBoard: jest.fn(),
    clearBoard: jest.fn(),
  };

  const mockPrisma = {
    project: {
      findUnique: (jest.fn() as any).mockResolvedValue({
        organizationId: 'org1',
      }),
    },
    member: {
      findFirst: (jest.fn() as any).mockResolvedValue({ id: 'member1' }),
    },
    fokera: { findMany: jest.fn() },
    thoughtBubble: { findMany: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ThoughtsBoardResolver,
        { provide: ThoughtsBoardService, useValue: mockThoughtsBoardService },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: DataloaderService, useValue: mockDataloaderService },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<ThoughtsBoardResolver>(ThoughtsBoardResolver);
    service = module.get<ThoughtsBoardService>(ThoughtsBoardService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('thoughtsBoard', () => {
    it('should return board by share token', async () => {
      const board = { id: 'b1' };
      (service.findByShareToken as any).mockResolvedValue(board);

      const result = await resolver.thoughtsBoard(
        {} as any,
        undefined,
        'token',
      );
      expect(result).toEqual(board);
      expect(service.findByShareToken).toHaveBeenCalledWith('token');
    });

    it('should return board by project id', async () => {
      const board = { id: 'b1' };
      (service.getOrCreateBoard as any).mockResolvedValue(board);
      const mockSession = { user: { id: 'user1' } };
      jest
        .spyOn(resolver as any, 'assertCanAccessProject')
        .mockResolvedValue(undefined);

      const result = await resolver.thoughtsBoard(
        mockSession as any,
        'p1',
        undefined,
      );
      expect(result).toEqual(board);
      expect(service.getOrCreateBoard).toHaveBeenCalledWith('p1');
      expect((resolver as any).assertCanAccessProject).toHaveBeenCalledWith(
        'p1',
        'user1',
      );
    });

    it('should throw error if neither provided', async () => {
      await expect(resolver.thoughtsBoard({} as any)).rejects.toThrow(
        'Either projectId or shareToken must be provided',
      );
    });
  });

  describe('personalThoughtsBoard', () => {
    it('should return personal board', async () => {
      const board = { id: 'b1' };
      (service.getOrCreatePersonalBoard as any).mockResolvedValue(board);
      const session = { user: { id: 'u1' } };

      const result = await resolver.personalThoughtsBoard(session as any);
      expect(result).toEqual(board);
      expect(service.getOrCreatePersonalBoard).toHaveBeenCalledWith('u1');
    });
  });

  describe('mutations', () => {
    const session = { user: { id: 'u1', name: 'User' } };

    it('updateBoardStrings should call service and publish', async () => {
      const board = { id: 'b1' };
      (service.updateStrings as any).mockResolvedValue(board);
      const result = await resolver.updateBoardStrings(
        'b1',
        [],
        session as any,
      );
      expect(result).toEqual(board);
    });

    it('toggleBoardPublic should call service and publish', async () => {
      const board = { id: 'b1' };
      (service.toggleBoardPublic as any).mockResolvedValue(board);
      const result = await resolver.toggleBoardPublic(
        'b1',
        true,
        session as any,
      );
      expect(result).toEqual(board);
    });

    it('importFromPersonalBoard should call service and publish', async () => {
      const board = { id: 'b1' };
      (service.importFromPersonalBoard as any).mockResolvedValue(board);
      const result = await resolver.importFromPersonalBoard(
        session as any,
        'p1',
        [],
        [],
      );
      expect(result).toEqual(board);
    });

    it('clearBoard should call service and publish', async () => {
      (service.clearBoard as any).mockResolvedValue(true);
      const result = await resolver.clearBoard('b1', session as any);
      expect(result).toBe(true);
    });
  });
});
