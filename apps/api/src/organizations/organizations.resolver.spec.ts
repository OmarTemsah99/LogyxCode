import { Test, TestingModule } from '@nestjs/testing';
import { GraphQLError } from 'graphql';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { toActorContext } from '../core/actor-context.helper.js';
import { CORE_REPOSITORIES } from '../core/core.tokens.js';
import { OrganizationsResolver } from './organizations.resolver.js';
import {
  OrganizationsService,
  type MemberRecord,
  type OrganizationRecord,
} from './organizations.service.js';
import { WorkspaceGuard } from './workspace.guard.js';
import { WorkspaceOwnerGuard } from './workspace-owner.guard.js';

const NOW = new Date('2026-06-01T00:00:00.000Z');

describe('OrganizationsResolver', () => {
  let resolver: OrganizationsResolver;

  const mockFindUserOrganizations =
    jest.fn<OrganizationsService['findUserOrganizations']>();
  const mockFindOne = jest.fn<OrganizationsService['findOne']>();
  const mockFindMembers = jest.fn<OrganizationsService['findMembers']>();
  const mockFindMembership = jest.fn<OrganizationsService['findMembership']>();
  const mockDeleteOrganization =
    jest.fn<OrganizationsService['deleteOrganization']>();

  const mockOrganizationsService = {
    findUserOrganizations: mockFindUserOrganizations,
    findOne: mockFindOne,
    findMembers: mockFindMembers,
    findMembership: mockFindMembership,
    deleteOrganization: mockDeleteOrganization,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationsResolver,
        { provide: OrganizationsService, useValue: mockOrganizationsService },
        { provide: CORE_REPOSITORIES, useValue: {} },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WorkspaceOwnerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<OrganizationsResolver>(OrganizationsResolver);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('findMyOrganizations', () => {
    it('should return organizations for the current user session', async () => {
      const session = { user: { id: 'user1' } } as UserSession;
      const orgs: OrganizationRecord[] = [
        {
          id: 'org1',
          name: 'Test Org',
          slug: 'test-org',
          logo: null,
          metadata: null,
          createdAt: NOW,
        },
      ];
      mockFindUserOrganizations.mockResolvedValue(orgs);

      const result = await resolver.findMyOrganizations(session);
      expect(result).toEqual(orgs);
      expect(mockFindUserOrganizations).toHaveBeenCalledWith(
        'user1',
        toActorContext(session),
      );
    });
  });

  describe('findOne', () => {
    it('should delegate organization lookup with actor context', async () => {
      const org: OrganizationRecord = {
        id: 'org1',
        name: 'Test Org',
        slug: 'test-org',
        logo: null,
        metadata: null,
        createdAt: NOW,
      };
      const session = { user: { id: 'user1' } } as UserSession;
      mockFindOne.mockResolvedValue(org);

      const result = await resolver.findOne('org1', session);
      expect(result).toEqual(org);
      expect(mockFindOne).toHaveBeenCalledWith('org1', toActorContext(session));
    });

    it('should propagate UNAUTHORIZED error for non-members', async () => {
      const session = { user: { id: 'user1' } } as UserSession;
      mockFindOne.mockRejectedValue(
        new GraphQLError(
          'Unauthorized: You are not a member of this workspace',
          { extensions: { code: 'UNAUTHORIZED' } },
        ),
      );

      await expect(resolver.findOne('org1', session)).rejects.toThrow(
        'Unauthorized: You are not a member of this workspace',
      );
    });
  });

  describe('findMembers', () => {
    it('should return members for a workspace', async () => {
      const session = { user: { id: 'user1' } } as UserSession;
      const members: MemberRecord[] = [
        {
          id: 'm1',
          userId: 'user1',
          organizationId: 'org1',
          role: 'member',
          email: 'user1@example.com',
          createdAt: NOW,
        },
      ];
      mockFindMembers.mockResolvedValue(members);

      const result = await resolver.findMembers('org1', session);
      expect(result).toEqual(members);
      expect(mockFindMembers).toHaveBeenCalledWith(
        'org1',
        toActorContext(session),
      );
    });
  });

  describe('deleteOrganization', () => {
    it('should delete an organization and return it', async () => {
      const session = { user: { id: 'owner1' } } as UserSession;
      const org: OrganizationRecord = {
        id: 'org1',
        name: 'Test Org',
        slug: 'test-org',
        logo: null,
        metadata: null,
        createdAt: NOW,
      };
      mockDeleteOrganization.mockResolvedValue(org);

      const result = await resolver.deleteOrganization('org1', session);
      expect(result).toEqual(org);
      expect(mockDeleteOrganization).toHaveBeenCalledWith(
        'org1',
        toActorContext(session),
      );
    });
  });
});
