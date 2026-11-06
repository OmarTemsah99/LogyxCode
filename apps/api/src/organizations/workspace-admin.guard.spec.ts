import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { WorkspaceAdminGuard } from './workspace-admin.guard.js';
import type { Prisma8Service } from '../prisma8.service.js';

describe('WorkspaceAdminGuard', () => {
  const mockFirst =
    jest.fn<() => Promise<Record<string, unknown> | null>>();
  const mockWhere = jest.fn(() => ({ first: mockFirst }));
  const mockPrisma = {
    orm: {
      public: {
        Member: {
          where: mockWhere,
        },
      },
    },
  } as unknown as Prisma8Service;

  let guard: WorkspaceAdminGuard;

  beforeEach(() => {
    jest.clearAllMocks();
    guard = new WorkspaceAdminGuard(mockPrisma);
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
    mockFirst.mockResolvedValueOnce({ id: 'm1', role: 'admin' });
    const ctx = mockGqlContext({ workspaceId: 'org1' }, 'u1');
    await expect(guard.canActivate(ctx)).resolves.toBe(true);

    mockFirst.mockResolvedValueOnce({ id: 'm2', role: 'owner' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('rejects members and viewers', async () => {
    mockFirst.mockResolvedValueOnce({ id: 'm1', role: 'member' });
    const ctx = mockGqlContext({ workspaceId: 'org1' }, 'u1');
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);

    mockFirst.mockResolvedValueOnce({ id: 'm2', role: 'viewer' });
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });
});
