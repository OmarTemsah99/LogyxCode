import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationsResolver } from './organizations.resolver.js';
import { OrganizationsService } from './organizations.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
} from '@thallesp/nestjs-better-auth';
import { WorkspaceGuard } from './workspace.guard.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from '../prisma.service.js';

describe('OrganizationsResolver', () => {
  let resolver: OrganizationsResolver;
  let service: OrganizationsService;

  const mockOrganizationsService = {
    findUserOrganizations: jest.fn(),
    findOne: jest.fn(),
    findMembers: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationsResolver,
        { provide: OrganizationsService, useValue: mockOrganizationsService },
        { provide: PrismaService, useValue: {} },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<OrganizationsResolver>(OrganizationsResolver);
    service = module.get<OrganizationsService>(OrganizationsService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('findMyOrganizations', () => {
    it('should return organizations for the current user session', async () => {
      const session = { user: { id: 'user1' } };
      const orgs = [{ id: 'org1', name: 'Test Org' }];
      (service.findUserOrganizations as any).mockResolvedValue(orgs);

      const result = await resolver.findMyOrganizations(session as any);
      expect(result).toEqual(orgs);
      expect(service.findUserOrganizations).toHaveBeenCalledWith('user1');
    });
  });

  describe('findOne', () => {
    it('should return an organization by id', async () => {
      const org = { id: 'org1', name: 'Test Org' };
      (service.findOne as any).mockResolvedValue(org);

      const result = await resolver.findOne('org1');
      expect(result).toEqual(org);
      expect(service.findOne).toHaveBeenCalledWith('org1');
    });
  });

  describe('findMembers', () => {
    it('should return members for a workspace', async () => {
      const members = [{ id: 'm1', userId: 'user1', organizationId: 'org1' }];
      (service.findMembers as any).mockResolvedValue(members);

      const result = await resolver.findMembers('org1');
      expect(result).toEqual(members);
      expect(service.findMembers).toHaveBeenCalledWith('org1');
    });
  });
});
