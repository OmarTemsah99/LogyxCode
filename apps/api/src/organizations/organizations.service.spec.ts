import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationsService } from './organizations.service.js';
import { Prisma8Service } from '../prisma8.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

describe('OrganizationsService', () => {
  let service: OrganizationsService;
  let mockPrisma8: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma8 = createPrisma8Mock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationsService,
        { provide: Prisma8Service, useValue: mockPrisma8 },
      ],
    }).compile();

    service = module.get<OrganizationsService>(OrganizationsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findOne', () => {
    it('should return an organization by id', async () => {
      const org = { id: 'org1', name: 'Test Org' };
      mockPrisma8.orm.public.Organization.first.mockResolvedValue(org);

      const result = await service.findOne('org1');
      expect(result).toEqual(org);
      expect(mockPrisma8.orm.public.Organization.first).toHaveBeenCalledWith({
        id: 'org1',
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
      mockPrisma8.orm.public.Member.all.mockResolvedValue(memberships);

      const result = await service.findUserOrganizations('user1');
      expect(result).toEqual([org]);
      expect(mockPrisma8.orm.public.Member.where).toHaveBeenCalledWith({
        userId: 'user1',
      });
      expect(mockPrisma8.orm.public.Member.include).toHaveBeenCalledWith('organization');
      expect(mockPrisma8.orm.public.Member.all).toHaveBeenCalled();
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
      mockPrisma8.orm.public.Member.all.mockResolvedValue([member]);
      mockPrisma8.orm.public.Member.update.mockResolvedValue({
        ...member,
        email: 'test@example.com',
      });

      const result = await service.findMembers('org1');

      expect(result).toEqual([{ ...member, email: 'test@example.com' }]);
      expect(mockPrisma8.orm.public.Member.where).toHaveBeenCalledWith({
        organizationId: 'org1',
      });
      expect(mockPrisma8.orm.public.Member.where).toHaveBeenCalledWith({
        id: 'm1',
      });
      expect(mockPrisma8.orm.public.Member.update).toHaveBeenCalledWith({
        email: 'test@example.com',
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
      mockPrisma8.orm.public.Member.all.mockResolvedValue([member]);

      const result = await service.findMembers('org1');

      expect(result).toEqual([member]);
      expect(mockPrisma8.orm.public.Member.update).not.toHaveBeenCalled();
    });
  });

  describe('findMembership', () => {
    it('should return a membership record', async () => {
      const member = { id: 'm1', userId: 'user1', organizationId: 'org1' };
      mockPrisma8.orm.public.Member.first.mockResolvedValue(member);

      const result = await service.findMembership('org1', 'user1');
      expect(result).toEqual(member);
      expect(mockPrisma8.orm.public.Member.where).toHaveBeenCalledWith({
        organizationId: 'org1',
        userId: 'user1',
      });
      expect(mockPrisma8.orm.public.Member.first).toHaveBeenCalled();
    });
  });

  describe('deleteOrganization', () => {
    it('should delete an organization by id', async () => {
      const org = { id: 'org1', name: 'Test Org' };
      mockPrisma8.orm.public.Organization.delete.mockResolvedValue(org);

      const result = await service.deleteOrganization('org1');
      expect(result).toEqual(org);
      expect(mockPrisma8.orm.public.Organization.where).toHaveBeenCalledWith({
        id: 'org1',
      });
      expect(mockPrisma8.orm.public.Organization.delete).toHaveBeenCalled();
    });
  });
});

