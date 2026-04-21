import { WorkspaceGuard } from './workspace.guard.js';
import { PrismaService } from '../prisma.service.js';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.unstable_mockModule('@nestjs/graphql', () => ({
  GqlExecutionContext: {
    create: jest.fn(),
  },
}));

// Important: when using unstable_mockModule with top-level await,
// we need to dynamically import the module after mocking it.
// However, since we are directly importing GqlExecutionContext above,
// we might need to rely on the actual method mocking below instead of a full module mock,
// or we can mock the create method directly if possible. Let's fix the mock.

describe('WorkspaceGuard', () => {
  let guard: WorkspaceGuard;
  let prisma: PrismaService;

  const mockPrisma = {
    member: {
      findFirst: jest.fn(),
    },
  };

  beforeEach(() => {
    prisma = mockPrisma as any;
    guard = new WorkspaceGuard(prisma);
  });

  const createMockContext = (args: any, req: any): ExecutionContext => {
    const ctx = {
      getArgs: () => args,
      getContext: () => ({ req }),
    } as any;

    jest.spyOn(GqlExecutionContext, 'create').mockReturnValue(ctx as any);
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
      'workspaceId is required',
    );
  });

  it('should extract workspaceId from nested input object', async () => {
    const ctx = createMockContext(
      { input: { workspaceId: 'w1' } },
      { session: { user: { id: 'u1' } } },
    );
    (prisma.member.findFirst as any).mockResolvedValue({ id: 'm1' });

    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
    expect(prisma.member.findFirst).toHaveBeenCalledWith({
      where: { organizationId: 'w1', userId: 'u1' },
    });
  });

  it('should throw ForbiddenException if user is not a member of the workspace', async () => {
    const ctx = createMockContext(
      { workspaceId: 'w1' },
      { session: { user: { id: 'u1' } } },
    );
    (prisma.member.findFirst as any).mockResolvedValue(null);

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      'not a member of this workspace',
    );
  });

  it('should attach workspaceMember to request and return true if user is a member', async () => {
    const req: any = { session: { user: { id: 'u1' } } };
    const ctx = createMockContext({ workspaceId: 'w1' }, req);
    const member = { id: 'm1', organizationId: 'w1', userId: 'u1' };
    (prisma.member.findFirst as any).mockResolvedValue(member);

    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
    expect(req.workspaceMember).toEqual(member);
  });
});
