import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { beforeEach, describe, expect, it } from '@jest/globals';

import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('UsersService', () => {
  let service: UsersService;
  let mockPrisma8: any;

  beforeEach(async () => {
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('user', () => {
    it('should return a user by unique identifier', async () => {
      const user = { id: '1', name: 'John Doe' };
      mockPrisma8.orm.public.User.first.mockResolvedValue(user);

      const result = await service.user({ id: '1' });
      expect(result).toEqual(user);
      expect(mockPrisma8.orm.public.User.first).toHaveBeenCalledWith({
        id: '1',
      });
    });

    it('should return null if user not found', async () => {
      mockPrisma8.orm.public.User.first.mockResolvedValue(null);

      const result = await service.user({ id: '1' });
      expect(result).toBeNull();
    });
  });

  describe('users', () => {
    it('should return an array of users', async () => {
      const users = [
        { id: '1', name: 'John Doe' },
        { id: '2', name: 'Jane Doe' },
      ];
      mockPrisma8.orm.public.User.all.mockResolvedValue(users);

      const result = await service.users({ skip: 0, take: 10 });
      expect(result).toEqual(users);
      expect(mockPrisma8.orm.public.User.offset).toHaveBeenCalledWith(0);
      expect(mockPrisma8.orm.public.User.limit).toHaveBeenCalledWith(10);
      expect(mockPrisma8.orm.public.User.all).toHaveBeenCalled();
    });
  });

  describe('createUser', () => {
    it('should create a user', async () => {
      const userData = { id: '2', email: 'new@example.com', name: 'New User' };
      const createdUser = { ...userData };
      mockPrisma8.orm.public.User.create.mockResolvedValue(createdUser);

      const result = await service.createUser(userData);
      expect(result).toEqual(createdUser);
      expect(mockPrisma8.orm.public.User.create).toHaveBeenCalledWith(userData);
    });
  });

  describe('updateUser', () => {
    it('should update a user', async () => {
      const user = { id: '1', name: 'Jane Doe' };
      const updateData = { name: 'Jane Doe' };
      mockPrisma8.orm.public.User.updateFirst.mockResolvedValue(user);

      const result = await service.updateUser({
        where: { id: '1' },
        data: updateData,
      });
      expect(result).toEqual(user);
      expect(mockPrisma8.orm.public.User.where).toHaveBeenCalledWith({ id: '1' });
      expect(mockPrisma8.orm.public.User.updateFirst).toHaveBeenCalledWith(updateData);
    });
  });

  describe('deleteUser', () => {
    it('should delete a user', async () => {
      const user = { id: '1', name: 'John Doe' };
      mockPrisma8.orm.public.User.deleteFirst.mockResolvedValue(user);

      const result = await service.deleteUser({ id: '1' });
      expect(result).toEqual(user);
      expect(mockPrisma8.orm.public.User.where).toHaveBeenCalledWith({ id: '1' });
      expect(mockPrisma8.orm.public.User.deleteFirst).toHaveBeenCalled();
    });
  });
});
