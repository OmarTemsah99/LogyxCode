import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import type { CoreRepositories, MemberWithUser } from '@logyx/core';
import { WorkspacePermissionsService } from './workspace-permissions.service.js';
import {
  canAuthorOrAdminAct,
  hasMinimumRole,
  isWorkspaceRole,
  normalizeWorkspaceRole,
} from './workspace-roles.js';

const NOW = new Date('2026-06-01T00:00:00.000Z');

describe('workspace-roles & WorkspacePermissionsService', () => {
  describe('role hierarchy helpers', () => {
    it('validates and normalizes roles', () => {
      expect(isWorkspaceRole('owner')).toBe(true);
      expect(isWorkspaceRole('admin')).toBe(true);
      expect(isWorkspaceRole('member')).toBe(true);
      expect(isWorkspaceRole('viewer')).toBe(true);
      expect(isWorkspaceRole('guest')).toBe(false);
      expect(normalizeWorkspaceRole('unknown')).toBe('viewer');
    });

    it('enforces owner > admin > member > viewer hierarchy', () => {
      expect(hasMinimumRole('owner', 'owner')).toBe(true);
      expect(hasMinimumRole('owner', 'admin')).toBe(true);
      expect(hasMinimumRole('admin', 'owner')).toBe(false);
      expect(hasMinimumRole('admin', 'admin')).toBe(true);
      expect(hasMinimumRole('admin', 'member')).toBe(true);
      expect(hasMinimumRole('member', 'admin')).toBe(false);
      expect(hasMinimumRole('member', 'member')).toBe(true);
      expect(hasMinimumRole('member', 'viewer')).toBe(true);
      expect(hasMinimumRole('viewer', 'member')).toBe(false);
      expect(hasMinimumRole('viewer', 'viewer')).toBe(true);
    });

    it('enforces author or admin/owner check', () => {
      expect(canAuthorOrAdminAct('owner', 'u1', 'u2')).toBe(true);
      expect(canAuthorOrAdminAct('admin', 'u1', 'u2')).toBe(true);
      expect(canAuthorOrAdminAct('member', 'u1', 'u1')).toBe(true);
      expect(canAuthorOrAdminAct('member', 'u1', 'u2')).toBe(false);
      expect(canAuthorOrAdminAct('viewer', 'u1', 'u1')).toBe(false);
    });
  });

  describe('WorkspacePermissionsService', () => {
    const mockFindMember = jest.fn<() => Promise<MemberWithUser | null>>();
    const mockRepos = {
      memberships: {
        findMember: mockFindMember,
      },
    } as unknown as CoreRepositories;

    let service: WorkspacePermissionsService;

    beforeEach(() => {
      jest.clearAllMocks();
      service = new WorkspacePermissionsService(mockRepos);
    });

    it('assertMinimumRole allows member when member role is required', async () => {
      mockFindMember.mockResolvedValue({
        id: 'm1',
        organizationId: 'org1',
        userId: 'u1',
        role: 'member',
        email: null,
        createdAt: NOW,
      });

      const member = await service.assertMinimumRole('org1', 'u1', 'member');
      expect(member.role).toBe('member');
    });

    it('assertMinimumRole rejects viewer when member role is required', async () => {
      mockFindMember.mockResolvedValue({
        id: 'm1',
        organizationId: 'org1',
        userId: 'u1',
        role: 'viewer',
        email: null,
        createdAt: NOW,
      });

      await expect(
        service.assertMinimumRole('org1', 'u1', 'member'),
      ).rejects.toThrow("Requires at least 'member' role");
    });

    it('assertAuthorOrAdmin allows author with member role and rejects non-author member', async () => {
      mockFindMember.mockResolvedValue({
        id: 'm1',
        organizationId: 'org1',
        userId: 'u1',
        role: 'member',
        email: null,
        createdAt: NOW,
      });

      await expect(
        service.assertAuthorOrAdmin('org1', 'u1', 'u1'),
      ).resolves.toMatchObject({ role: 'member' });

      await expect(
        service.assertAuthorOrAdmin('org1', 'u1', 'u2'),
      ).rejects.toThrow(
        'Only the author or a workspace admin/owner can perform this action',
      );
    });

    it('assertServiceRole throws ForbiddenException for insufficient role', async () => {
      mockFindMember.mockResolvedValue({
        id: 'm1',
        organizationId: 'org1',
        userId: 'u1',
        role: 'viewer',
        email: null,
        createdAt: NOW,
      });

      await expect(
        service.assertServiceRole('org1', 'u1', 'member'),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
