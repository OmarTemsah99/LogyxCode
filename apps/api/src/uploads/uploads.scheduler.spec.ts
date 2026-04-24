import { Test, TestingModule } from '@nestjs/testing';
import { UploadsScheduler } from './uploads.scheduler.js';
import { UploadsService } from './uploads.service.js';
import { Logger } from '@nestjs/common';
import {
  beforeEach,
  afterEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

describe('UploadsScheduler', () => {
  let scheduler: UploadsScheduler;
  let loggerLogSpy: any;
  let loggerErrorSpy: any;

  const mockUploadsService = {
    purgeExpiredUploads: jest.fn<() => Promise<number>>(),
  };

  beforeEach(async () => {
    loggerLogSpy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    loggerErrorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UploadsScheduler,
        {
          provide: UploadsService,
          useValue: mockUploadsService,
        },
      ],
    }).compile();

    scheduler = module.get<UploadsScheduler>(UploadsScheduler);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(scheduler).toBeDefined();
  });

  describe('handleCron', () => {
    it('should successfully purge expired uploads and log the count', async () => {
      const purgedCount = 5;
      mockUploadsService.purgeExpiredUploads.mockResolvedValue(purgedCount);

      await scheduler.handleCron();

      expect(loggerLogSpy).toHaveBeenCalledWith(
        'Starting daily purge of expired uploads...',
      );
      expect(mockUploadsService.purgeExpiredUploads).toHaveBeenCalledTimes(1);
      expect(loggerLogSpy).toHaveBeenCalledWith(
        `Successfully purged ${purgedCount} expired upload(s).`,
      );
      expect(loggerErrorSpy).not.toHaveBeenCalled();
    });

    it('should log an error if purgeExpiredUploads fails', async () => {
      const error = new Error('Database error');
      mockUploadsService.purgeExpiredUploads.mockRejectedValue(error);

      await scheduler.handleCron();

      expect(loggerLogSpy).toHaveBeenCalledWith(
        'Starting daily purge of expired uploads...',
      );
      expect(mockUploadsService.purgeExpiredUploads).toHaveBeenCalledTimes(1);
      expect(loggerErrorSpy).toHaveBeenCalledWith(
        'Failed to purge expired uploads',
        error,
      );
      expect(loggerLogSpy).not.toHaveBeenCalledWith(
        expect.stringContaining('Successfully purged'),
      );
    });
  });
});
