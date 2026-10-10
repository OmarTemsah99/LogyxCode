import { Test, TestingModule } from '@nestjs/testing';
import { HealthCheckController } from './health-check.controller.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Prisma8Service } from './prisma8.service.js';

describe('HealthCheckController', () => {
  let controller: HealthCheckController;

  beforeEach(async () => {
    const all = jest.fn().mockResolvedValue([] as never);
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthCheckController],
      providers: [
        {
          provide: Prisma8Service,
          useValue: {
            orm: { public: { User: { limit: () => ({ all }) } } },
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

      expect(result).toHaveProperty('status', 'ok');
      expect(result).toHaveProperty('timestamp');

      // Verify timestamp is a valid ISO date string
      const date = new Date(result.timestamp);
      expect(date.toISOString()).toBe(result.timestamp);
    });
  });
});
