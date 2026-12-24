import { Test, TestingModule } from '@nestjs/testing';
import { ThoughtBubbleService } from './thought-bubble.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('ThoughtBubbleService', () => {
  let service: ThoughtBubbleService;
  let mockPrisma8: any;

  const mockThoughtsBoardService: Partial<
    Record<keyof ThoughtsBoardService, jest.Mock>
  > = {
    checkEditPermission: jest.fn().mockResolvedValue(true as never),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma8 = createPrisma8Mock();

    mockPrisma8.orm.public.ThoughtBubble.first.mockResolvedValue({
      id: 'tb1',
      thoughtsBoardId: 'b1',
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ThoughtBubbleService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
        { provide: ThoughtsBoardService, useValue: mockThoughtsBoardService },
      ],
    }).compile();

    service = module.get<ThoughtBubbleService>(ThoughtBubbleService);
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
      mockPrisma8.orm.public.ThoughtBubble.create.mockResolvedValue(bubble);

      const result = await service.createThoughtBubble(
        'b1',
        10,
        20,
        'u1',
        'Label',
        'tb_parent',
      );
      expect(result).toEqual(bubble);
      expect(mockPrisma8.orm.public.ThoughtBubble.create).toHaveBeenCalledWith({
        thoughtsBoardId: 'b1',
        positionX: 10,
        positionY: 20,
        label: 'Label',
        thoughtBubbleId: 'tb_parent',
        width: 600,
        height: 500,
      });
    });
  });

  describe('update operations', () => {
    it('updateThoughtBubble should update properties', async () => {
      const bubble = { id: 'tb1' };
      mockPrisma8.orm.public.ThoughtBubble.updateFirst.mockResolvedValue(bubble);

      const result = await service.updateThoughtBubble(
        'tb1',
        'u1',
        'NewLabel',
        '#fff',
        'parent1',
      );
      expect(result).toEqual(bubble);
      expect(mockPrisma8.orm.public.ThoughtBubble.where).toHaveBeenCalledWith({ id: 'tb1' });
      expect(mockPrisma8.orm.public.ThoughtBubble.updateFirst).toHaveBeenCalledWith({
        label: 'NewLabel',
        color: '#fff',
        thoughtBubbleId: 'parent1',
      });
    });

    it('updateThoughtBubblePosition should update position', async () => {
      const bubble = { id: 'tb1' };
      mockPrisma8.orm.public.ThoughtBubble.updateFirst.mockResolvedValue(bubble);

      const result = await service.updateThoughtBubblePosition(
        'tb1',
        10,
        20,
        'u1',
        'parent1',
      );
      expect(result).toEqual(bubble);
      expect(mockPrisma8.orm.public.ThoughtBubble.where).toHaveBeenCalledWith({ id: 'tb1' });
      expect(mockPrisma8.orm.public.ThoughtBubble.updateFirst).toHaveBeenCalledWith({
        positionX: 10,
        positionY: 20,
        thoughtBubbleId: 'parent1',
      });
    });

    it('updateThoughtBubbleSize should update dimensions', async () => {
      const bubble = { id: 'tb1' };
      mockPrisma8.orm.public.ThoughtBubble.updateFirst.mockResolvedValue(bubble);

      const result = await service.updateThoughtBubbleSize(
        'tb1',
        800,
        600,
        'u1',
      );
      expect(result).toEqual(bubble);
      expect(mockPrisma8.orm.public.ThoughtBubble.where).toHaveBeenCalledWith({ id: 'tb1' });
      expect(mockPrisma8.orm.public.ThoughtBubble.updateFirst).toHaveBeenCalledWith({
        width: 800,
        height: 600,
      });
    });
  });

  describe('deleteThoughtBubble', () => {
    it('should delete a bubble and unlink fokeras if deleteFokeras is false', async () => {
      await service.deleteThoughtBubble('tb1', false, 'u1');
      expect(mockPrisma8.orm.public.Fokera.where).toHaveBeenCalledWith({
        thoughtBubbleId: 'tb1',
      });
      expect(mockPrisma8.orm.public.Fokera.updateAll).toHaveBeenCalledWith({
        thoughtBubbleId: null,
      });
      expect(mockPrisma8.orm.public.ThoughtBubble.where).toHaveBeenCalledWith({
        thoughtBubbleId: 'tb1',
      });
      expect(mockPrisma8.orm.public.ThoughtBubble.updateAll).toHaveBeenCalledWith({
        thoughtBubbleId: null,
      });
      expect(mockPrisma8.orm.public.ThoughtBubble.where).toHaveBeenCalledWith({
        id: 'tb1',
      });
      expect(mockPrisma8.orm.public.ThoughtBubble.deleteFirst).toHaveBeenCalled();
    });

    it('should delete a bubble and delete fokeras if deleteFokeras is true', async () => {
      await service.deleteThoughtBubble('tb1', true, 'u1');
      expect(mockPrisma8.orm.public.Fokera.where).toHaveBeenCalledWith({
        thoughtBubbleId: 'tb1',
      });
      expect(mockPrisma8.orm.public.Fokera.deleteAll).toHaveBeenCalled();
      expect(mockPrisma8.orm.public.ThoughtBubble.where).toHaveBeenCalledWith({
        id: 'tb1',
      });
      expect(mockPrisma8.orm.public.ThoughtBubble.deleteFirst).toHaveBeenCalled();
    });
  });

  describe('deleteThoughtBubbles', () => {
    it('should query all unique boards and verify permission for all of them', async () => {
      mockPrisma8.orm.public.ThoughtBubble.all.mockResolvedValue([
        { thoughtsBoardId: 'b1' },
        { thoughtsBoardId: 'b2' },
        { thoughtsBoardId: 'b1' },
      ]);

      await service.deleteThoughtBubbles(['tb1', 'tb2', 'tb3'], true, 'u1');

      expect(mockThoughtsBoardService.checkEditPermission).toHaveBeenCalledTimes(2);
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
      mockPrisma8.orm.public.ThoughtBubble.all.mockResolvedValue([
        { thoughtsBoardId: 'b1' },
      ]);
      const result = await service.deleteThoughtBubbles(
        ['tb1', 'tb2'],
        true,
        'u1',
      );
      expect(result).toBe(true);
      expect(mockPrisma8.transaction).toHaveBeenCalled();
    });

    it('should unlink fokeras if deleteFokeras is false in bulk delete', async () => {
      mockPrisma8.orm.public.ThoughtBubble.all.mockResolvedValue([
        { thoughtsBoardId: 'b1' },
      ]);
      await service.deleteThoughtBubbles(['tb1'], false, 'u1');
      expect(mockPrisma8.transaction).toHaveBeenCalled();
    });
  });
});
