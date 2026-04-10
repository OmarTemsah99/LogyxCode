import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service.js';
import { PrismaService } from '../prisma.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('UsersService', () => {
  let service: UsersService;
  let prisma: PrismaService;

  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('user', () => {
    it('should return a user by unique input', async () => {
      const user = { id: '1', name: 'John Doe', email: 'john@example.com' };
      (prisma.user.findUnique as any).mockResolvedValue(user);

      const result = await service.user({ id: '1' });
      expect(result).toEqual(user);
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: '1' },
      });
    });

    it('should return null if user not found', async () => {
      (prisma.user.findUnique as any).mockResolvedValue(null);
      const result = await service.user({ id: 'non-existent' });
      expect(result).toBeNull();
    });
  });

  describe('users', () => {
    it('should return an array of users', async () => {
      const users = [
        { id: '1', name: 'John Doe' },
        { id: '2', name: 'Jane Doe' },
      ];
      (prisma.user.findMany as any).mockResolvedValue(users);

      const result = await service.users({ skip: 0, take: 10 });
      expect(result).toEqual(users);
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        skip: 0,
        take: 10,
        cursor: undefined,
        where: undefined,
        orderBy: undefined,
      });
    });
  });

  describe('createUser', () => {
    it('should create a user', async () => {
      const userData = { email: 'new@example.com', name: 'New User' };
      const createdUser = { id: '2', ...userData };
      (prisma.user.create as any).mockResolvedValue(createdUser);

      const result = await service.createUser(userData);
      expect(result).toEqual(createdUser);
      expect(prisma.user.create).toHaveBeenCalledWith({ data: userData });
    });
  });

  describe('updateUser', () => {
    it('should update a user', async () => {
      const user = { id: '1', name: 'Jane Doe', email: 'john@example.com' };
      const updateData = { name: 'Jane Doe' };
      (prisma.user.update as any).mockResolvedValue(user);

      const result = await service.updateUser({
        where: { id: '1' },
        data: updateData,
      });
      expect(result).toEqual(user);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: '1' },
        data: updateData,
      });
    });
  });

  describe('deleteUser', () => {
    it('should remove a user', async () => {
      const user = { id: '1', name: 'John Doe', email: 'john@example.com' };
      (prisma.user.delete as any).mockResolvedValue(user);

      const result = await service.deleteUser({ id: '1' });
      expect(result).toEqual(user);
      expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: '1' } });
    });
  });
});
