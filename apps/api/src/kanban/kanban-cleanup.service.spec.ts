import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { KanbanCleanupService } from './kanban-cleanup.service.js';
import { KanbanService } from './kanban.service.js';

describe('KanbanCleanupService', () => {
  let service: KanbanCleanupService;
  let mockKanbanService: { cleanupExpiredCompleted: jest.Mock };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockKanbanService = {
      cleanupExpiredCompleted: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KanbanCleanupService,
        { provide: KanbanService, useValue: mockKanbanService },
      ],
    }).compile();

    service = module.get<KanbanCleanupService>(KanbanCleanupService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('handleCleanup', () => {
    it('should log backfilled and deleted counts when both are non-zero', async () => {
      const logSpy = jest
        .spyOn(Logger.prototype, 'log')
        .mockImplementation(() => undefined);
      mockKanbanService.cleanupExpiredCompleted.mockResolvedValue({
        backfilledCount: 2,
        deletedCount: 3,
      } as never);

      await service.handleCleanup();

      expect(mockKanbanService.cleanupExpiredCompleted).toHaveBeenCalledTimes(
        1,
      );
      expect(logSpy).toHaveBeenCalledWith('Starting Kanban cleanup job...');
      expect(logSpy).toHaveBeenCalledWith(
        'Backfilled completedAt for 2 tickets.',
      );
      expect(logSpy).toHaveBeenCalledWith(
        'Kanban cleanup job finished. Deleted 3 tickets.',
      );
    });

    it('should skip backfill log when backfilledCount is zero', async () => {
      const logSpy = jest
        .spyOn(Logger.prototype, 'log')
        .mockImplementation(() => undefined);
      mockKanbanService.cleanupExpiredCompleted.mockResolvedValue({
        backfilledCount: 0,
        deletedCount: 1,
      } as never);

      await service.handleCleanup();

      expect(logSpy).not.toHaveBeenCalledWith(
        expect.stringContaining('Backfilled completedAt'),
      );
      expect(logSpy).toHaveBeenCalledWith(
        'Kanban cleanup job finished. Deleted 1 tickets.',
      );
    });
  });

  describe('onModuleInit', () => {
    it('should catch and log errors from initial cleanup', async () => {
      const errorSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      const failure = new Error('cleanup boom');
      mockKanbanService.cleanupExpiredCompleted.mockRejectedValue(
        failure as never,
      );

      service.onModuleInit();
      await Promise.resolve();
      await Promise.resolve();

      expect(errorSpy).toHaveBeenCalledWith(
        'Initial Kanban cleanup failed:',
        failure,
      );
    });
  });
});
