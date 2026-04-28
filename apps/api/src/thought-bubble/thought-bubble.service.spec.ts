import { Test, TestingModule } from '@nestjs/testing';
import { ThoughtBubbleService } from './thought-bubble.service.js';
import { PrismaService } from '../prisma.service.js';
import { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('ThoughtBubbleService', () => {
  let service: ThoughtBubbleService;
  let prisma: PrismaService;

  const mockThoughtsBoardService: Partial<
    Record<keyof ThoughtsBoardService, jest.Mock>
  > = {
    checkEditPermission: jest.fn().mockResolvedValue(true as never),
  };

  const mockPrisma = {
    thoughtBubble: {
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    fokera: {
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn((callback: any) => callback(mockPrisma)),
  } as unknown as PrismaService;

  beforeEach(async () => {
    jest.clearAllMocks();
    (mockPrisma.thoughtBubble.findUnique as jest.Mock).mockResolvedValue({
      id: 'tb1',
      thoughtsBoardId: 'b1',
    } as never);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ThoughtBubbleService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ThoughtsBoardService, useValue: mockThoughtsBoardService },
      ],
    }).compile();

    service = module.get<ThoughtBubbleService>(ThoughtBubbleService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createThoughtBubble', () => {
    it('should create a thought bubble', async () => {
      const bubble = {
        id: 'tb1',
        thoughtsBoardId: 'b1',
        width: 600,
        height: 500,
      };
      (prisma.thoughtBubble.create as jest.Mock).mockResolvedValue(
        bubble as never,
      );

      const result = await service.createThoughtBubble(
        'b1',
        10,
        20,
        'u1',
        'Label',
        'tb_parent',
      );
      expect(result).toEqual(bubble);
      expect(prisma.thoughtBubble.create).toHaveBeenCalledWith({
        data: {
          thoughtsBoardId: 'b1',
          positionX: 10,
          positionY: 20,
          label: 'Label',
          thoughtBubbleId: 'tb_parent',
          width: 600,
          height: 500,
        },
      });
    });
  });

  describe('update operations', () => {
    it('updateThoughtBubble should update properties', async () => {
      const bubble = { id: 'tb1' };
      (prisma.thoughtBubble.update as jest.Mock).mockResolvedValue(
        bubble as never,
      );

      const result = await service.updateThoughtBubble(
        'tb1',
        'u1',
        'NewLabel',
        '#fff',
        'parent1',
      );
      expect(result).toEqual(bubble);
      expect(prisma.thoughtBubble.update).toHaveBeenCalledWith({
        where: { id: 'tb1' },
        data: { label: 'NewLabel', color: '#fff', thoughtBubbleId: 'parent1' },
      });
    });

    it('updateThoughtBubblePosition should update position', async () => {
      const bubble = { id: 'tb1' };
      (prisma.thoughtBubble.update as jest.Mock).mockResolvedValue(
        bubble as never,
      );

      const result = await service.updateThoughtBubblePosition(
        'tb1',
        10,
        20,
        'u1',
        'parent1',
      );
      expect(result).toEqual(bubble);
      expect(prisma.thoughtBubble.update).toHaveBeenCalledWith({
        where: { id: 'tb1' },
        data: { positionX: 10, positionY: 20, thoughtBubbleId: 'parent1' },
      });
    });

    it('updateThoughtBubbleSize should update dimensions', async () => {
      const bubble = { id: 'tb1' };
      (prisma.thoughtBubble.update as jest.Mock).mockResolvedValue(
        bubble as never,
      );

      const result = await service.updateThoughtBubbleSize(
        'tb1',
        800,
        600,
        'u1',
      );
      expect(result).toEqual(bubble);
      expect(prisma.thoughtBubble.update).toHaveBeenCalledWith({
        where: { id: 'tb1' },
        data: { width: 800, height: 600 },
      });
    });
  });

  describe('deleteThoughtBubble', () => {
    it('should delete a bubble and unlink fokeras if deleteFokeras is false', async () => {
      await service.deleteThoughtBubble('tb1', false, 'u1');
      expect(prisma.fokera.updateMany).toHaveBeenCalledWith({
        where: { thoughtBubbleId: 'tb1' },
        data: { thoughtBubbleId: null },
      });
      expect(prisma.thoughtBubble.updateMany).toHaveBeenCalledWith({
        where: { thoughtBubbleId: 'tb1' },
        data: { thoughtBubbleId: null },
      });
      expect(prisma.thoughtBubble.delete).toHaveBeenCalledWith({
        where: { id: 'tb1' },
      });
    });

    it('should delete a bubble and delete fokeras if deleteFokeras is true', async () => {
      await service.deleteThoughtBubble('tb1', true, 'u1');
      expect(prisma.fokera.deleteMany).toHaveBeenCalledWith({
        where: { thoughtBubbleId: 'tb1' },
      });
      expect(prisma.thoughtBubble.delete).toHaveBeenCalledWith({
        where: { id: 'tb1' },
      });
    });
  });

  describe('deleteThoughtBubbles', () => {
    it('should query all unique boards and verify permission for all of them', async () => {
      (prisma.thoughtBubble.findMany as jest.Mock).mockResolvedValue([
        { thoughtsBoardId: 'b1' },
        { thoughtsBoardId: 'b2' },
        { thoughtsBoardId: 'b1' }, // Duplicate to test unique filtering
      ] as never);

      await service.deleteThoughtBubbles(['tb1', 'tb2', 'tb3'], true, 'u1');

      expect(prisma.thoughtBubble.findMany).toHaveBeenCalledWith({
        where: { id: { in: ['tb1', 'tb2', 'tb3'] } },
        select: { thoughtsBoardId: true },
      });

      expect(
        mockThoughtsBoardService.checkEditPermission,
      ).toHaveBeenCalledTimes(2);
      expect(mockThoughtsBoardService.checkEditPermission).toHaveBeenCalledWith(
        'b1',
        'u1',
      );
      expect(mockThoughtsBoardService.checkEditPermission).toHaveBeenCalledWith(
        'b2',
        'u1',
      );
    });

    it('should delete multiple bubbles in a transaction and handle child fokeras', async () => {
      (prisma.thoughtBubble.findMany as jest.Mock).mockResolvedValue([
        { thoughtsBoardId: 'b1' },
      ] as never);
      const result = await service.deleteThoughtBubbles(
        ['tb1', 'tb2'],
        true,
        'u1',
      );
      expect(result).toBe(true);
      expect(prisma.fokera.deleteMany).toHaveBeenCalledWith({
        where: { thoughtBubbleId: { in: ['tb1', 'tb2'] } },
      });
      expect(prisma.thoughtBubble.updateMany).toHaveBeenCalledWith({
        where: { thoughtBubbleId: { in: ['tb1', 'tb2'] } },
        data: { thoughtBubbleId: null },
      });
      expect(prisma.thoughtBubble.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['tb1', 'tb2'] } },
      });
    });

    it('should unlink fokeras if deleteFokeras is false in bulk delete', async () => {
      (prisma.thoughtBubble.findMany as jest.Mock).mockResolvedValue([
        { thoughtsBoardId: 'b1' },
      ] as never);
      await service.deleteThoughtBubbles(['tb1'], false, 'u1');
      expect(prisma.fokera.updateMany).toHaveBeenCalledWith({
        where: { thoughtBubbleId: { in: ['tb1'] } },
        data: { thoughtBubbleId: null },
      });
    });
  });
});
