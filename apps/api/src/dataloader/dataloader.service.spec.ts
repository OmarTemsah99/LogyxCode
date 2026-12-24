import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import type {
  CoreRepositories,
  FokeraEntity,
  ThoughtBubbleEntity,
  TicketAssigneeWithUser,
} from '@logyx/core';
import { CORE_REPOSITORIES } from '../core/core.tokens.js';
import { DataloaderService } from './dataloader.service.js';

const NOW = new Date('2026-01-01T00:00:00.000Z');

function makeFokera(overrides: Partial<FokeraEntity> = {}): FokeraEntity {
  return {
    id: 'f1',
    thoughtsBoardId: 'board1',
    elementId: null,
    name: 'Card 1',
    content: null,
    positionX: 0,
    positionY: 0,
    width: 100,
    height: 100,
    color: null,
    thoughtBubbleId: 'b1',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeBubble(
  overrides: Partial<ThoughtBubbleEntity> = {},
): ThoughtBubbleEntity {
  return {
    id: 'tb1',
    thoughtsBoardId: 'board1',
    label: 'Bubble 1',
    color: null,
    positionX: 0,
    positionY: 0,
    width: 200,
    height: 200,
    thoughtBubbleId: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('DataloaderService', () => {
  let service: DataloaderService;
  let entityBatch: {
    findFokerasByBubbleIds: jest.MockedFunction<
      CoreRepositories['entityBatch']['findFokerasByBubbleIds']
    >;
    findSubBubblesByBubbleIds: jest.MockedFunction<
      CoreRepositories['entityBatch']['findSubBubblesByBubbleIds']
    >;
    findFokerasByBoardIds: jest.MockedFunction<
      CoreRepositories['entityBatch']['findFokerasByBoardIds']
    >;
    findBubblesByBoardIds: jest.MockedFunction<
      CoreRepositories['entityBatch']['findBubblesByBoardIds']
    >;
    countActiveDocumentsByProjectIds: jest.MockedFunction<
      CoreRepositories['entityBatch']['countActiveDocumentsByProjectIds']
    >;
  };
  let findAssigneesByTicketIds: jest.MockedFunction<
    CoreRepositories['ticketCollaboration']['findAssigneesByTicketIds']
  >;

  beforeEach(async () => {
    entityBatch = {
      findFokerasByBubbleIds:
        jest.fn<CoreRepositories['entityBatch']['findFokerasByBubbleIds']>(),
      findSubBubblesByBubbleIds:
        jest.fn<CoreRepositories['entityBatch']['findSubBubblesByBubbleIds']>(),
      findFokerasByBoardIds:
        jest.fn<CoreRepositories['entityBatch']['findFokerasByBoardIds']>(),
      findBubblesByBoardIds:
        jest.fn<CoreRepositories['entityBatch']['findBubblesByBoardIds']>(),
      countActiveDocumentsByProjectIds:
        jest.fn<
          CoreRepositories['entityBatch']['countActiveDocumentsByProjectIds']
        >(),
    };
    findAssigneesByTicketIds =
      jest.fn<
        CoreRepositories['ticketCollaboration']['findAssigneesByTicketIds']
      >();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DataloaderService,
        {
          provide: CORE_REPOSITORIES,
          useValue: {
            entityBatch,
            ticketCollaboration: { findAssigneesByTicketIds },
          } as unknown as CoreRepositories,
        },
      ],
    }).compile();

    service = await module.resolve<DataloaderService>(DataloaderService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createFokerasByBubbleIdLoader', () => {
    it('should batch load fokeras by bubbleId and skip null keys', async () => {
      const loader = service.createFokerasByBubbleIdLoader();
      entityBatch.findFokerasByBubbleIds.mockResolvedValue([
        makeFokera({ id: 'f1', thoughtBubbleId: 'b1' }),
        makeFokera({ id: 'f2', thoughtBubbleId: 'b1' }),
        makeFokera({ id: 'f3', thoughtBubbleId: 'b2' }),
        makeFokera({ id: 'f4', thoughtBubbleId: null }),
      ]);

      const [b1Result, b2Result, b3Result] = await Promise.all([
        loader.load('b1'),
        loader.load('b2'),
        loader.load('b3'),
      ]);

      expect(entityBatch.findFokerasByBubbleIds).toHaveBeenCalledWith([
        'b1',
        'b2',
        'b3',
      ]);
      expect(b1Result).toHaveLength(2);
      expect(b2Result).toHaveLength(1);
      expect(b3Result).toEqual([]);
    });

    it('should return empty arrays for blank keys without querying', async () => {
      const loader = service.createFokerasByBubbleIdLoader();
      expect(await loader.load('')).toEqual([]);
      expect(entityBatch.findFokerasByBubbleIds).not.toHaveBeenCalled();
    });
  });

  describe('createSubBubblesByBubbleIdLoader', () => {
    it('should batch load subBubbles by parent thoughtBubbleId', async () => {
      const loader = service.createSubBubblesByBubbleIdLoader();
      entityBatch.findSubBubblesByBubbleIds.mockResolvedValue([
        makeBubble({ id: 'sub1', thoughtBubbleId: 'parent1', label: 'Child' }),
      ]);

      const [parentResult, missingResult] = await Promise.all([
        loader.load('parent1'),
        loader.load('parent2'),
      ]);

      expect(parentResult).toHaveLength(1);
      expect(parentResult[0]?.id).toBe('sub1');
      expect(missingResult).toEqual([]);
    });
  });

  describe('createFokerasByBoardIdLoader', () => {
    it('should batch load fokeras by boardId', async () => {
      const loader = service.createFokerasByBoardIdLoader();
      entityBatch.findFokerasByBoardIds.mockResolvedValue([
        makeFokera({ id: 'f1', thoughtsBoardId: 'board1' }),
      ]);

      const [result, missing] = await Promise.all([
        loader.load('board1'),
        loader.load('board2'),
      ]);

      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe('f1');
      expect(missing).toEqual([]);
    });
  });

  describe('createBubblesByBoardIdLoader', () => {
    it('should batch load bubbles by boardId', async () => {
      const loader = service.createBubblesByBoardIdLoader();
      entityBatch.findBubblesByBoardIds.mockResolvedValue([
        makeBubble({ id: 'bubble1', thoughtsBoardId: 'board1' }),
      ]);

      const [result, missing] = await Promise.all([
        loader.load('board1'),
        loader.load('board2'),
      ]);

      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe('bubble1');
      expect(missing).toEqual([]);
    });
  });

  describe('createDocumentCountByProjectIdLoader', () => {
    it('should batch aggregate active document counts by projectId', async () => {
      const loader = service.createDocumentCountByProjectIdLoader();
      entityBatch.countActiveDocumentsByProjectIds.mockResolvedValue({
        proj1: 5,
        proj2: 2,
      });

      const [count1, count2, count3] = await Promise.all([
        loader.load('proj1'),
        loader.load('proj2'),
        loader.load('proj3'),
      ]);

      expect(count1).toBe(5);
      expect(count2).toBe(2);
      expect(count3).toBe(0);
    });

    it('should return 0 for blank projectId without querying', async () => {
      const loader = service.createDocumentCountByProjectIdLoader();
      expect(await loader.load('')).toBe(0);
      expect(
        entityBatch.countActiveDocumentsByProjectIds,
      ).not.toHaveBeenCalled();
    });
  });

  describe('createAssigneesByTicketIdLoader', () => {
    it('should batch load ticket assignees with mapped user fields', async () => {
      const loader = service.createAssigneesByTicketIdLoader();
      const rows: TicketAssigneeWithUser[] = [
        {
          id: 'ta1',
          ticketId: 't1',
          userId: 'u1',
          user: {
            id: 'u1',
            name: 'Alice',
            email: 'alice@test.com',
            image: null,
            emailVerified: true,
            settings: null,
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
            name: null,
            email: 'bob@test.com',
            image: 'https://example.com/bob.png',
            emailVerified: false,
            settings: null,
            createdAt: NOW,
            updatedAt: NOW,
          },
        },
      ];
      findAssigneesByTicketIds.mockResolvedValue(rows);

      const [t1Assignees, t2Assignees] = await Promise.all([
        loader.load('t1'),
        loader.load('t2'),
      ]);

      expect(t1Assignees).toHaveLength(2);
      expect(t1Assignees[0]?.user.name).toBe('Alice');
      expect(t1Assignees[0]?.user.image).toBeUndefined();
      expect(t1Assignees[1]?.user.name).toBeUndefined();
      expect(t1Assignees[1]?.user.image).toBe('https://example.com/bob.png');
      expect(t2Assignees).toEqual([]);
    });

    it('should return empty arrays for blank ticketId without querying', async () => {
      const loader = service.createAssigneesByTicketIdLoader();
      expect(await loader.load('')).toEqual([]);
      expect(findAssigneesByTicketIds).not.toHaveBeenCalled();
    });
  });
});
