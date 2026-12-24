import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { toActorContext } from '../core/actor-context.helper.js';
import { UsersResolver } from './users.resolver.js';
import { UsersService, type UserRecord } from './users.service.js';

describe('UsersResolver', () => {
  let resolver: UsersResolver;

  const mockUpdateUser = jest.fn<UsersService['updateUser']>();
  const mockDeleteUser = jest.fn<UsersService['deleteUser']>();
  const mockUsersService = {
    users: jest.fn<UsersService['users']>(),
    user: jest.fn<UsersService['user']>(),
    updateUser: mockUpdateUser,
    deleteUser: mockDeleteUser,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersResolver,
        { provide: UsersService, useValue: mockUsersService },
      ],
    }).compile();

    resolver = module.get<UsersResolver>(UsersResolver);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('findAll', () => {
    it('should throw FORBIDDEN error as directory access is restricted', () => {
      expect(() => resolver.findAll()).toThrow(
        'Access to user directory is restricted.',
      );
    });
  });

  describe('findOne', () => {
    it('should throw FORBIDDEN error as direct user lookup is restricted', () => {
      expect(() => resolver.findOne('1')).toThrow(
        'Direct user lookup is restricted.',
      );
    });
  });

  describe('updateUser', () => {
    it('should call usersService.updateUser with actor context', async () => {
      const now = new Date('2026-01-01T00:00:00.000Z');
      const updateUserInput = { id: '1', name: 'Updated Name' };
      const updatedUser: UserRecord = {
        id: '1',
        name: 'Updated Name',
        email: 'test@example.com',
        emailVerified: true,
        image: null,
        settings: null,
        createdAt: now,
        updatedAt: now,
      };
      const mockSession = { user: { id: '1' } } as unknown as UserSession;
      mockUpdateUser.mockResolvedValue(updatedUser);

      const result = await resolver.updateUser(updateUserInput, mockSession);
      expect(result).toEqual(updatedUser);
      expect(mockUpdateUser).toHaveBeenCalledWith(
        {
          where: { id: updateUserInput.id },
          data: updateUserInput,
        },
        toActorContext(mockSession),
      );
    });

    it('should throw Unauthorized if updating another users profile', () => {
      const updateUserInput = { id: '2', name: 'Updated Name' };
      const mockSession = { user: { id: '1' } } as unknown as UserSession;

      expect(() => resolver.updateUser(updateUserInput, mockSession)).toThrow(
        'Unauthorized: You can only update your own user profile',
      );
    });
  });

  describe('removeUser', () => {
    it('should call usersService.deleteUser with actor context', async () => {
      const now = new Date('2026-01-01T00:00:00.000Z');
      const deletedUser: UserRecord = {
        id: '1',
        name: 'Deleted User',
        email: 'test@example.com',
        emailVerified: true,
        image: null,
        settings: null,
        createdAt: now,
        updatedAt: now,
      };
      const mockSession = { user: { id: '1' } } as unknown as UserSession;
      mockDeleteUser.mockResolvedValue(deletedUser);

      const result = await resolver.removeUser('1', mockSession);
      expect(result).toEqual(deletedUser);
      expect(mockDeleteUser).toHaveBeenCalledWith(
        { id: '1' },
        toActorContext(mockSession),
      );
    });

    it('should throw Unauthorized if removing another users profile', () => {
      const mockSession = { user: { id: '1' } } as unknown as UserSession;

      expect(() => resolver.removeUser('2', mockSession)).toThrow(
        'Unauthorized: You can only delete your own user profile',
      );
    });
  });
});
