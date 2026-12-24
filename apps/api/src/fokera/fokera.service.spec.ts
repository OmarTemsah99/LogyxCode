import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type ActorContext,
  type LogyxKernel,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { FokeraService } from './fokera.service.js';

describe('FokeraService', () => {
  let service: FokeraService;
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
        FokeraService,
        {
          provide: LOGYX_KERNEL,
          useValue: mockKernel as unknown as LogyxKernel,
        },
      ],
    }).compile();

    service = module.get<FokeraService>(FokeraService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('listByWorkspace', () => {
    it('should delegate to fokera.listByWorkspace with projectId and includeContent', async () => {
      const resultData = [{ id: 'f1' }];
      mockKernel.executeQuery.mockResolvedValue(resultData as never);

      const result = await service.listByWorkspace('w1', 'p1', false, actor);
      expect(result).toEqual(resultData);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'fokera.listByWorkspace',
        { workspaceId: 'w1', projectId: 'p1', includeContent: false },
        actor,
      );
    });

    it('should omit empty or null projectId', async () => {
      mockKernel.executeQuery.mockResolvedValue([] as never);

      await service.listByWorkspace('w1', null, true, actor);
      expect(mockKernel.executeQuery).toHaveBeenCalledWith(
        'fokera.listByWorkspace',
        { workspaceId: 'w1', includeContent: true },
        actor,
      );
    });
  });

  describe('mutations', () => {
    it('should delegate createFokera to fokera.create', async () => {
      const created = { id: 'f1', width: 400, height: 300 };
      mockKernel.executeCommand.mockResolvedValue(created as never);

      const result = await service.createFokera('b1', 10, 20, actor, 'Test');
      expect(result).toEqual(created);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'fokera.create',
        { thoughtsBoardId: 'b1', positionX: 10, positionY: 20, name: 'Test' },
        actor,
      );
    });

    it('should delegate updateFokeraName to fokera.updateName', async () => {
      const updated = { id: 'f1', name: 'NewName' };
      mockKernel.executeCommand.mockResolvedValue(updated as never);

      const result = await service.updateFokeraName('f1', 'NewName', actor);
      expect(result).toEqual(updated);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'fokera.updateName',
        { id: 'f1', name: 'NewName' },
        actor,
      );
    });

    it('should delegate updateFokeraContent to fokera.updateContent', async () => {
      const updated = { id: 'f1', content: [] };
      mockKernel.executeCommand.mockResolvedValue(updated as never);

      const result = await service.updateFokeraContent('f1', [], actor);
      expect(result).toEqual(updated);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'fokera.updateContent',
        { id: 'f1', content: [] },
        actor,
      );
    });

    it('should delegate updateFokeraPosition and preserve optional thoughtBubbleId semantics', async () => {
      const updated = { id: 'f1' };
      mockKernel.executeCommand.mockResolvedValue(updated as never);

      await service.updateFokeraPosition('f1', 10, 20, actor, 'tb1');
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'fokera.updatePosition',
        { id: 'f1', positionX: 10, positionY: 20, thoughtBubbleId: 'tb1' },
        actor,
      );

      await service.updateFokeraPosition('f1', 30, 40, actor);
      expect(mockKernel.executeCommand).toHaveBeenLastCalledWith(
        'fokera.updatePosition',
        { id: 'f1', positionX: 30, positionY: 40 },
        actor,
      );
    });

    it('should delegate updateFokeraSize to fokera.updateSize', async () => {
      const updated = { id: 'f1', width: 500, height: 400 };
      mockKernel.executeCommand.mockResolvedValue(updated as never);

      const result = await service.updateFokeraSize('f1', 500, 400, actor);
      expect(result).toEqual(updated);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'fokera.updateSize',
        { id: 'f1', width: 500, height: 400 },
        actor,
      );
    });

    it('should delegate updateFokeraColor to fokera.updateColor', async () => {
      const updated = { id: 'f1', color: '#ff0000' };
      mockKernel.executeCommand.mockResolvedValue(updated as never);

      const result = await service.updateFokeraColor('f1', '#ff0000', actor);
      expect(result).toEqual(updated);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'fokera.updateColor',
        { id: 'f1', color: '#ff0000' },
        actor,
      );
    });

    it('should delegate assignFokeraToBubble to fokera.assignToBubble', async () => {
      const updated = { id: 'f1', thoughtBubbleId: 'tb1' };
      mockKernel.executeCommand.mockResolvedValue(updated as never);

      const result = await service.assignFokeraToBubble('f1', actor, 'tb1');
      expect(result).toEqual(updated);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'fokera.assignToBubble',
        { id: 'f1', thoughtBubbleId: 'tb1' },
        actor,
      );
    });

    it('should delegate deleteFokera to fokera.delete', async () => {
      mockKernel.executeCommand.mockResolvedValue(true as never);
      const strings = [{ id: 's1', fromFokeraId: 'f1', toFokeraId: 'f2' }];

      const result = await service.deleteFokera('f1', 'b1', strings, actor);
      expect(result).toBe(true);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'fokera.delete',
        { id: 'f1', boardId: 'b1', strings },
        actor,
      );
    });

    it('should delegate deleteFokeras to fokera.deleteMany', async () => {
      mockKernel.executeCommand.mockResolvedValue(true as never);
      const strings = [{ id: 's1', fromFokeraId: 'f1', toFokeraId: 'f2' }];

      const result = await service.deleteFokeras(
        ['f1', 'f2'],
        'b1',
        strings,
        actor,
      );
      expect(result).toBe(true);
      expect(mockKernel.executeCommand).toHaveBeenCalledWith(
        'fokera.deleteMany',
        { ids: ['f1', 'f2'], boardId: 'b1', strings },
        actor,
      );
    });
  });

  describe('error mapping', () => {
    it('should map NotFoundError to NotFoundException', async () => {
      mockKernel.executeCommand.mockRejectedValue(
        new NotFoundError('Fokera not found') as never,
      );

      await expect(
        service.deleteFokera('missing', 'b1', [], actor),
      ).rejects.toThrow(NotFoundException);
    });

    it('should map ForbiddenError to ForbiddenException', async () => {
      mockKernel.executeCommand.mockRejectedValue(
        new ForbiddenError('Denied') as never,
      );

      await expect(
        service.updateFokeraName('f1', 'Name', actor),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should map ValidationError to BadRequestException', async () => {
      mockKernel.executeQuery.mockRejectedValue(
        new ValidationError('Invalid workspace') as never,
      );

      await expect(
        service.listByWorkspace('', undefined, false, actor),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
