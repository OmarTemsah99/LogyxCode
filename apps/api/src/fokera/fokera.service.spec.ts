import { Test, TestingModule } from '@nestjs/testing';
import { FokeraService } from './fokera.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('FokeraService', () => {
  let service: FokeraService;
  let mockPrisma8: any;

  const mockThoughtsBoardService: Partial<
    Record<keyof ThoughtsBoardService, jest.Mock>
  > = {
    checkEditPermission: jest.fn(() => Promise.resolve(true as never)),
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
    mockPrisma8 = createPrisma8Mock();
    mockPrisma8.orm.public.Fokera.first.mockResolvedValue(mockFokera);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FokeraService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
        { provide: ThoughtsBoardService, useValue: mockThoughtsBoardService },
        { provide: NotificationService, useValue: mockNotificationService },
      ],
    }).compile();

    service = module.get<FokeraService>(FokeraService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('fokeras', () => {
    it('should return an array of fokeras', async () => {
      const resultData = [{ id: 'f1' }];
      mockPrisma8.orm.public.Fokera.all.mockResolvedValue(resultData);

      const result = await service.fokeras({
        where: { thoughtsBoardId: 'b1' },
      });
      expect(result).toEqual(resultData);
    });
  });

  describe('createFokera', () => {
    it('should create a fokera with default dimensions', async () => {
      const resultData = { id: 'f1', width: 400, height: 300 };
      mockPrisma8.orm.public.Fokera.create.mockResolvedValue(resultData);

      const result = await service.createFokera('b1', 10, 20, 'u1', 'Test');
      expect(result).toEqual(resultData);
      expect(mockPrisma8.orm.public.Fokera.create).toHaveBeenCalledWith({
        thoughtsBoardId: 'b1',
        positionX: 10,
        positionY: 20,
        name: 'Test',
        width: 400,
        height: 300,
      });
    });
  });

  describe('update operations', () => {
    it('should update content and notify if actorId is provided', async () => {
      const fokera = { id: 'f1', thoughtsBoardId: 'b1' };
      mockPrisma8.orm.public.Fokera.updateFirst.mockResolvedValue(fokera);
      mockPrisma8.orm.public.ThoughtsBoard.first.mockResolvedValue({
        projectId: 'p1',
        project: { organizationId: 'o1' },
      });
      mockPrisma8.orm.public.Member.all.mockResolvedValue([{ userId: 'u2' }]);

      const result = await service.updateFokeraContent('f1', {}, 'u1');
      expect(result).toEqual(fokera);
      expect(mockNotificationService.createNotifications).toHaveBeenCalled();
    });

    it('should update name without notifying if actorId is absent', async () => {
      const fokera = { id: 'f1', name: 'NewName' };
      mockPrisma8.orm.public.Fokera.updateFirst.mockResolvedValue(fokera);

      const result = await service.updateFokeraName('f1', 'NewName');
      expect(result).toEqual(fokera);
      expect(
        mockNotificationService.createNotifications,
      ).not.toHaveBeenCalled();
    });

    it('should update position', async () => {
      const fokera = { id: 'f1' };
      mockPrisma8.orm.public.Fokera.updateFirst.mockResolvedValue(fokera);

      const result = await service.updateFokeraPosition(
        'f1',
        10,
        10,
        'u1',
        'tb1',
      );
      expect(result).toEqual(fokera);
      expect(mockPrisma8.orm.public.Fokera.where).toHaveBeenCalledWith({ id: 'f1' });
      expect(mockPrisma8.orm.public.Fokera.updateFirst).toHaveBeenCalledWith({
        positionX: 10,
        positionY: 10,
        thoughtBubbleId: 'tb1',
      });
    });

    it('should update size', async () => {
      const fokera = { id: 'f1' };
      mockPrisma8.orm.public.Fokera.updateFirst.mockResolvedValue(fokera);

      const result = await service.updateFokeraSize('f1', 500, 400, 'u1');
      expect(result).toEqual(fokera);
    });

    it('should update color', async () => {
      const fokera = { id: 'f1' };
      mockPrisma8.orm.public.Fokera.updateFirst.mockResolvedValue(fokera);

      const result = await service.updateFokeraColor('f1', '#ff0000', 'u1');
      expect(result).toEqual(fokera);
    });

    it('should assign to thought bubble', async () => {
      const fokera = { id: 'f1' };
      mockPrisma8.orm.public.Fokera.updateFirst.mockResolvedValue(fokera);

      const result = await service.assignFokeraToBubble('f1', 'u1', 'tb1');
      expect(result).toEqual(fokera);
    });
  });

  describe('deleteFokera', () => {
    it('should throw NOT_FOUND if fokera does not exist', async () => {
      mockPrisma8.orm.public.Fokera.first.mockResolvedValue(null);
      await expect(
        service.deleteFokera('non-existent', 'b1', []),
      ).rejects.toThrow('Fokera not found');
    });

    it('should throw FORBIDDEN if fokera belongs to a different board', async () => {
      mockPrisma8.orm.public.Fokera.first.mockResolvedValue({
        id: 'f1',
        thoughtsBoardId: 'other-board',
      });
      await expect(service.deleteFokera('f1', 'b1', [], 'u1')).rejects.toThrow(
        'Fokera does not belong to the specified board',
      );
    });

    it('should delete a fokera and update board strings in a transaction', async () => {
      mockPrisma8.orm.public.Fokera.first.mockResolvedValue({
        id: 'f1',
        thoughtsBoardId: 'b1',
      });
      const result = await service.deleteFokera('f1', 'b1', [], 'u1');
      expect(result).toBe(true);
      expect(mockPrisma8.transaction).toHaveBeenCalled();
    });
  });

  describe('deleteFokeras', () => {
    it('should throw NOT_FOUND if some fokeras do not exist', async () => {
      mockPrisma8.orm.public.Fokera.all.mockResolvedValue([{ id: 'f1' }]);
      await expect(
        service.deleteFokeras(['f1', 'f2'], 'b1', []),
      ).rejects.toThrow('One or more Fokeras not found');
    });

    it('should throw FORBIDDEN if some fokeras belong to a different board', async () => {
      mockPrisma8.orm.public.Fokera.all.mockResolvedValue([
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
      mockPrisma8.orm.public.Fokera.all.mockResolvedValue([
        { id: 'f1', thoughtsBoardId: 'b1' },
        { id: 'f2', thoughtsBoardId: 'b1' },
      ]);
      const result = await service.deleteFokeras(['f1', 'f2'], 'b1', [], 'u1');
      expect(result).toBe(true);
      expect(mockPrisma8.transaction).toHaveBeenCalled();
    });
  });
});
