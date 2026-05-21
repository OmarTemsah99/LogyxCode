import { Test, TestingModule } from '@nestjs/testing';
import { ApiKeysService } from './api-keys.service.js';
import { PrismaService } from '../prisma.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createPrismaMock } from '../test-utils/prisma.mock.js';

describe('ApiKeysService', () => {
  let service: ApiKeysService;
  let prisma: PrismaService;
  let mockPrisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();

    mockPrisma = createPrismaMock();
    mockPrisma.apiKey = {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ApiKeysService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<ApiKeysService>(ApiKeysService);
    prisma = module.get<PrismaService>(PrismaService);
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
      mockPrisma.apiKey.create.mockResolvedValue(mockResult);

      const result = await service.createApiKey('user1', 'Test Key');
      expect(result).toBeDefined();
      expect(result.key).toContain('lyx_live_');
      expect(mockPrisma.apiKey.create).toHaveBeenCalled();
    });
  });

  describe('listApiKeys', () => {
    it('should return a list of API keys for user', async () => {
      const mockResult = [
        { id: 'key1', name: 'Test Key 1' },
        { id: 'key2', name: 'Test Key 2' },
      ];
      mockPrisma.apiKey.findMany.mockResolvedValue(mockResult);

      const result = await service.listApiKeys('user1');
      expect(result).toHaveLength(2);
      expect(mockPrisma.apiKey.findMany).toHaveBeenCalledWith({
        where: { userId: 'user1' },
        orderBy: { createdAt: 'desc' },
      });
    });
  });

  describe('revokeApiKey', () => {
    it('should delete the key if it exists and belongs to the user', async () => {
      mockPrisma.apiKey.findFirst.mockResolvedValue({
        id: 'key1',
        userId: 'user1',
      });
      mockPrisma.apiKey.delete.mockResolvedValue({ id: 'key1' });

      const result = await service.revokeApiKey('user1', 'key1');
      expect(result).toBe(true);
      expect(mockPrisma.apiKey.findFirst).toHaveBeenCalledWith({
        where: { id: 'key1', userId: 'user1' },
      });
      expect(mockPrisma.apiKey.delete).toHaveBeenCalledWith({
        where: { id: 'key1' },
      });
    });

    it('should throw an error if the key does not exist or user mismatch', async () => {
      mockPrisma.apiKey.findFirst.mockResolvedValue(null);

      await expect(service.revokeApiKey('user1', 'key1')).rejects.toThrow(
        'API Key not found',
      );
      expect(mockPrisma.apiKey.delete).not.toHaveBeenCalled();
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
      mockPrisma.apiKey.findUnique.mockResolvedValue(mockResult);

      const result = await service.verifyApiKey('lyx_live_some-raw-key');
      expect(result).toEqual(mockResult);
    });

    it('should return null if key does not exist', async () => {
      mockPrisma.apiKey.findUnique.mockResolvedValue(null);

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
      mockPrisma.apiKey.findUnique.mockResolvedValue(mockResult);

      const result = await service.verifyApiKey('lyx_live_some-raw-key');
      expect(result).toBeNull();
    });
  });
});
