import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { CoreRepositories, MemberWithUser } from '@logyx/core';
import { WorkspaceAdminGuard } from './workspace-admin.guard.js';

const NOW = new Date('2026-06-01T00:00:00.000Z');

describe('WorkspaceAdminGuard', () => {
  const mockFindMember = jest.fn<() => Promise<MemberWithUser | null>>();
  const mockRepos = {
    memberships: {
      findMember: mockFindMember,
    },
  } as unknown as CoreRepositories;

  let guard: WorkspaceAdminGuard;

  beforeEach(() => {
    jest.clearAllMocks();
    guard = new WorkspaceAdminGuard(mockRepos);
  });

  function mockGqlContext(
    args: Record<string, unknown>,
    userId?: string,
  ): ExecutionContext {
    const req: Record<string, unknown> = userId
      ? { session: { user: { id: userId } } }
      : {};
    jest.spyOn(GqlExecutionContext, 'create').mockReturnValue({
      getArgs: () => args,
      getContext: () => ({ req }),
    } as unknown as GqlExecutionContext);
    return {} as ExecutionContext;
  }

  it('allows workspace owners and admins', async () => {
    mockFindMember.mockResolvedValueOnce({
      id: 'm1',
      organizationId: 'org1',
      userId: 'u1',
      role: 'admin',
      email: null,
      createdAt: NOW,
    });
    const ctx = mockGqlContext({ workspaceId: 'org1' }, 'u1');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);

    mockFindMember.mockResolvedValueOnce({
      id: 'm2',
      organizationId: 'org1',
      userId: 'u1',
      role: 'owner',
      email: null,
      createdAt: NOW,
    });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('rejects members and viewers', async () => {
    mockFindMember.mockResolvedValueOnce({
      id: 'm1',
      organizationId: 'org1',
      userId: 'u1',
      role: 'member',
      email: null,
      createdAt: NOW,
    });
    const ctx = mockGqlContext({ workspaceId: 'org1' }, 'u1');
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);

    mockFindMember.mockResolvedValueOnce({
      id: 'm2',
      organizationId: 'org1',
      userId: 'u1',
      role: 'viewer',
      email: null,
      createdAt: NOW,
    });
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });
});
