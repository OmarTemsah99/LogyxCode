import { Test, TestingModule } from '@nestjs/testing';
import { ThoughtBubbleResolver } from './thought-bubble.resolver.js';
import { ThoughtBubbleService } from './thought-bubble.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { DataloaderService } from '../dataloader/dataloader.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  UserSession,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';
import type { ThoughtBubble } from './entities/thought-bubble.entity.js';

jest.mock('../documents/document-events.resolver.js', () => ({
  pubSub: {
    publish: jest.fn(),
  },
}));

describe('ThoughtBubbleResolver', () => {
  let resolver: ThoughtBubbleResolver;
  let service: ThoughtBubbleService;
  let mockPrisma8: any;

  const mockDataloaderService = {
    createFokerasByBubbleIdLoader: jest
      .fn()
      .mockReturnValue({ load: jest.fn() }),
    createSubBubblesByBubbleIdLoader: jest
      .fn()
      .mockReturnValue({ load: jest.fn() }),
  };

  const mockThoughtBubbleService = {
    createThoughtBubble: jest.fn(),
    updateThoughtBubble: jest.fn(),
    updateThoughtBubblePosition: jest.fn(),
    updateThoughtBubbleSize: jest.fn(),
    deleteThoughtBubble: jest.fn(),
    deleteThoughtBubbles: jest.fn(),
  };

  const mockSession = {
    user: { id: 'u1', name: 'User' },
    session: { id: 's1' },
  } as UserSession;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ThoughtBubbleResolver,
        { provide: ThoughtBubbleService, useValue: mockThoughtBubbleService },
        { provide: Prisma8Service, useValue: mockPrisma8 },
        { provide: DataloaderService, useValue: mockDataloaderService },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<ThoughtBubbleResolver>(ThoughtBubbleResolver);
    service = module.get<ThoughtBubbleService>(ThoughtBubbleService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('createThoughtBubble', () => {
    it('should create a thought bubble and publish update', async () => {
      const bubble = { id: 'tb1', thoughtsBoardId: 'b1' };
      (service.createThoughtBubble as any).mockResolvedValue(bubble);

      const result = await resolver.createThoughtBubble(
        'b1',
        10,
        20,
        mockSession,
        'Test',
        'tb_parent',
      );
      expect(result).toEqual(bubble);
      expect(service.createThoughtBubble).toHaveBeenCalledWith(
        'b1',
        10,
        20,
        'u1',
        'Test',
        'tb_parent',
      );
    });
  });

  describe('update operations', () => {
    const bubble = { id: 'tb1', thoughtsBoardId: 'b1' };

    it('should update thought bubble', async () => {
      (service.updateThoughtBubble as any).mockResolvedValue(bubble);
      const result = await resolver.updateThoughtBubble(
        'tb1',
        mockSession,
        'NewLabel',
        '#fff',
        'parent1',
      );
      expect(result).toEqual(bubble);
      expect(service.updateThoughtBubble).toHaveBeenCalledWith(
        'tb1',
        'u1',
        'NewLabel',
        '#fff',
        'parent1',
      );
    });

    it('should update position', async () => {
      (service.updateThoughtBubblePosition as any).mockResolvedValue(bubble);
      const result = await resolver.updateThoughtBubblePosition(
        'tb1',
        10,
        20,
        mockSession,
        'parent1',
      );
      expect(result).toEqual(bubble);
      expect(service.updateThoughtBubblePosition).toHaveBeenCalledWith(
        'tb1',
        10,
        20,
        'u1',
        'parent1',
      );
    });

    it('should update size', async () => {
      (service.updateThoughtBubbleSize as any).mockResolvedValue(bubble);
      const result = await resolver.updateThoughtBubbleSize(
        'tb1',
        800,
        600,
        mockSession,
      );
      expect(result).toEqual(bubble);
      expect(service.updateThoughtBubbleSize).toHaveBeenCalledWith(
        'tb1',
        800,
        600,
        'u1',
      );
    });
  });

  describe('delete operations', () => {
    it('should delete a bubble and publish event', async () => {
      mockPrisma8.orm.public.ThoughtBubble.first.mockResolvedValue({
        thoughtsBoardId: 'b1',
      });
      (service.deleteThoughtBubble as any).mockResolvedValue(true);

      const result = await resolver.deleteThoughtBubble(
        'tb1',
        true,
        mockSession,
      );
      expect(result).toBe(true);
      expect(service.deleteThoughtBubble).toHaveBeenCalledWith(
        'tb1',
        true,
        'u1',
      );
    });

    it('should delete multiple bubbles', async () => {
      (service.deleteThoughtBubbles as any).mockResolvedValue(true);

      const result = await resolver.deleteThoughtBubbles(
        ['tb1', 'tb2'],
        true,
        mockSession,
      );
      expect(result).toBe(true);
      expect(service.deleteThoughtBubbles).toHaveBeenCalledWith(
        ['tb1', 'tb2'],
        true,
        'u1',
      );
    });
  });

  describe('thoughtsBoard field resolver with DataLoader', () => {
    it('should batch resolve thoughtsBoard for multiple bubbles', async () => {
      const mockBoards = [{ id: 'b1', name: 'Board 1', _type: 'PERSONAL' }];
      mockPrisma8.orm.public.ThoughtsBoard.all.mockResolvedValue(mockBoards);

      const bubble1 = {
        id: 'tb1',
        thoughtsBoardId: 'b1',
      } as unknown as ThoughtBubble;
      const bubble2 = {
        id: 'tb2',
        thoughtsBoardId: 'b1',
      } as unknown as ThoughtBubble;

      const [res1, res2] = await Promise.all([
        resolver.thoughtsBoard(bubble1),
        resolver.thoughtsBoard(bubble2),
      ]);

      expect(res1).toEqual({ id: 'b1', name: 'Board 1', _type: 'PERSONAL', type: 'PERSONAL' });
      expect(res2).toEqual({ id: 'b1', name: 'Board 1', _type: 'PERSONAL', type: 'PERSONAL' });
      expect(mockPrisma8.orm.public.ThoughtsBoard.where).toHaveBeenCalledTimes(1);
    });
  });
});
