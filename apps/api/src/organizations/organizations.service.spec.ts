import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationsService } from './organizations.service.js';
import { PrismaService } from '../prisma.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('OrganizationsService', () => {
  let service: OrganizationsService;
  let prisma: PrismaService;

  const mockPrisma = {
    organization: {
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
    member: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<OrganizationsService>(OrganizationsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findOne', () => {
    it('should return an organization by id', async () => {
      const org = { id: 'org1', name: 'Test Org' };
      (prisma.organization.findUnique as any).mockResolvedValue(org);

      const result = await service.findOne('org1');
      expect(result).toEqual(org);
      expect(prisma.organization.findUnique).toHaveBeenCalledWith({
        where: { id: 'org1' },
      });
    });
  });

  describe('findUserOrganizations', () => {
    it('should return an array of organizations for a user', async () => {
      const org = { id: 'org1', name: 'Test Org' };
      const memberships = [
        {
          id: 'm1',
          userId: 'user1',
          organizationId: 'org1',
          organization: org,
        },
      ];
      (prisma.member.findMany as any).mockResolvedValue(memberships);

      const result = await service.findUserOrganizations('user1');
      expect(result).toEqual([org]);
      expect(prisma.member.findMany).toHaveBeenCalledWith({
        where: { userId: 'user1' },
        select: { organization: true },
        orderBy: { createdAt: 'asc' },
      });
    });
  });

  describe('findMembers', () => {
    it('should return members of an organization and update missing emails', async () => {
      const user = { id: 'user1', email: 'test@example.com' };
      const member = {
        id: 'm1',
        userId: 'user1',
        organizationId: 'org1',
        email: null,
        user,
      };
      (prisma.member.findMany as any).mockResolvedValue([member]);
      (prisma.member.update as any).mockResolvedValue({
        ...member,
        email: 'test@example.com',
      });

      const result = await service.findMembers('org1');

      expect(result).toEqual([{ ...member, email: 'test@example.com' }]);
      expect(prisma.member.findMany).toHaveBeenCalledWith({
        where: { organizationId: 'org1' },
        include: {
          user: { select: { id: true, name: true, email: true, image: true } },
        },
        orderBy: { createdAt: 'asc' },
      });
      expect(prisma.member.update).toHaveBeenCalledWith({
        where: { id: 'm1' },
        data: { email: 'test@example.com' },
      });
    });

    it('should return members without updating if email exists', async () => {
      const user = { id: 'user2', email: 'test2@example.com' };
      const member = {
        id: 'm2',
        userId: 'user2',
        organizationId: 'org1',
        email: 'existing@example.com',
        user,
      };
      (prisma.member.findMany as any).mockResolvedValue([member]);

      const result = await service.findMembers('org1');

      expect(result).toEqual([member]);
      expect(prisma.member.update).not.toHaveBeenCalled();
    });
  });

  describe('findMembership', () => {
    it('should return a membership record', async () => {
      const member = { id: 'm1', userId: 'user1', organizationId: 'org1' };
      (prisma.member.findFirst as any).mockResolvedValue(member);

      const result = await service.findMembership('org1', 'user1');
      expect(result).toEqual(member);
      expect(prisma.member.findFirst).toHaveBeenCalledWith({
        where: { organizationId: 'org1', userId: 'user1' },
      });
    });
  });

  describe('deleteOrganization', () => {
    it('should delete an organization by id', async () => {
      const org = { id: 'org1', name: 'Test Org' };
      (prisma.organization.delete as any).mockResolvedValue(org);

      const result = await service.deleteOrganization('org1');
      expect(result).toEqual(org);
      expect(prisma.organization.delete).toHaveBeenCalledWith({
        where: { id: 'org1' },
      });
    });
  });
});
