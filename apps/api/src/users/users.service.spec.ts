import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { GraphQLError } from 'graphql';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createId } from '@paralleldrive/cuid2';
import {
  LogyxKernel,
  createUsersPlugin,
  type ActorContext,
  type UserEntity,
} from '@logyx/core';
import {
  createInMemoryAdapters,
  type InMemoryDbState,
} from '@logyx/core/testing';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { UsersService } from './users.service.js';

const NOW = new Date('2026-01-01T00:00:00.000Z');

function makeActor(userId: string): ActorContext {
  return {
    userId,
    name: null,
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

function seedUser(
  state: InMemoryDbState,
  overrides: Partial<UserEntity> & { id: string; email: string },
): UserEntity {
  const user: UserEntity = {
    name: null,
    emailVerified: false,
    image: null,
    settings: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
  state.users.set(user.id, user);
  return user;
}

describe('UsersService', () => {
  let service: UsersService;
  let state: InMemoryDbState;

  beforeEach(async () => {
    let idSeq = 0;
    jest.mocked(createId).mockImplementation(() => `cuid-${++idSeq}`);

    const setup = createInMemoryAdapters(NOW);
    state = setup.state;

    const kernel = new LogyxKernel(setup.adapters);
    kernel.registerPlugin(createUsersPlugin());
    await kernel.boot();

    const module: TestingModule = await Test.createTestingModule({
      providers: [UsersService, { provide: LOGYX_KERNEL, useValue: kernel }],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('user', () => {
    it('should return a user by unique identifier', async () => {
      const user = seedUser(state, {
        id: '1',
        email: 'john@example.com',
        name: 'John Doe',
      });

      const result = await service.user({ id: '1' });
      expect(result).toEqual(user);
    });

    it('should return a user by email', async () => {
      const user = seedUser(state, {
        id: '1',
        email: 'john@example.com',
        name: 'John Doe',
      });

      const result = await service.user({ email: 'john@example.com' });
      expect(result).toEqual(user);
    });

    it('should return null if user not found', async () => {
      const result = await service.user({ id: 'missing' });
      expect(result).toBeNull();
    });
  });

  describe('users', () => {
    it('should return an array of users with pagination and ordering', async () => {
      seedUser(state, {
        id: '1',
        email: 'john@example.com',
        name: 'John Doe',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      });
      seedUser(state, {
        id: '2',
        email: 'jane@example.com',
        name: 'Jane Doe',
        createdAt: new Date('2026-01-02T00:00:00.000Z'),
      });

      const result = await service.users({
        skip: 0,
        take: 10,
        orderBy: { createdAt: 'desc' },
      });
      expect(result.map((u) => u.id)).toEqual(['2', '1']);
    });
  });

  describe('createUser', () => {
    it('should create a user', async () => {
      const created = await service.createUser({
        id: '2',
        email: 'new@example.com',
        name: 'New User',
      });

      expect(created).toMatchObject({
        id: '2',
        email: 'new@example.com',
        name: 'New User',
      });
      expect(state.users.get('2')).toBeDefined();
    });
  });

  describe('updateUser', () => {
    it('should update a user without actor (internal update)', async () => {
      seedUser(state, {
        id: '1',
        email: 'john@example.com',
        name: 'John Doe',
      });

      const result = await service.updateUser({
        where: { id: '1' },
        data: { name: 'Jane Doe' },
      });
      expect(result.name).toBe('Jane Doe');
    });

    it('should allow updating own profile when actor matches', async () => {
      seedUser(state, {
        id: '1',
        email: 'john@example.com',
        name: 'John Doe',
      });

      const result = await service.updateUser(
        { where: { id: '1' }, data: { name: 'Self Updated' } },
        makeActor('1'),
      );
      expect(result.name).toBe('Self Updated');
    });

    it('should reject updating another user profile when actor mismatches', async () => {
      seedUser(state, {
        id: '2',
        email: 'other@example.com',
        name: 'Other User',
      });

      await expect(
        service.updateUser(
          { where: { id: '2' }, data: { name: 'Hijacked' } },
          makeActor('1'),
        ),
      ).rejects.toThrow(GraphQLError);
    });
  });

  describe('deleteUser', () => {
    it('should delete a user and return it', async () => {
      const user = seedUser(state, {
        id: '1',
        email: 'john@example.com',
        name: 'John Doe',
      });

      const result = await service.deleteUser({ id: '1' }, makeActor('1'));
      expect(result).toEqual(user);
      expect(state.users.has('1')).toBe(false);
    });

    it('should throw NotFoundException if user does not exist', async () => {
      await expect(service.deleteUser({ id: 'missing' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should reject deleting another user profile when actor mismatches', async () => {
      seedUser(state, {
        id: '2',
        email: 'other@example.com',
        name: 'Other User',
      });

      await expect(
        service.deleteUser({ id: '2' }, makeActor('1')),
      ).rejects.toThrow(GraphQLError);
    });
  });
});
