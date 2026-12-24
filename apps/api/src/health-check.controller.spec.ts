import { Test, TestingModule } from '@nestjs/testing';
import { ServiceUnavailableException } from '@nestjs/common';
import { HealthCheckController } from './health-check.controller.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { CORE_REPOSITORIES } from './core/core.tokens.js';

describe('HealthCheckController', () => {
  let controller: HealthCheckController;
  let listUsers: jest.Mock<() => Promise<unknown[]>>;

  beforeEach(async () => {
    listUsers = jest.fn<() => Promise<unknown[]>>().mockResolvedValue([]);
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthCheckController],
      providers: [
        {
          provide: CORE_REPOSITORIES,
          useValue: {
            users: { list: listUsers },
          },
        },
      ],
    }).compile();

    controller = module.get<HealthCheckController>(HealthCheckController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('check', () => {
    it('should return status ok and a valid timestamp', async () => {
      const result = await controller.check();

      expect(listUsers).toHaveBeenCalledWith({ take: 1 });
      expect(result).toHaveProperty('status', 'ok');
      expect(result).toHaveProperty('timestamp');

      // Verify timestamp is a valid ISO date string
      const date = new Date(result.timestamp);
      expect(date.toISOString()).toBe(result.timestamp);
    });

    it('should throw ServiceUnavailableException when repository query fails', async () => {
      listUsers.mockRejectedValueOnce(new Error('db down'));

      await expect(controller.check()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });
});
