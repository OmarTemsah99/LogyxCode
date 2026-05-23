import { CustomAuthGuard } from './custom-auth.guard.js';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { AuthGuard } from '@thallesp/nestjs-better-auth';
import { Reflector } from '@nestjs/core';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('CustomAuthGuard', () => {
  let guard: CustomAuthGuard;

  beforeEach(() => {
    guard = new CustomAuthGuard(new Reflector(), {
      auth: {},
    } as unknown as ConstructorParameters<typeof AuthGuard>[1]);
  });

  const mockContext = (req: any): ExecutionContext => {
    const ctxType = 'http';
    return {
      getType: () => ctxType,
      switchToHttp: () => ({
        getRequest: () => req,
      }),
    } as any as ExecutionContext;
  };

  it('should allow verified users via API key directly without calling super.canActivate', async () => {
    const req = {
      user: { id: 'u1', emailVerified: true },
      session: { id: 's1' },
    };
    const ctx = mockContext(req);

    const superSpy = jest
      .spyOn(AuthGuard.prototype, 'canActivate')
      .mockResolvedValue(true);

    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
    expect(superSpy).not.toHaveBeenCalled();
  });

  it('should throw ForbiddenException if user is unverified via API key path', async () => {
    const req = {
      user: { id: 'u1', emailVerified: false },
      session: { id: 's1' },
    };
    const ctx = mockContext(req);

    const superSpy = jest
      .spyOn(AuthGuard.prototype, 'canActivate')
      .mockResolvedValue(true);

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx)).rejects.toThrow('EMAIL_NOT_VERIFIED');
    expect(superSpy).not.toHaveBeenCalled();
  });

  it('should allow verified users via standard session path', async () => {
    const req = {
      user: { id: 'u1', emailVerified: true },
    };
    const ctx = mockContext(req);

    const superSpy = jest
      .spyOn(AuthGuard.prototype, 'canActivate')
      .mockImplementation(async function (
        this: any,
        context: ExecutionContext,
      ) {
        // Simulate super.canActivate setting req.user
        const request = context.switchToHttp().getRequest();
        request.user = { id: 'u1', emailVerified: true };
        return true;
      });

    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
    expect(superSpy).toHaveBeenCalled();
  });

  it('should throw ForbiddenException if user is unverified via standard session path', async () => {
    const req = {};
    const ctx = mockContext(req);

    const superSpy = jest
      .spyOn(AuthGuard.prototype, 'canActivate')
      .mockImplementation(async function (
        this: any,
        context: ExecutionContext,
      ) {
        // Simulate super.canActivate setting unverified user on request
        const request = context.switchToHttp().getRequest();
        request.user = { id: 'u1', emailVerified: false };
        return true;
      });

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx)).rejects.toThrow('EMAIL_NOT_VERIFIED');
    expect(superSpy).toHaveBeenCalled();
  });

  it('should return false if standard session authentication fails', async () => {
    const req = {};
    const ctx = mockContext(req);

    const superSpy = jest
      .spyOn(AuthGuard.prototype, 'canActivate')
      .mockResolvedValue(false);

    const result = await guard.canActivate(ctx);
    expect(result).toBe(false);
    expect(superSpy).toHaveBeenCalled();
  });
});
