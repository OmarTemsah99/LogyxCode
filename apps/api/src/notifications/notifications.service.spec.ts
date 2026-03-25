import { Test, TestingModule } from '@nestjs/testing';
import { NotificationService } from './notifications.service.js';
import { PrismaService } from '../prisma.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('NotificationService', () => {
  let service: NotificationService;
  let prisma: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationService,
        {
          provide: PrismaService,
          useValue: {
            notification: {
              delete: jest.fn(),
            },
            user: {
              findUnique: jest.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get<NotificationService>(NotificationService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  describe('markAsRead', () => {
    it('should return null when notification to delete is not found (P2025)', async () => {
      const error = new Error('Record not found');
      (error as any).code = 'P2025';
      (prisma.notification.delete as any).mockRejectedValue(error);

      const result = await service.markAsRead('non-existent-id');
      expect(result).toBeNull();
      expect(prisma.notification.delete).toHaveBeenCalledWith({
        where: { id: 'non-existent-id' },
      });
    });

    it('should return the deleted notification when found', async () => {
      const mockNotification = { id: '1', userId: 'user1', read: false };
      (prisma.notification.delete as any).mockResolvedValue(mockNotification);

      const result = await service.markAsRead('1');
      expect(result).toEqual(mockNotification);
      expect(prisma.notification.delete).toHaveBeenCalledWith({
        where: { id: '1' },
      });
    });

    it('should rethrow other errors', async () => {
      const error = new Error('Database connection failed');
      (prisma.notification.delete as any).mockRejectedValue(error);

      await expect(service.markAsRead('1')).rejects.toThrow(
        'Database connection failed',
      );
    });
  });
});
