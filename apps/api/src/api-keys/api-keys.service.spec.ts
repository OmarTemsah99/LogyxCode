import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createId } from '@paralleldrive/cuid2';
import { LogyxKernel, createApiKeysPlugin } from '@logyx/core';
import {
  createInMemoryAdapters,
  type InMemoryDbState,
} from '@logyx/core/testing';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { ApiKeysService } from './api-keys.service.js';

const NOW = new Date('2026-01-01T00:00:00.000Z');

describe('ApiKeysService', () => {
  let service: ApiKeysService;
  let state: InMemoryDbState;

  beforeEach(async () => {
    let idSeq = 0;
    jest.mocked(createId).mockImplementation(() => `cuid-${++idSeq}`);

    const setup = createInMemoryAdapters(NOW);
    state = setup.state;
    state.users.set('user1', {
      id: 'user1',
      email: 'test@example.com',
      name: 'Test User',
      image: null,
      emailVerified: true,
      settings: null,
      createdAt: NOW,
      updatedAt: NOW,
    });

    const kernel = new LogyxKernel(setup.adapters);
    kernel.registerPlugin(createApiKeysPlugin());
    await kernel.boot();

    const module: TestingModule = await Test.createTestingModule({
      providers: [ApiKeysService, { provide: LOGYX_KERNEL, useValue: kernel }],
    }).compile();

    service = module.get<ApiKeysService>(ApiKeysService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createApiKey', () => {
    it('should create an API key with correct prefix and hashed value', async () => {
      const result = await service.createApiKey('user1', 'Test Key');

      expect(result.name).toBe('Test Key');
      expect(result.userId).toBe('user1');
      expect(result.key).toMatch(/^lyx_live_/);
      expect(result.prefix).toBe(result.key.slice(0, 16));
      expect(result.keyHash).not.toBe(result.key);
      expect(state.apiKeys.has(result.id)).toBe(true);
    });

    it('should create a read-only API key with lyx_live_ro_ prefix', async () => {
      const result = await service.createApiKey(
        'user1',
        'RO Key',
        undefined,
        true,
      );

      expect(result.key).toMatch(/^lyx_live_ro_/);
      expect(result.prefix.startsWith('lyx_live_ro_')).toBe(true);
    });
  });

  describe('listApiKeys', () => {
    it('should return only API keys belonging to the user', async () => {
      await service.createApiKey('user1', 'Test Key 1');
      await service.createApiKey('user1', 'Test Key 2');
      await service.createApiKey('user2', 'Other User Key');

      const result = await service.listApiKeys('user1');
      expect(result).toHaveLength(2);
      expect(result.every((k) => k.userId === 'user1')).toBe(true);
    });
  });

  describe('revokeApiKey', () => {
    it('should delete the key if it exists and belongs to the user', async () => {
      const created = await service.createApiKey('user1', 'Revocable Key');

      const result = await service.revokeApiKey('user1', created.id);
      expect(result).toBe(true);
      expect(state.apiKeys.has(created.id)).toBe(false);
    });

    it('should throw NotFoundException if the key does not exist or user mismatch', async () => {
      const created = await service.createApiKey('user1', 'Owned Key');

      await expect(service.revokeApiKey('user2', created.id)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.revokeApiKey('user1', 'missing')).rejects.toThrow(
        'API Key not found',
      );
      expect(state.apiKeys.has(created.id)).toBe(true);
    });
  });

  describe('verifyApiKey', () => {
    it('should return the apiKey with user details if valid and not expired', async () => {
      const created = await service.createApiKey('user1', 'Valid Key');

      const result = await service.verifyApiKey(created.key);
      expect(result).toMatchObject({
        id: created.id,
        prefix: created.prefix,
        createdAt: NOW,
        user: {
          id: 'user1',
          email: 'test@example.com',
          name: 'Test User',
          image: null,
          emailVerified: true,
        },
      });
    });

    it('should return null if key does not exist', async () => {
      const result = await service.verifyApiKey('lyx_live_nonexistent');
      expect(result).toBeNull();
    });

    it('should return null if key is expired', async () => {
      const pastDate = new Date(NOW.getTime() - 10_000);
      const created = await service.createApiKey('user1', 'Expired', pastDate);

      const result = await service.verifyApiKey(created.key);
      expect(result).toBeNull();
    });
  });
});
