import { Test, TestingModule } from '@nestjs/testing';
import { UsersResolver } from './users.resolver.js';
import { UsersService } from './users.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('UsersResolver', () => {
  let resolver: UsersResolver;
  let service: UsersService;

  const mockUsersService = {
    createUser: jest.fn(),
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

  describe('createUser', () => {
    it('should call usersService.createUser with correct data', async () => {
      const createUserInput = { email: 'test@example.com', name: 'Test User', password: 'password' };
      const createdUser = { id: '1', ...createUserInput };
      (service.createUser as any).mockResolvedValue(createdUser);

      const result = await resolver.createUser(createUserInput);
      expect(result).toEqual(createdUser);
      expect(service.createUser).toHaveBeenCalledWith(createUserInput);
    });
  });

  describe('findAll', () => {
    it('should return an array of users', async () => {
      const users = [{ id: '1', name: 'John' }, { id: '2', name: 'Jane' }];
      (service.users as any).mockResolvedValue(users);

      const result = await resolver.findAll();
      expect(result).toEqual(users);
      expect(service.users).toHaveBeenCalledWith({});
    });
  });

  describe('findOne', () => {
    it('should return a user by id', async () => {
      const user = { id: '1', name: 'John' };
      (service.user as any).mockResolvedValue(user);

      const result = await resolver.findOne('1');
      expect(result).toEqual(user);
      expect(service.user).toHaveBeenCalledWith({ id: '1' });
    });
  });

  describe('updateUser', () => {
    it('should call usersService.updateUser with correct parameters', async () => {
      const updateUserInput = { id: '1', name: 'Updated Name' };
      const updatedUser = { id: '1', name: 'Updated Name', email: 'test@example.com' };
      (service.updateUser as any).mockResolvedValue(updatedUser);

      const result = await resolver.updateUser(updateUserInput);
      expect(result).toEqual(updatedUser);
      expect(service.updateUser).toHaveBeenCalledWith({
        where: { id: updateUserInput.id },
        data: updateUserInput,
      });
    });
  });

  describe('removeUser', () => {
    it('should call usersService.deleteUser with the correct id', async () => {
      const deletedUser = { id: '1', name: 'Deleted User' };
      (service.deleteUser as any).mockResolvedValue(deletedUser);

      const result = await resolver.removeUser('1');
      expect(result).toEqual(deletedUser);
      expect(service.deleteUser).toHaveBeenCalledWith({ id: '1' });
    });
  });
});
