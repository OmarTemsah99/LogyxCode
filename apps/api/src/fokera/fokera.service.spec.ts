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
    it('should delete a fokera and update board strings in a transaction', async () => {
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

    it('should check permissions on both provided boardId and the actual thoughtsBoardId of the fokera', async () => {
      const id = '1';
      const boardId = 'board1';
      const actualBoardId = 'board2';
      const strings = [];
      const actorId = 'actor1';

      (mockPrisma.fokera.findUnique as jest.Mock).mockResolvedValue({
        thoughtsBoardId: actualBoardId,
      });

      const txMock = {
        fokera: { delete: jest.fn().mockResolvedValue({}) },
        thoughtsBoard: { update: jest.fn().mockResolvedValue({}) },
      };

      (mockPrisma.$transaction as jest.Mock).mockImplementation(
        async (cb: any) => cb(txMock),
      );

      await service.deleteFokera(id, boardId, strings, actorId);

      expect(mockThoughtsBoardService.checkEditPermission).toHaveBeenCalledWith(
        boardId,
        actorId,
      );
      expect(mockPrisma.fokera.findUnique).toHaveBeenCalledWith({
        where: { id },
        select: { thoughtsBoardId: true },
      });
      expect(mockThoughtsBoardService.checkEditPermission).toHaveBeenCalledWith(
        actualBoardId,
        actorId,
      );
    });
  });

  describe('deleteFokeras', () => {
    it('should delete multiple fokeras and update board strings in a transaction', async () => {
      const ids = ['f1', 'f2'];
      const boardId = 'b1';
      const strings = [];
      const txMock = {
        fokera: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
        thoughtsBoard: { update: jest.fn().mockResolvedValue({}) },
      };

      (mockPrisma.$transaction as jest.Mock).mockImplementation(
        async (cb: any) => {
          return cb(txMock);
        },
      );

      (mockPrisma.fokera.findMany as jest.Mock).mockResolvedValue([
        { thoughtsBoardId: boardId },
      ]);

      const result = await service.deleteFokeras(ids, boardId, strings, 'u1');
      expect(result).toBe(true);
      expect(txMock.fokera.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ids } },
      });
      expect(txMock.thoughtsBoard.update).toHaveBeenCalledWith({
        where: { id: boardId },
        data: { strings },
      });
    });

    it('should check permissions on all unique actual boards affected by the fokeras', async () => {
      const ids = ['1', '2'];
      const boardId = 'board1';
      const actualBoardId1 = 'board2';
      const actualBoardId2 = 'board3';
      const strings = [];
      const actorId = 'actor1';

      (mockPrisma.fokera.findMany as jest.Mock).mockResolvedValue([
        { thoughtsBoardId: actualBoardId1 },
        { thoughtsBoardId: actualBoardId2 },
        { thoughtsBoardId: boardId }, // already checked
      ]);

      const txMock = {
        fokera: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
        thoughtsBoard: { update: jest.fn().mockResolvedValue({}) },
      };

      (mockPrisma.$transaction as jest.Mock).mockImplementation(
        async (cb: any) => cb(txMock),
      );

      await service.deleteFokeras(ids, boardId, strings, actorId);

      expect(mockThoughtsBoardService.checkEditPermission).toHaveBeenCalledWith(
        boardId,
        actorId,
      );
      expect(mockPrisma.fokera.findMany).toHaveBeenCalledWith({
        where: { id: { in: ids } },
        select: { thoughtsBoardId: true },
      });
      expect(mockThoughtsBoardService.checkEditPermission).toHaveBeenCalledWith(
        actualBoardId1,
        actorId,
      );
      expect(mockThoughtsBoardService.checkEditPermission).toHaveBeenCalledWith(
        actualBoardId2,
        actorId,
      );
    });
  });
});
