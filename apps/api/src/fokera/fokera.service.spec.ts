import { Test, TestingModule } from '@nestjs/testing';
import { FokeraService } from './fokera.service.js';
import { PrismaService } from '../prisma.service.js';
import { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { createPrismaMock } from '../test-utils/prisma.mock.js';

describe('FokeraService', () => {
  let service: FokeraService;
  let prisma: PrismaService;

  const mockPrisma = createPrismaMock();

  const mockThoughtsBoardService: Partial<
    Record<keyof ThoughtsBoardService, jest.Mock>
  > = {
    checkEditPermission: jest.fn(() => Promise.resolve(true)),
  };
  const mockNotificationService: Partial<
    Record<keyof NotificationService, jest.Mock>
  > = {
    createNotification: jest.fn(),
    createNotifications: jest.fn(),
  };

  const mockFokera = { id: 'f1', thoughtsBoardId: 'b1' };

  beforeEach(async () => {
    jest.clearAllMocks();
    (mockPrisma.fokera.findUnique as any).mockResolvedValue(mockFokera);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FokeraService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ThoughtsBoardService, useValue: mockThoughtsBoardService },
        { provide: NotificationService, useValue: mockNotificationService },
      ],
    }).compile();

    service = module.get<FokeraService>(FokeraService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('fokeras', () => {
    it('should return an array of fokeras', async () => {
      const resultData = [{ id: 'f1' }];
      (prisma.fokera.findMany as any).mockResolvedValue(resultData);

      const result = await service.fokeras({
        where: { thoughtsBoardId: 'b1' },
      });
      expect(result).toEqual(resultData);
    });
  });

  describe('createFokera', () => {
    it('should create a fokera with default dimensions', async () => {
      const resultData = { id: 'f1', width: 400, height: 300 };
      (prisma.fokera.create as any).mockResolvedValue(resultData);

      const result = await service.createFokera('b1', 10, 20, 'u1', 'Test');
      expect(result).toEqual(resultData);
      expect(prisma.fokera.create).toHaveBeenCalledWith({
        data: {
          thoughtsBoardId: 'b1',
          positionX: 10,
          positionY: 20,
          name: 'Test',
          width: 400,
          height: 300,
        },
      });
    });
  });

  describe('update operations', () => {
    it('should update content and notify if actorId is provided', async () => {
      const fokera = { id: 'f1', thoughtsBoardId: 'b1' };
      (prisma.fokera.update as any).mockResolvedValue(fokera);
      (prisma.thoughtsBoard.findUnique as any).mockResolvedValue({
        projectId: 'p1',
        project: { organizationId: 'o1' },
      });
      (prisma.member.findMany as any).mockResolvedValue([{ userId: 'u2' }]);

      const result = await service.updateFokeraContent('f1', {}, 'u1');
      expect(result).toEqual(fokera);
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });

    it('should update name without notifying if actorId is absent', async () => {
      const fokera = { id: 'f1', name: 'NewName' };
      (prisma.fokera.update as any).mockResolvedValue(fokera);

      const result = await service.updateFokeraName('f1', 'NewName');
      expect(result).toEqual(fokera);
      expect(
        mockNotificationService.createNotifications,
      ).not.toHaveBeenCalled();
    });

    it('should update position', async () => {
      const fokera = { id: 'f1' };
      (prisma.fokera.update as any).mockResolvedValue(fokera);

      const result = await service.updateFokeraPosition(
        'f1',
        10,
        10,
        'u1',
        'tb1',
      );
      expect(result).toEqual(fokera);
      expect(prisma.fokera.update).toHaveBeenCalledWith({
        where: { id: 'f1' },
        data: { positionX: 10, positionY: 10, thoughtBubbleId: 'tb1' },
      });
    });

    it('should update size', async () => {
      const fokera = { id: 'f1' };
      (prisma.fokera.update as any).mockResolvedValue(fokera);

      const result = await service.updateFokeraSize('f1', 500, 400, 'u1');
      expect(result).toEqual(fokera);
    });

    it('should update color', async () => {
      const fokera = { id: 'f1' };
      (prisma.fokera.update as any).mockResolvedValue(fokera);

      const result = await service.updateFokeraColor('f1', '#ff0000', 'u1');
      expect(result).toEqual(fokera);
    });

    it('should assign to thought bubble', async () => {
      const fokera = { id: 'f1' };
      (prisma.fokera.update as any).mockResolvedValue(fokera);

      const result = await service.assignFokeraToBubble('f1', 'u1', 'tb1');
      expect(result).toEqual(fokera);
    });
  });

  describe('deleteFokera', () => {
    it('should throw NOT_FOUND if fokera does not exist', async () => {
      (prisma.fokera.findUnique as any).mockResolvedValue(null);
      await expect(
        service.deleteFokera('non-existent', 'b1', []),
      ).rejects.toThrow('Fokera not found');
    });

    it('should throw FORBIDDEN if fokera belongs to a different board', async () => {
      (prisma.fokera.findUnique as any).mockResolvedValue({
        id: 'f1',
        thoughtsBoardId: 'other-board',
      });
      await expect(service.deleteFokera('f1', 'b1', [], 'u1')).rejects.toThrow(
        'Fokera does not belong to the specified board',
      );
    });

    it('should delete a fokera and update board strings in a transaction', async () => {
      (prisma.fokera.findUnique as any).mockResolvedValue({
        id: 'f1',
        thoughtsBoardId: 'b1',
      });
      const result = await service.deleteFokera('f1', 'b1', [], 'u1');
      expect(result).toBe(true);
      expect(prisma.fokera.delete).toHaveBeenCalledWith({
        where: { id: 'f1' },
      });
      expect(prisma.thoughtsBoard.update).toHaveBeenCalledWith({
        where: { id: 'b1' },
        data: { strings: [] },
      });
    });
  });

  describe('deleteFokeras', () => {
    it('should throw NOT_FOUND if some fokeras do not exist', async () => {
      (prisma.fokera.findMany as any).mockResolvedValue([{ id: 'f1' }]);
      await expect(
        service.deleteFokeras(['f1', 'f2'], 'b1', []),
      ).rejects.toThrow('One or more Fokeras not found');
    });

    it('should throw FORBIDDEN if some fokeras belong to a different board', async () => {
      (prisma.fokera.findMany as any).mockResolvedValue([
        { id: 'f1', thoughtsBoardId: 'b1' },
        { id: 'f2', thoughtsBoardId: 'other-board' },
      ]);
      await expect(
        service.deleteFokeras(['f1', 'f2'], 'b1', [], 'u1'),
      ).rejects.toThrow(
        'One or more Fokeras do not belong to the specified board',
      );
    });

    it('should delete multiple fokeras and update board strings in a transaction', async () => {
      (prisma.fokera.findMany as any).mockResolvedValue([
        { id: 'f1', thoughtsBoardId: 'b1' },
        { id: 'f2', thoughtsBoardId: 'b1' },
      ]);
      const result = await service.deleteFokeras(['f1', 'f2'], 'b1', [], 'u1');
      expect(result).toBe(true);
      expect(prisma.fokera.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['f1', 'f2'] } },
      });
      expect(prisma.thoughtsBoard.update).toHaveBeenCalledWith({
        where: { id: 'b1' },
        data: { strings: [] },
      });
    });
  });
});
