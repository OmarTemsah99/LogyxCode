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
  ThoughtBubbleEntity,
  ThoughtsBoardEntity,
} from '@logyx/core';
import { CORE_REPOSITORIES } from '../core/core.tokens.js';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import type { Fokera } from './entities/fokera.entity.js';
import { FokeraResolver } from './fokera.resolver.js';
import { FokeraService } from './fokera.service.js';

describe('FokeraResolver', () => {
  let resolver: FokeraResolver;
  let mockFokeraService: Record<keyof FokeraService, jest.Mock>;
  let mockRepos: {
    thoughtsBoards: { findByIds: jest.Mock };
    thoughtBubbles: { findByIds: jest.Mock };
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
    mockFokeraService = {
      listByWorkspace: jest.fn(),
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
    mockRepos = {
      thoughtsBoards: { findByIds: jest.fn() },
      thoughtBubbles: { findByIds: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FokeraResolver,
        { provide: FokeraService, useValue: mockFokeraService },
        {
          provide: CORE_REPOSITORIES,
          useValue: mockRepos as unknown as CoreRepositories,
        },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<FokeraResolver>(FokeraResolver);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('findMyFokeras', () => {
    it('should call listByWorkspace excluding content with actor context', async () => {
      const fokeras = [{ id: 'f1' }];
      mockFokeraService.listByWorkspace.mockResolvedValue(fokeras as never);

      const result = await resolver.findMyFokeras('w1', 'p1', mockSession, {
        req: { apiKeyReadOnly: true },
      });
      expect(result).toEqual(fokeras);
      expect(mockFokeraService.listByWorkspace).toHaveBeenCalledWith(
        'w1',
        'p1',
        false,
        { ...expectedActor, readOnly: true },
      );
    });
  });

  describe('mutations', () => {
    const fokera = { id: 'f1', thoughtsBoardId: 'b1' };

    it('should delegate createFokera with actor context', async () => {
      mockFokeraService.createFokera.mockResolvedValue(fokera as never);

      const result = await resolver.createFokera(
        'b1',
        10,
        20,
        mockSession,
        'Test',
      );
      expect(result).toEqual(fokera);
      expect(mockFokeraService.createFokera).toHaveBeenCalledWith(
        'b1',
        10,
        20,
        expectedActor,
        'Test',
      );
    });

    it('should delegate updateFokeraName with actor context', async () => {
      mockFokeraService.updateFokeraName.mockResolvedValue(fokera as never);

      const result = await resolver.updateFokeraName('f1', 'New', mockSession);
      expect(result).toEqual(fokera);
      expect(mockFokeraService.updateFokeraName).toHaveBeenCalledWith(
        'f1',
        'New',
        expectedActor,
      );
    });

    it('should delegate updateFokeraContent with actor context', async () => {
      mockFokeraService.updateFokeraContent.mockResolvedValue(fokera as never);

      const result = await resolver.updateFokeraContent('f1', {}, mockSession);
      expect(result).toEqual(fokera);
      expect(mockFokeraService.updateFokeraContent).toHaveBeenCalledWith(
        'f1',
        {},
        expectedActor,
      );
    });

    it('should delegate deleteFokera and deleteFokeras with actor context', async () => {
      mockFokeraService.deleteFokera.mockResolvedValue(true as never);
      mockFokeraService.deleteFokeras.mockResolvedValue(true as never);

      expect(await resolver.deleteFokera('f1', 'b1', [], mockSession)).toBe(
        true,
      );
      expect(mockFokeraService.deleteFokera).toHaveBeenCalledWith(
        'f1',
        'b1',
        [],
        expectedActor,
      );

      expect(
        await resolver.deleteFokeras(['f1', 'f2'], 'b1', [], mockSession),
      ).toBe(true);
      expect(mockFokeraService.deleteFokeras).toHaveBeenCalledWith(
        ['f1', 'f2'],
        'b1',
        [],
        expectedActor,
      );
    });
  });

  describe('field resolvers with Core Entity DataLoaders', () => {
    it('should batch resolve thoughtsBoard for multiple fokeras', async () => {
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
      const fokera1 = {
        id: 'f1',
        thoughtsBoardId: 'b1',
      } as unknown as Fokera;
      const fokera2 = {
        id: 'f2',
        thoughtsBoardId: 'b1',
      } as unknown as Fokera;

      const [res1, res2] = await Promise.all([
        resolver.thoughtsBoard(fokera1, reqContext),
        resolver.thoughtsBoard(fokera2, reqContext),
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

    it('should resolve thoughtBubble via core DataLoader and return null if absent', async () => {
      const timestamp = new Date('2026-01-01T00:00:00.000Z');
      const bubble: ThoughtBubbleEntity = {
        id: 'tb1',
        thoughtsBoardId: 'b1',
        label: 'Bubble 1',
        color: null,
        positionX: 0,
        positionY: 0,
        width: 600,
        height: 500,
        thoughtBubbleId: null,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      mockRepos.thoughtBubbles.findByIds.mockResolvedValue([bubble] as never);

      const reqContext = { req: {} };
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
        resolver.thoughtBubble(fokera1, reqContext),
        resolver.thoughtBubble(fokera2, reqContext),
      ]);

      expect(res1).toEqual({
        id: 'tb1',
        thoughtsBoardId: 'b1',
        label: 'Bubble 1',
        color: undefined,
        positionX: 0,
        positionY: 0,
        width: 600,
        height: 500,
        thoughtBubbleId: undefined,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      expect(res2).toBeNull();
      expect(mockRepos.thoughtBubbles.findByIds).toHaveBeenCalledTimes(1);
      expect(mockRepos.thoughtBubbles.findByIds).toHaveBeenCalledWith(['tb1']);
    });
  });
});
