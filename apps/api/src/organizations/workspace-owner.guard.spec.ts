import { WorkspaceOwnerGuard } from './workspace-owner.guard.js';
import { Prisma8Service } from '../prisma8.service.js';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createPrisma8Mock } from '../test-utils/prisma.mock.js';

jest.unstable_mockModule('@nestjs/graphql', () => ({
  GqlExecutionContext: {
    create: jest.fn(),
  },
}));

describe('WorkspaceOwnerGuard', () => {
  let guard: WorkspaceOwnerGuard;
  let mockPrisma8: any;

  beforeEach(() => {
    mockPrisma8 = createPrisma8Mock();
    guard = new WorkspaceOwnerGuard(mockPrisma8 as unknown as Prisma8Service);
  });

  const createMockContext = (args: any, req: any): ExecutionContext => {
    const ctx = {
      getArgs: () => args,
      getContext: () => ({ req }),
    } as any;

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
    const req: any = { session: { user: { id: 'u1' } } };
    const ctx = createMockContext({ input: { workspaceId: 'w1' } }, req);
    const member = { id: 'm1', organizationId: 'w1', userId: 'u1', role: 'owner' };
    mockPrisma8.orm.public.Member.first.mockResolvedValue(member);

    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
    expect(mockPrisma8.orm.public.Member.where).toHaveBeenCalledWith({
      organizationId: 'w1',
      userId: 'u1',
    });
    expect(req.workspaceMember).toEqual(member);
  });

  it('should throw ForbiddenException if user is not a member of the workspace', async () => {
    const ctx = createMockContext(
      { workspaceId: 'w1' },
      { session: { user: { id: 'u1' } } },
    );
    mockPrisma8.orm.public.Member.first.mockResolvedValue(null);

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
    mockPrisma8.orm.public.Member.first.mockResolvedValue({
      id: 'm1',
      role: 'member',
    });

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      'Only workspace owners are authorized for this action',
    );
  });

  it('should return true and attach workspaceMember if user is owner', async () => {
    const req: any = { session: { user: { id: 'u1' } } };
    const ctx = createMockContext({ workspaceId: 'w1' }, req);
    const member = { id: 'm1', organizationId: 'w1', userId: 'u1', role: 'owner' };
    mockPrisma8.orm.public.Member.first.mockResolvedValue(member);

    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
    expect(req.workspaceMember).toEqual(member);
  });
});
