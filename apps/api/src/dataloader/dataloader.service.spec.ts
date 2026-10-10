import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, expect, beforeEach } from '@jest/globals';
import { DataloaderService } from './dataloader.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('DataloaderService', () => {
  let service: DataloaderService;
  let mockPrisma8: ReturnType<typeof createPrisma8Mock>;

  beforeEach(async () => {
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DataloaderService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
      ],
    }).compile();

    service = await module.resolve<DataloaderService>(DataloaderService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createFokerasByBubbleIdLoader', () => {
    it('should batch load fokeras by bubbleId correctly', async () => {
      const loader = service.createFokerasByBubbleIdLoader();
      const mockFokeras = [
        { id: 'f1', thoughtBubbleId: 'b1', name: 'Card 1' },
        { id: 'f2', thoughtBubbleId: 'b1', name: 'Card 2' },
        { id: 'f3', thoughtBubbleId: 'b2', name: 'Card 3' },
      ];

      (mockPrisma8.orm.public.Fokera.all as any).mockResolvedValue(mockFokeras);

      const [b1Result, b2Result, b3Result] = await Promise.all([
        loader.load('b1'),
        loader.load('b2'),
        loader.load('b3'),
      ]);

      expect(b1Result).toHaveLength(2);
      expect(b2Result).toHaveLength(1);
      expect(b3Result).toEqual([]);
      expect(mockPrisma8.orm.public.Fokera.where).toHaveBeenCalledWith(
        expect.any(Function),
      );
    });
  });

  describe('createSubBubblesByBubbleIdLoader', () => {
    it('should batch load subBubbles by parent thoughtBubbleId', async () => {
      const loader = service.createSubBubblesByBubbleIdLoader();
      const mockBubbles = [
        { id: 'sub1', thoughtBubbleId: 'parent1', label: 'Child 1' },
      ];

      (mockPrisma8.orm.public.ThoughtBubble.all as any).mockResolvedValue(
        mockBubbles,
      );

      const result = await loader.load('parent1');
      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe('sub1');
    });
  });

  describe('createFokerasByBoardIdLoader', () => {
    it('should batch load fokeras by boardId', async () => {
      const loader = service.createFokerasByBoardIdLoader();
      const mockFokeras = [
        { id: 'f1', thoughtsBoardId: 'board1', name: 'Card 1' },
      ];

      (mockPrisma8.orm.public.Fokera.all as any).mockResolvedValue(mockFokeras);

      const result = await loader.load('board1');
      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe('f1');
    });
  });

  describe('createBubblesByBoardIdLoader', () => {
    it('should batch load bubbles by boardId', async () => {
      const loader = service.createBubblesByBoardIdLoader();
      const mockBubbles = [
        { id: 'bubble1', thoughtsBoardId: 'board1', label: 'Main' },
      ];

      (mockPrisma8.orm.public.ThoughtBubble.all as any).mockResolvedValue(
        mockBubbles,
      );

      const result = await loader.load('board1');
      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe('bubble1');
    });
  });

  describe('createDocumentCountByProjectIdLoader', () => {
    it('should batch aggregate document counts by projectId', async () => {
      const loader = service.createDocumentCountByProjectIdLoader();
      const mockCounts = [
        { projectId: 'proj1', count: 5 },
        { projectId: 'proj2', count: 2 },
      ];

      (mockPrisma8.orm.public.Document.aggregate as any).mockResolvedValue(
        mockCounts,
      );

      const [count1, count2, count3] = await Promise.all([
        loader.load('proj1'),
        loader.load('proj2'),
        loader.load('proj3'),
      ]);

      expect(count1).toBe(5);
      expect(count2).toBe(2);
      expect(count3).toBe(0);
    });
  });

  describe('createAssigneesByTicketIdLoader', () => {
    it('should batch load ticket assignees with user information', async () => {
      const loader = service.createAssigneesByTicketIdLoader();
      const mockAssignees = [
        {
          id: 'ta1',
          ticketId: 't1',
          userId: 'u1',
          user: { id: 'u1', name: 'Alice', email: 'alice@test.com' },
        },
      ];

      (mockPrisma8.orm.public.TicketAssignee.all as any).mockResolvedValue(
        mockAssignees,
      );

      const [t1Assignees, t2Assignees] = await Promise.all([
        loader.load('t1'),
        loader.load('t2'),
      ]);

      expect(t1Assignees).toHaveLength(1);
      expect(t1Assignees[0]?.user.name).toBe('Alice');
      expect(t2Assignees).toEqual([]);
    });
  });
});
