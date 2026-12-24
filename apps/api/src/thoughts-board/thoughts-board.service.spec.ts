import { Test, TestingModule } from '@nestjs/testing';
import { ThoughtsBoardService } from './thoughts-board.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('ThoughtsBoardService', () => {
  let service: ThoughtsBoardService;
  let mockPrisma8: any;

  const mockNotificationService = {
    createNotification: jest.fn(),
    createNotifications: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ThoughtsBoardService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
        { provide: NotificationService, useValue: mockNotificationService },
      ],
    }).compile();

    service = module.get<ThoughtsBoardService>(ThoughtsBoardService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getOrCreateBoard', () => {
    it('should return existing board if found', async () => {
      const board = { id: 'b1', projectId: 'p1', type: 'TEAM' };
      mockPrisma8.orm.public.ThoughtsBoard.first.mockResolvedValue(board);
      const result = await service.getOrCreateBoard('p1');
      expect(result).toEqual(expect.objectContaining({ id: 'b1', projectId: 'p1' }));
    });

    it('should create new board if not found', async () => {
      mockPrisma8.orm.public.ThoughtsBoard.first.mockResolvedValue(null);
      const board = { id: 'b2', projectId: 'p2', type: 'TEAM' };
      mockPrisma8.orm.public.ThoughtsBoard.create.mockResolvedValue(board);

      const result = await service.getOrCreateBoard('p2');
      expect(result).toEqual(expect.objectContaining({ id: 'b2', projectId: 'p2' }));
      expect(mockPrisma8.orm.public.ThoughtsBoard.create).toHaveBeenCalled();
    });
  });

  describe('findByShareToken', () => {
    it('should return board if public', async () => {
      const board = { id: 'b1', isPublic: true, type: 'PERSONAL' };
      mockPrisma8.orm.public.ThoughtsBoard.first.mockResolvedValue(board);
      const result = await service.findByShareToken('token123');
      expect(result).toEqual(expect.objectContaining({ id: 'b1', isPublic: true }));
    });

    it('should return null if board is private or missing', async () => {
      mockPrisma8.orm.public.ThoughtsBoard.first.mockResolvedValue({
        isPublic: false,
        type: 'PERSONAL',
      });
      const result = await service.findByShareToken('token123');
      expect(result).toBeNull();
    });
  });

  describe('toggleBoardPublic', () => {
    it('should toggle public status if user is owner', async () => {
      const board = { id: 'b1', userId: 'u1', type: 'PERSONAL' };
      mockPrisma8.orm.public.ThoughtsBoard.first.mockResolvedValue(board);
      mockPrisma8.orm.public.ThoughtsBoard.updateFirst.mockResolvedValue({
        ...board,
        isPublic: true,
      });

      const result = await service.toggleBoardPublic('b1', 'u1', true);
      expect(result.isPublic).toBe(true);
      expect(mockPrisma8.orm.public.ThoughtsBoard.updateFirst).toHaveBeenCalled();
    });

    it('should throw Forbidden if user is not owner', async () => {
      const board = { id: 'b1', userId: 'u2', type: 'PERSONAL' };
      mockPrisma8.orm.public.ThoughtsBoard.first.mockResolvedValue(board);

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
        type: 'TEAM',
        project: { organizationId: 'o1' },
      };
      mockPrisma8.orm.public.ThoughtsBoard.first.mockResolvedValue(board);
      mockPrisma8.orm.public.Project.first.mockResolvedValue({ organizationId: 'o1' });
      mockPrisma8.orm.public.Member.first.mockResolvedValue({ id: 'm1' });
      mockPrisma8.orm.public.ThoughtsBoard.updateFirst.mockResolvedValue(board);
      mockPrisma8.orm.public.Member.all.mockResolvedValue([{ userId: 'u2' }]);

      const result = await service.updateStrings('b1', [], 'u1');
      expect(result).toEqual(expect.objectContaining({ id: 'b1', projectId: 'p1' }));
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });
  });

  describe('clearBoard', () => {
    it('should clear board and notify', async () => {
      const board = {
        id: 'b1',
        projectId: 'p1',
        type: 'TEAM',
        project: { organizationId: 'o1' },
      };
      mockPrisma8.orm.public.ThoughtsBoard.first.mockResolvedValue(board);
      mockPrisma8.orm.public.Project.first.mockResolvedValue({ organizationId: 'o1' });
      mockPrisma8.orm.public.Member.first.mockResolvedValue({ id: 'm1' });
      mockPrisma8.orm.public.Member.all.mockResolvedValue([{ userId: 'u2' }]);

      const result = await service.clearBoard('b1', 'u1');
      expect(result).toBe(true);
      expect(mockPrisma8.transaction).toHaveBeenCalled();
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });
  });

  describe('importFromPersonalBoard', () => {
    it('should throw if personal board not found', async () => {
      mockPrisma8.orm.public.ThoughtsBoard.first.mockResolvedValue(null);
      await expect(service.importFromPersonalBoard('u1', 'p1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should successfully copy content inside a transaction', async () => {
      const personalBoard = {
        id: 'pb1',
        userId: 'u1',
        type: 'PERSONAL',
        strings: [],
      };
      const targetBoard = { id: 'tb1', projectId: 'p1', type: 'TEAM', strings: [] };
      mockPrisma8.orm.public.ThoughtsBoard.first.mockImplementation((args: any) => {
        if (args?.projectId === 'p1' || args?.id === 'tb1') return Promise.resolve(targetBoard);
        if (args?.userId === 'u1') return Promise.resolve(personalBoard);
        return Promise.resolve(targetBoard);
      });
      mockPrisma8.orm.public.Project.first.mockResolvedValue({ organizationId: 'o1' });
      mockPrisma8.orm.public.Member.first.mockResolvedValue({ id: 'm1' });
      mockPrisma8.orm.public.ThoughtBubble.all.mockResolvedValue([]);
      mockPrisma8.orm.public.Fokera.all.mockResolvedValue([]);

      const result = await service.importFromPersonalBoard('u1', 'p1');
      expect(result).toEqual(expect.objectContaining({ id: 'tb1', projectId: 'p1' }));
      expect(mockPrisma8.transaction).toHaveBeenCalled();
    });

    it('should transfer v2 BoardElement subtrees and sync card elements to Fokera rows', async () => {
      const personalBoard = { id: 'pb1', userId: 'u1', type: 'PERSONAL', strings: [] };
      const targetBoard = { id: 'tb1', projectId: 'p1', type: 'TEAM', seq: 2, strings: [] };
      mockPrisma8.orm.public.ThoughtsBoard.first.mockImplementation((args: any) => {
        if (args?.projectId === 'p1' || args?.id === 'tb1') return Promise.resolve(targetBoard);
        if (args?.userId === 'u1') return Promise.resolve(personalBoard);
        return Promise.resolve(targetBoard);
      });
      mockPrisma8.orm.public.Project.first.mockResolvedValue({ organizationId: 'o1' });
      mockPrisma8.orm.public.Member.first.mockResolvedValue({ id: 'm1' });
      mockPrisma8.orm.public.ThoughtBubble.all.mockResolvedValue([]);
      mockPrisma8.orm.public.Fokera.all.mockResolvedValue([]);
      const boardElementChain: any = {
        all: jest.fn<any>().mockResolvedValue([
          {
            id: 'el-container',
            thoughtsBoardId: 'pb1',
            type: 'container',
            x: 10,
            y: 20,
            width: 300,
            height: 200,
            angle: 0,
            zIndex: 'a0',
            parentId: null,
            version: 1,
            versionNonce: 101,
            style: {},
            data: { title: 'Cluster' },
            isDeleted: false,
          },
          {
            id: 'el-card',
            thoughtsBoardId: 'pb1',
            type: 'card',
            x: 30,
            y: 40,
            width: 200,
            height: 120,
            angle: 0,
            zIndex: 'a1',
            parentId: 'el-container',
            version: 1,
            versionNonce: 102,
            style: { fillColor: '#fef08a' },
            data: { title: 'My Fokera', body: 'Details', tags: ['v2'], color: '#fef08a' },
            isDeleted: false,
          },
        ]),
        createAll: jest.fn<any>().mockResolvedValue({}),
        deleteFirst: jest.fn<any>().mockResolvedValue({}),
      };
      boardElementChain.where = jest.fn(() => boardElementChain);
      mockPrisma8.orm.public.BoardElement = boardElementChain;
      mockPrisma8.orm.public.Fokera.createAll.mockResolvedValue({});

      await service.importFromPersonalBoard('u1', 'p1', ['el-container']);
      expect(boardElementChain.createAll).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ thoughtsBoardId: 'tb1', type: 'container' }),
          expect.objectContaining({ thoughtsBoardId: 'tb1', type: 'card' }),
        ]),
      );
      expect(mockPrisma8.orm.public.Fokera.createAll).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            thoughtsBoardId: 'tb1',
            name: 'My Fokera',
            content: 'Details',
          }),
        ]),
      );
      expect(boardElementChain.deleteFirst).toHaveBeenCalledTimes(2);
    });
  });
});

