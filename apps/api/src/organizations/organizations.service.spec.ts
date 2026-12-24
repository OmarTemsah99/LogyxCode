import { Test, TestingModule } from '@nestjs/testing';
import { GraphQLError } from 'graphql';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createId } from '@paralleldrive/cuid2';
import {
  LogyxKernel,
  createOrganizationsPlugin,
  type ActorContext,
  type CoreRepositories,
} from '@logyx/core';
import {
  createInMemoryAdapters,
  type InMemoryDbState,
} from '@logyx/core/testing';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { OrganizationsService } from './organizations.service.js';

const NOW = new Date('2026-06-01T00:00:00.000Z');

function makeActor(userId: string): ActorContext {
  return {
    userId,
    name: null,
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

describe('OrganizationsService', () => {
  let service: OrganizationsService;
  let state: InMemoryDbState;
  let repos: CoreRepositories;

  beforeEach(async () => {
    let idSeq = 0;
    jest.mocked(createId).mockImplementation(() => `cuid-${++idSeq}`);

    const setup = createInMemoryAdapters(NOW);
    state = setup.state;
    repos = setup.adapters.repos;

    const kernel = new LogyxKernel(setup.adapters);
    kernel.registerPlugin(createOrganizationsPlugin());
    await kernel.boot();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationsService,
        { provide: LOGYX_KERNEL, useValue: kernel },
      ],
    }).compile();

    service = module.get<OrganizationsService>(OrganizationsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findOne', () => {
    it('should return an organization by id for a member', async () => {
      const org = {
        id: 'org1',
        name: 'Test Org',
        slug: 'test-org',
        logo: null,
        metadata: null,
        createdAt: NOW,
      };
      state.organizations.set('org1', org);
      state.members.set('org1:user1', {
        id: 'm1',
        userId: 'user1',
        organizationId: 'org1',
        role: 'member',
        email: 'user1@example.com',
        createdAt: NOW,
      });

      const result = await service.findOne('org1', makeActor('user1'));
      expect(result).toEqual(org);
    });

    it('should reject non-members with UNAUTHORIZED GraphQLError', async () => {
      state.organizations.set('org1', {
        id: 'org1',
        name: 'Test Org',
        slug: 'test-org',
        logo: null,
        metadata: null,
        createdAt: NOW,
      });

      await expect(
        service.findOne('org1', makeActor('stranger')),
      ).rejects.toThrow(GraphQLError);
    });
  });

  describe('findUserOrganizations', () => {
    it('should return an array of organizations for a user', async () => {
      const org = {
        id: 'org1',
        name: 'Test Org',
        slug: 'test-org',
        logo: null,
        metadata: null,
        createdAt: NOW,
      };
      state.organizations.set('org1', org);
      state.members.set('org1:user1', {
        id: 'm1',
        userId: 'user1',
        organizationId: 'org1',
        role: 'owner',
        email: 'user1@example.com',
        createdAt: NOW,
      });

      const result = await service.findUserOrganizations('user1');
      expect(result).toEqual([org]);
    });
  });

  describe('findMembers', () => {
    it('should return members with fallback user email without mutating stored record', async () => {
      state.users.set('user1', {
        id: 'user1',
        email: 'test@example.com',
        name: 'User 1',
        image: null,
        emailVerified: true,
        settings: null,
        createdAt: NOW,
        updatedAt: NOW,
      });
      state.members.set('org1:user1', {
        id: 'm1',
        userId: 'user1',
        organizationId: 'org1',
        role: 'member',
        email: null,
        createdAt: NOW,
      });

      const result = await service.findMembers('org1');
      expect(result[0]?.email).toBe('test@example.com');
      expect(state.members.get('org1:user1')?.email).toBeNull();
    });

    it('should preserve existing member email when present', async () => {
      state.users.set('user2', {
        id: 'user2',
        email: 'test2@example.com',
        name: 'User 2',
        image: null,
        emailVerified: true,
        settings: null,
        createdAt: NOW,
        updatedAt: NOW,
      });
      state.members.set('org1:user2', {
        id: 'm2',
        userId: 'user2',
        organizationId: 'org1',
        role: 'member',
        email: 'existing@example.com',
        createdAt: NOW,
      });

      const result = await service.findMembers('org1');
      expect(result[0]?.email).toBe('existing@example.com');
    });
  });

  describe('workspacePlanStatus caching', () => {
    it('should cache workspace plan status in core.organizations and clear on demand', async () => {
      state.organizations.set('org1', {
        id: 'org1',
        name: 'Org 1',
        slug: 'org-1',
        logo: null,
        createdAt: NOW,
        metadata: JSON.stringify({}),
      });
      const findByIdSpy = jest.spyOn(repos.organizations, 'findById');

      await service.clearPlanStatusCache();
      const status1 = await service.getWorkspacePlanStatus('org1');
      const status2 = await service.getWorkspacePlanStatus('org1');
      expect(status2).toEqual(status1);
      expect(findByIdSpy).toHaveBeenCalledTimes(1);

      await service.clearPlanStatusCache('org1');
      await service.getWorkspacePlanStatus('org1');
      expect(findByIdSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('findMembership', () => {
    it('should return a membership record', async () => {
      const member = {
        id: 'm1',
        userId: 'user1',
        organizationId: 'org1',
        role: 'member',
        email: 'user1@example.com',
        createdAt: NOW,
      };
      state.members.set('org1:user1', member);

      const result = await service.findMembership('org1', 'user1');
      expect(result).toEqual({ ...member, user: null });
    });
  });

  describe('deleteOrganization', () => {
    it('should delete an organization by id when called by owner', async () => {
      const org = {
        id: 'org1',
        name: 'Test Org',
        slug: 'test-org',
        logo: null,
        metadata: null,
        createdAt: NOW,
      };
      state.organizations.set('org1', org);
      state.members.set('org1:owner1', {
        id: 'm1',
        userId: 'owner1',
        organizationId: 'org1',
        role: 'owner',
        email: 'owner1@example.com',
        createdAt: NOW,
      });

      const result = await service.deleteOrganization(
        'org1',
        makeActor('owner1'),
      );
      expect(result).toEqual(org);
      expect(state.organizations.has('org1')).toBe(false);
    });
  });
});
