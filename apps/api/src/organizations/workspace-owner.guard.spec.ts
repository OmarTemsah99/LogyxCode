import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { CoreRepositories, MemberWithUser } from '@logyx/core';
import { WorkspaceOwnerGuard } from './workspace-owner.guard.js';

jest.unstable_mockModule('@nestjs/graphql', () => ({
  GqlExecutionContext: {
    create: jest.fn(),
  },
}));

const NOW = new Date('2026-06-01T00:00:00.000Z');

describe('WorkspaceOwnerGuard', () => {
  let guard: WorkspaceOwnerGuard;
  let mockFindMember: jest.Mock<
    (organizationId: string, userId: string) => Promise<MemberWithUser | null>
  >;

  beforeEach(() => {
    mockFindMember = jest.fn();
    const mockRepos = {
      memberships: { findMember: mockFindMember },
    } as unknown as CoreRepositories;
    guard = new WorkspaceOwnerGuard(mockRepos);
  });

  const createMockContext = (
    args: Record<string, unknown>,
    req: Record<string, unknown>,
  ): ExecutionContext => {
    const ctx = {
      getArgs: () => args,
      getContext: () => ({ req }),
    };

    jest
      .spyOn(GqlExecutionContext, 'create')
      .mockReturnValue(ctx as unknown as GqlExecutionContext);
    return {} as ExecutionContext;
  };

  it('should throw ForbiddenException if user is not authenticated', async () => {
    const ctx = createMockContext({ workspaceId: 'w1' }, { session: {} });
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx)).rejects.toThrow('Unauthenticated');
  });

  it('should throw ForbiddenException if workspaceId is not provided', async () => {
    const ctx = createMockContext({}, { session: { user: { id: 'u1' } } });
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      'workspaceId is required for owner-authorized operations',
    );
  });

  it('should extract workspaceId from nested input object', async () => {
    const req: Record<string, unknown> = { session: { user: { id: 'u1' } } };
    const ctx = createMockContext({ input: { workspaceId: 'w1' } }, req);
    const member: MemberWithUser = {
      id: 'm1',
      organizationId: 'w1',
      userId: 'u1',
      role: 'owner',
      email: null,
      createdAt: NOW,
    };
    mockFindMember.mockResolvedValue(member);

    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
    expect(mockFindMember).toHaveBeenCalledWith('w1', 'u1');
    expect(req.workspaceMember).toEqual(member);
  });

  it('should throw ForbiddenException if user is not a member of the workspace', async () => {
    const ctx = createMockContext(
      { workspaceId: 'w1' },
      { session: { user: { id: 'u1' } } },
    );
    mockFindMember.mockResolvedValue(null);

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      'Only workspace owners are authorized for this action',
    );
  });

  it('should throw ForbiddenException if member is not an owner', async () => {
    const ctx = createMockContext(
      { workspaceId: 'w1' },
      { session: { user: { id: 'u1' } } },
    );
    mockFindMember.mockResolvedValue({
      id: 'm1',
      organizationId: 'w1',
      userId: 'u1',
      role: 'member',
      email: null,
      createdAt: NOW,
    });

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      'Only workspace owners are authorized for this action',
    );
  });

  it('should return true and attach workspaceMember if user is owner', async () => {
    const req: Record<string, unknown> = { session: { user: { id: 'u1' } } };
    const ctx = createMockContext({ workspaceId: 'w1' }, req);
    const member: MemberWithUser = {
      id: 'm1',
      organizationId: 'w1',
      userId: 'u1',
      role: 'owner',
      email: null,
      createdAt: NOW,
    };
    mockFindMember.mockResolvedValue(member);

    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
    expect(req.workspaceMember).toEqual(member);
  });
});
