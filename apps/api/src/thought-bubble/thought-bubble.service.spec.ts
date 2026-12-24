import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  ForbiddenError,
  NotFoundError,
  type ActorContext,
  type LogyxKernel,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { ThoughtBubbleService } from './thought-bubble.service.js';

describe('ThoughtBubbleService', () => {
  let service: ThoughtBubbleService;
  let mockKernel: {
    executeQuery: jest.Mock;
    executeCommand: jest.Mock;
  };

  const actor: ActorContext = {
    userId: 'u1',
    name: 'User One',
    email: 'u1@example.com',
    emailVerified: true,
    activeOrganizationId: 'org-1',
    mode: 'cloud',
    readOnly: false,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockKernel = {
      executeQuery: jest.fn(),
      executeCommand: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ThoughtBubbleService,
        {
          provide: LOGYX_KERNEL,
          useValue: mockKernel as unknown as LogyxKernel,
        },
      ],
    }).compile();

    service = module.get<ThoughtBubbleService>(ThoughtBubbleService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getById', () => {
    it('should delegate to thoughtBubble.getById', async () => {
      const bubble = { id: 'tb1', thoughtsBoardId: 'b1' };
      mockKernel.executeQuery.mockResolvedValue(bubble as never);

      const result = await service.getById('tb1', actor);
      expect(result).toEqual(bubble);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'thoughtBubble.getById',
        { id: 'tb1' },
        actor,
      );
    });
  });

  describe('createThoughtBubble', () => {
    it('should delegate to thoughtBubble.create', async () => {
      const bubble = {
        id: 'tb1',
        thoughtsBoardId: 'b1',
        width: 600,
        height: 500,
      };
      mockKernel.executeCommand.mockResolvedValue(bubble as never);

      const result = await service.createThoughtBubble(
        'b1',
        10,
        20,
        actor,
        'Label',
        'tb_parent',
      );
      expect(result).toEqual(bubble);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'thoughtBubble.create',
        {
          thoughtsBoardId: 'b1',
          positionX: 10,
          positionY: 20,
          label: 'Label',
          thoughtBubbleId: 'tb_parent',
        },
        actor,
      );
    });
  });

  describe('update operations', () => {
    it('should delegate updateThoughtBubble and omit undefined fields', async () => {
      const bubble = { id: 'tb1' };
      mockKernel.executeCommand.mockResolvedValue(bubble as never);

      await service.updateThoughtBubble(
        'tb1',
        actor,
        'NewLabel',
        '#fff',
        'parent1',
      );
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'thoughtBubble.update',
        {
          id: 'tb1',
          label: 'NewLabel',
          color: '#fff',
          thoughtBubbleId: 'parent1',
        },
        actor,
      );

      await service.updateThoughtBubble('tb1', actor, undefined, '#000');
      expect(mockKernel.executeCommand).toHaveBeenLastCalledWith(
        'thoughtBubble.update',
        { id: 'tb1', color: '#000' },
        actor,
      );
    });

    it('should delegate updateThoughtBubblePosition and omit undefined thoughtBubbleId', async () => {
      const bubble = { id: 'tb1' };
      mockKernel.executeCommand.mockResolvedValue(bubble as never);

      await service.updateThoughtBubblePosition(
        'tb1',
        10,
        20,
        actor,
        'parent1',
      );
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'thoughtBubble.updatePosition',
        { id: 'tb1', positionX: 10, positionY: 20, thoughtBubbleId: 'parent1' },
        actor,
      );

      await service.updateThoughtBubblePosition('tb1', 30, 40, actor);
      expect(mockKernel.executeCommand).toHaveBeenLastCalledWith(
        'thoughtBubble.updatePosition',
        { id: 'tb1', positionX: 30, positionY: 40 },
        actor,
      );
    });

    it('should delegate updateThoughtBubbleSize to thoughtBubble.updateSize', async () => {
      const bubble = { id: 'tb1', width: 800, height: 600 };
      mockKernel.executeCommand.mockResolvedValue(bubble as never);

      const result = await service.updateThoughtBubbleSize(
        'tb1',
        800,
        600,
        actor,
      );
      expect(result).toEqual(bubble);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'thoughtBubble.updateSize',
        { id: 'tb1', width: 800, height: 600 },
        actor,
      );
    });
  });

  describe('delete operations', () => {
    it('should delegate deleteThoughtBubble to thoughtBubble.delete', async () => {
      mockKernel.executeCommand.mockResolvedValue(true as never);

      const result = await service.deleteThoughtBubble('tb1', false, actor);
      expect(result).toBe(true);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'thoughtBubble.delete',
        { id: 'tb1', deleteFokeras: false },
        actor,
      );
    });

    it('should delegate deleteThoughtBubbles to thoughtBubble.deleteMany', async () => {
      mockKernel.executeCommand.mockResolvedValue(true as never);

      const result = await service.deleteThoughtBubbles(
        ['tb1', 'tb2'],
        true,
        actor,
      );
      expect(result).toBe(true);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'thoughtBubble.deleteMany',
        { ids: ['tb1', 'tb2'], deleteFokeras: true },
        actor,
      );
    });
  });

  describe('error mapping', () => {
    it('should map NotFoundError to NotFoundException', async () => {
      mockKernel.executeQuery.mockRejectedValue(
        new NotFoundError('Bubble not found') as never,
      );

      await expect(service.getById('missing', actor)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should map ForbiddenError to ForbiddenException', async () => {
      mockKernel.executeCommand.mockRejectedValue(
        new ForbiddenError('Denied') as never,
      );

      await expect(
        service.deleteThoughtBubble('tb1', true, actor),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
