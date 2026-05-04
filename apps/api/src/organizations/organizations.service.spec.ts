import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationsService } from './organizations.service.js';
import { PrismaService } from '../prisma.service.js';

describe('OrganizationsService', () => {
  let service: OrganizationsService;
  let prisma: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationsService,
        {
          provide: PrismaService,
          useValue: {
            organization: {
              findUnique: jest.fn(),
            },
            member: {
              findMany: jest.fn(),
              findFirst: jest.fn(),
              update: jest.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get<OrganizationsService>(OrganizationsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findOne', () => {
    it('should return a single organization', async () => {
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
    it('should return organizations for a given user', async () => {
      const org = { id: 'org1', name: 'Test Org' };
      const membership = { organization: org };
      (prisma.member.findMany as any).mockResolvedValue([membership]);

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
        include: { user: { select: { id: true, name: true, email: true, image: true } } },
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

      expect(result).toEqual([{ ...member, email: 'existing@example.com' }]);
      expect(prisma.member.update).not.toHaveBeenCalled();
    });
  });

  describe('findMembership', () => {
    it('should return a specific membership', async () => {
      const member = { id: 'm1', organizationId: 'org1', userId: 'user1' };
      (prisma.member.findFirst as any).mockResolvedValue(member);

      const result = await service.findMembership('org1', 'user1');
      expect(result).toEqual(member);
      expect(prisma.member.findFirst).toHaveBeenCalledWith({
        where: { organizationId: 'org1', userId: 'user1' },
      });
    });
  });
});
