import { Test, TestingModule } from '@nestjs/testing';
import { UsersResolver } from './users.resolver.js';
import { UsersService } from './users.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { UserSession } from '@thallesp/nestjs-better-auth';

describe('UsersResolver', () => {
  let resolver: UsersResolver;
  let service: UsersService;

  const mockUsersService = {
    users: jest.fn(),
    user: jest.fn(),
    updateUser: jest.fn(),
    deleteUser: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersResolver,
        { provide: UsersService, useValue: mockUsersService },
      ],
    }).compile();

    resolver = module.get<UsersResolver>(UsersResolver);
    service = module.get<UsersService>(UsersService);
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
    it('should call usersService.updateUser with correct parameters', async () => {
      const updateUserInput = { id: '1', name: 'Updated Name' };
      const updatedUser = {
        id: '1',
        name: 'Updated Name',
        email: 'test@example.com',
      };
      const mockSession = { user: { id: '1' } } as unknown as UserSession;
      (service.updateUser as any).mockResolvedValue(updatedUser);

      const result = await resolver.updateUser(updateUserInput, mockSession);
      expect(result).toEqual(updatedUser);
      expect(service.updateUser).toHaveBeenCalledWith({
        where: { id: updateUserInput.id },
        data: updateUserInput,
      });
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
    it('should call usersService.deleteUser with the correct id', async () => {
      const deletedUser = { id: '1', name: 'Deleted User' };
      const mockSession = { user: { id: '1' } } as unknown as UserSession;
      (service.deleteUser as any).mockResolvedValue(deletedUser);

      const result = await resolver.removeUser('1', mockSession);
      expect(result).toEqual(deletedUser);
      expect(service.deleteUser).toHaveBeenCalledWith({ id: '1' });
    });

    it('should throw Unauthorized if removing another users profile', () => {
      const mockSession = { user: { id: '1' } } as unknown as UserSession;

      expect(() => resolver.removeUser('2', mockSession)).toThrow(
        'Unauthorized: You can only delete your own user profile',
      );
    });
  });
});
