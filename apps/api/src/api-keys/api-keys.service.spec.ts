import { Test, TestingModule } from '@nestjs/testing';
import { ApiKeysService } from './api-keys.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('ApiKeysService', () => {
  let service: ApiKeysService;
  let mockPrisma8: any;

  beforeEach(async () => {
    jest.clearAllMocks();

    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ApiKeysService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
      ],
    }).compile();

    service = module.get<ApiKeysService>(ApiKeysService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createApiKey', () => {
    it('should create an API key with correct prefix and hashed value', async () => {
      const mockResult = {
        id: 'key1',
        name: 'Test Key',
        userId: 'user1',
        prefix: 'lyx_live_some-prefix',
        createdAt: new Date(),
        expiresAt: null,
      };
      mockPrisma8.orm.public.ApiKey.create.mockResolvedValue(mockResult);

      const result = await service.createApiKey('user1', 'Test Key');
      expect(result).toBeDefined();
      expect(result.key).toContain('lyx_live_');
      expect(mockPrisma8.orm.public.ApiKey.create).toHaveBeenCalled();
    });
  });

  describe('listApiKeys', () => {
    it('should return a list of API keys for user', async () => {
      const mockResult = [
        { id: 'key1', name: 'Test Key 1' },
        { id: 'key2', name: 'Test Key 2' },
      ];
      mockPrisma8.orm.public.ApiKey.all.mockResolvedValue(mockResult);

      const result = await service.listApiKeys('user1');
      expect(result).toHaveLength(2);
      expect(mockPrisma8.orm.public.ApiKey.where).toHaveBeenCalledWith({
        userId: 'user1',
      });
      expect(mockPrisma8.orm.public.ApiKey.all).toHaveBeenCalled();
    });
  });

  describe('revokeApiKey', () => {
    it('should delete the key if it exists and belongs to the user', async () => {
      mockPrisma8.orm.public.ApiKey.first.mockResolvedValue({
        id: 'key1',
        userId: 'user1',
      });
      mockPrisma8.orm.public.ApiKey.deleteFirst.mockResolvedValue({ id: 'key1' });

      const result = await service.revokeApiKey('user1', 'key1');
      expect(result).toBe(true);
      expect(mockPrisma8.orm.public.ApiKey.where).toHaveBeenCalledWith({
        id: 'key1',
        userId: 'user1',
      });
      expect(mockPrisma8.orm.public.ApiKey.where).toHaveBeenCalledWith({
        id: 'key1',
      });
      expect(mockPrisma8.orm.public.ApiKey.deleteFirst).toHaveBeenCalled();
    });

    it('should throw an error if the key does not exist or user mismatch', async () => {
      mockPrisma8.orm.public.ApiKey.first.mockResolvedValue(null);

      await expect(service.revokeApiKey('user1', 'key1')).rejects.toThrow(
        'API Key not found',
      );
      expect(mockPrisma8.orm.public.ApiKey.deleteFirst).not.toHaveBeenCalled();
    });
  });

  describe('verifyApiKey', () => {
    it('should return the apiKey if valid and not expired', async () => {
      const mockResult = {
        id: 'key1',
        name: 'Test Key',
        expiresAt: null,
        user: { id: 'user1', email: 'test@example.com' },
      };
      mockPrisma8.orm.public.ApiKey.first.mockResolvedValue(mockResult);

      const result = await service.verifyApiKey('lyx_live_some-raw-key');
      expect(result).toEqual(mockResult);
      expect(mockPrisma8.orm.public.ApiKey.where).toHaveBeenCalledWith({
        keyHash: expect.any(String),
      });
      expect(mockPrisma8.orm.public.ApiKey.first).toHaveBeenCalled();
    });

    it('should return null if key does not exist', async () => {
      mockPrisma8.orm.public.ApiKey.first.mockResolvedValue(null);

      const result = await service.verifyApiKey('lyx_live_some-raw-key');
      expect(result).toBeNull();
    });

    it('should return null if key is expired', async () => {
      const pastDate = new Date(Date.now() - 10000);
      const mockResult = {
        id: 'key1',
        name: 'Test Key',
        expiresAt: pastDate,
        user: { id: 'user1', email: 'test@example.com' },
      };
      mockPrisma8.orm.public.ApiKey.first.mockResolvedValue(mockResult);

      const result = await service.verifyApiKey('lyx_live_some-raw-key');
      expect(result).toBeNull();
    });
  });
});
