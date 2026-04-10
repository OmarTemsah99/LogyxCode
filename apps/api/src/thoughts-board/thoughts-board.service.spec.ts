import { Test, TestingModule } from '@nestjs/testing';
import { ThoughtsBoardService } from './thoughts-board.service.js';
import { PrismaService } from '../prisma.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { NotFoundException, ForbiddenException } from '@nestjs/common';

import { createPrismaMock } from '../test-utils/prisma.mock.js';

describe('ThoughtsBoardService', () => {
  let service: ThoughtsBoardService;
  let prisma: PrismaService;

  const mockPrisma = createPrismaMock();

  const mockNotificationService = {
    createNotification: jest.fn(),
    createNotifications: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ThoughtsBoardService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationService, useValue: mockNotificationService },
      ],
    }).compile();

    service = module.get<ThoughtsBoardService>(ThoughtsBoardService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getOrCreateBoard', () => {
    it('should return existing board if found', async () => {
      const board = { id: 'b1', projectId: 'p1' };
      (prisma.thoughtsBoard.findUnique as any).mockResolvedValue(board);
      const result = await service.getOrCreateBoard('p1');
      expect(result).toEqual(board);
    });

    it('should create new board if not found', async () => {
      (prisma.thoughtsBoard.findUnique as any).mockResolvedValue(null);
      const board = { id: 'b2', projectId: 'p2' };
      (prisma.thoughtsBoard.create as any).mockResolvedValue(board);

      const result = await service.getOrCreateBoard('p2');
      expect(result).toEqual(board);
      expect(prisma.thoughtsBoard.create).toHaveBeenCalled();
    });
  });

  describe('findByShareToken', () => {
    it('should return board if public', async () => {
      const board = { id: 'b1', isPublic: true };
      (prisma.thoughtsBoard.findUnique as any).mockResolvedValue(board);
      const result = await service.findByShareToken('token123');
      expect(result).toEqual(board);
    });

    it('should return null if board is private or missing', async () => {
      (prisma.thoughtsBoard.findUnique as any).mockResolvedValue({
        isPublic: false,
      });
      const result = await service.findByShareToken('token123');
      expect(result).toBeNull();
    });
  });

  describe('toggleBoardPublic', () => {
    it('should toggle public status if user is owner', async () => {
      const board = { id: 'b1', userId: 'u1' };
      (prisma.thoughtsBoard.findUnique as any).mockResolvedValue(board);
      (prisma.thoughtsBoard.update as any).mockResolvedValue({
        ...board,
        isPublic: true,
      });

      const result = await service.toggleBoardPublic('b1', 'u1', true);
      expect(result.isPublic).toBe(true);
      expect(prisma.thoughtsBoard.update).toHaveBeenCalled();
    });

    it('should throw Forbidden if user is not owner', async () => {
      const board = { id: 'b1', userId: 'u2' };
      (prisma.thoughtsBoard.findUnique as any).mockResolvedValue(board);

      await expect(service.toggleBoardPublic('b1', 'u1', true)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('updateStrings', () => {
    it('should update strings and notify members', async () => {
      const board = {
        id: 'b1',
        projectId: 'p1',
        project: { organizationId: 'o1' },
      };
      (prisma.thoughtsBoard.update as any).mockResolvedValue(board);
      (prisma.member.findMany as any).mockResolvedValue([{ userId: 'u2' }]);

      const result = await service.updateStrings('b1', [], 'u1');
      expect(result).toEqual(board);
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });
  });

  describe('clearBoard', () => {
    it('should clear board and notify', async () => {
      const board = {
        id: 'b1',
        projectId: 'p1',
        project: { organizationId: 'o1' },
      };
      (prisma.thoughtsBoard.findUnique as any).mockResolvedValue(board);
      (prisma.member.findMany as any).mockResolvedValue([{ userId: 'u2' }]);

      const result = await service.clearBoard('b1', 'u1');
      expect(result).toBe(true);
      expect(prisma.fokera.deleteMany).toHaveBeenCalled();
      expect(prisma.thoughtBubble.deleteMany).toHaveBeenCalled();
      expect(prisma.thoughtsBoard.update).toHaveBeenCalled();
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });
  });

  describe('importFromPersonalBoard', () => {
    it('should throw if personal board not found', async () => {
      (prisma.thoughtsBoard.findFirst as any).mockResolvedValue(null);
      await expect(service.importFromPersonalBoard('u1', 'p1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should successfully copy content inside a transaction', async () => {
      const personalBoard = {
        id: 'pb1',
        bubbles: [],
        fokeras: [],
        strings: [],
      };
      (prisma.thoughtsBoard.findFirst as any).mockResolvedValue(personalBoard);

      const targetBoard = { id: 'tb1', projectId: 'p1' };
      (prisma.thoughtsBoard.findUnique as any).mockResolvedValue(targetBoard);

      const result = await service.importFromPersonalBoard('u1', 'p1');
      expect(result).toEqual(targetBoard);
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });
});
