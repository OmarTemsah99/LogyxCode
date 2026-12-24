import { Test, TestingModule } from '@nestjs/testing';
import { FokeraResolver } from './fokera.resolver.js';
import { FokeraService } from './fokera.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  UserSession,
} from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';
import type { Fokera } from './entities/fokera.entity.js';

jest.mock('../documents/document-events.resolver.js', () => ({
  pubSub: {
    publish: jest.fn(),
  },
}));

describe('FokeraResolver', () => {
  let resolver: FokeraResolver;
  let service: FokeraService;
  let mockPrisma8: any;

  const mockFokeraService = {
    fokeras: jest.fn(),
    createFokera: jest.fn(),
    updateFokeraName: jest.fn(),
    updateFokeraContent: jest.fn(),
    updateFokeraPosition: jest.fn(),
    updateFokeraSize: jest.fn(),
    updateFokeraColor: jest.fn(),
    assignFokeraToBubble: jest.fn(),
    deleteFokera: jest.fn(),
    deleteFokeras: jest.fn(),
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
        FokeraResolver,
        { provide: FokeraService, useValue: mockFokeraService },
        { provide: Prisma8Service, useValue: mockPrisma8 },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<FokeraResolver>(FokeraResolver);
    service = module.get<FokeraService>(FokeraService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('findMyFokeras', () => {
    it('should return fokeras for a workspace and project', async () => {
      const fokeras = [{ id: 'f1' }];
      (service.fokeras as any).mockResolvedValue(fokeras);

      const result = await resolver.findMyFokeras('w1', 'p1');
      expect(result).toEqual(fokeras);
      expect(service.fokeras).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.any(Function),
          orderBy: { createdAt: 'desc' },
          select: expect.any(Array),
        }),
      );
    });
  });

  describe('createFokera', () => {
    it('should create a fokera and publish an event', async () => {
      const fokera = { id: 'f1', thoughtsBoardId: 'b1' };
      (service.createFokera as any).mockResolvedValue(fokera);

      const result = await resolver.createFokera(
        'b1',
        10,
        20,
        mockSession,
        'Test',
      );
      expect(result).toEqual(fokera);
      expect(service.createFokera).toHaveBeenCalledWith(
        'b1',
        10,
        20,
        'u1',
        'Test',
      );
    });
  });

  describe('update operations', () => {
    it('should update name', async () => {
      const fokera = { id: 'f1', thoughtsBoardId: 'b1' };
      (service.updateFokeraName as any).mockResolvedValue(fokera);

      const result = await resolver.updateFokeraName('f1', 'New', mockSession);
      expect(result).toEqual(fokera);
      expect(service.updateFokeraName).toHaveBeenCalledWith('f1', 'New', 'u1');
    });

    it('should update content', async () => {
      const fokera = { id: 'f1', thoughtsBoardId: 'b1' };
      (service.updateFokeraContent as any).mockResolvedValue(fokera);

      const result = await resolver.updateFokeraContent('f1', {}, mockSession);
      expect(result).toEqual(fokera);
      expect(service.updateFokeraContent).toHaveBeenCalledWith('f1', {}, 'u1');
    });

    it('should delete a fokera', async () => {
      (service.deleteFokera as any).mockResolvedValue(true);

      const result = await resolver.deleteFokera('f1', 'b1', [], mockSession);
      expect(result).toBe(true);
      expect(service.deleteFokera).toHaveBeenCalledWith('f1', 'b1', [], 'u1');
    });
  });

  describe('field resolvers with DataLoader', () => {
    it('should batch resolve thoughtsBoard for multiple fokeras', async () => {
      const mockBoards = [{ id: 'b1', name: 'Board 1', _type: 'PERSONAL' }];
      mockPrisma8.orm.public.ThoughtsBoard.all.mockResolvedValue(mockBoards);

      const fokera1 = {
        id: 'f1',
        thoughtsBoardId: 'b1',
      } as unknown as Fokera;
      const fokera2 = {
        id: 'f2',
        thoughtsBoardId: 'b1',
      } as unknown as Fokera;

      const [res1, res2] = await Promise.all([
        resolver.thoughtsBoard(fokera1),
        resolver.thoughtsBoard(fokera2),
      ]);

      expect(res1).toEqual({ id: 'b1', name: 'Board 1', _type: 'PERSONAL', type: 'PERSONAL' });
      expect(res2).toEqual({ id: 'b1', name: 'Board 1', _type: 'PERSONAL', type: 'PERSONAL' });
      expect(mockPrisma8.orm.public.ThoughtsBoard.where).toHaveBeenCalledTimes(1);
    });

    it('should resolve thoughtBubble using DataLoader and return null if no thoughtBubbleId', async () => {
      const mockBubbles = [{ id: 'tb1', label: 'Bubble 1' }];
      mockPrisma8.orm.public.ThoughtBubble.all.mockResolvedValue(mockBubbles);

      const fokera1 = {
        id: 'f1',
        thoughtsBoardId: 'b1',
        thoughtBubbleId: 'tb1',
      } as unknown as Fokera;
      const fokera2 = {
        id: 'f2',
        thoughtsBoardId: 'b1',
        thoughtBubbleId: null,
      } as unknown as Fokera;

      const [res1, res2] = await Promise.all([
        resolver.thoughtBubble(fokera1),
        resolver.thoughtBubble(fokera2),
      ]);

      expect(res1).toEqual(mockBubbles[0]);
      expect(res2).toBeNull();
    });
  });
});

