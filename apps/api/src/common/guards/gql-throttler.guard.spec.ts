import { ExecutionContext } from '@nestjs/common';
import { GqlThrottlerGuard } from './gql-throttler.guard.js';
import { GqlExecutionContext } from '@nestjs/graphql';
import { describe, expect, it, jest } from '@jest/globals';
import { Reflector } from '@nestjs/core';
import type { ThrottlerModuleOptions, ThrottlerStorage } from '@nestjs/throttler';

describe('GqlThrottlerGuard', () => {
  const mockOptions = {} as unknown as ThrottlerModuleOptions;
  const mockStorage = {} as unknown as ThrottlerStorage;
  const mockReflector = new Reflector();
  const guard = new GqlThrottlerGuard(mockOptions, mockStorage, mockReflector);

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  describe('getRequestResponse', () => {
    it('should extract request and response from GraphQL context', () => {
      const mockReq = { headers: {} };
      const mockRes = { header: jest.fn() };

      const mockExecutionContext = {
        getType: jest.fn().mockReturnValue('graphql'),
        getHandler: jest.fn(),
        getClass: jest.fn(),
        getArgs: jest
          .fn()
          .mockReturnValue([{}, {}, { req: mockReq, res: mockRes }, {}]),
      } as unknown as ExecutionContext;

      const spyCreate = jest.spyOn(GqlExecutionContext, 'create');

      const result = guard.getRequestResponse(mockExecutionContext);

      expect(spyCreate).toHaveBeenCalledWith(mockExecutionContext);
      expect(result.req).toBe(mockReq);
      expect(result.res).toBe(mockRes);

      spyCreate.mockRestore();
    });

    it('should extract request and response from HTTP context', () => {
      const mockReq = { headers: {} };
      const mockRes = { header: jest.fn() };

      const mockHttpArgumentsHost = {
        getRequest: jest.fn().mockReturnValue(mockReq),
        getResponse: jest.fn().mockReturnValue(mockRes),
      };

      const mockExecutionContext = {
        getType: jest.fn().mockReturnValue('http'),
        switchToHttp: jest.fn().mockReturnValue(mockHttpArgumentsHost),
      } as unknown as ExecutionContext;

      const result = guard.getRequestResponse(mockExecutionContext);

      expect(mockExecutionContext.switchToHttp).toHaveBeenCalled();
      expect(result.req).toBe(mockReq);
      expect(result.res).toBe(mockRes);
    });

    it('should fallback to mock req and res if not defined in GraphQL context', () => {
      const mockExecutionContext = {
        getType: jest.fn().mockReturnValue('graphql'),
        getHandler: jest.fn(),
        getClass: jest.fn(),
        getArgs: jest.fn().mockReturnValue([{}, {}, {}, {}]),
      } as unknown as ExecutionContext;

      const spyCreate = jest.spyOn(GqlExecutionContext, 'create');

      const result = guard.getRequestResponse(mockExecutionContext);

      expect(spyCreate).toHaveBeenCalledWith(mockExecutionContext);
      expect(result.req).toBeDefined();
      expect(result.req.headers).toEqual({});
      expect(result.res).toBeDefined();
      expect(typeof result.res.header).toBe('function');

      // Verify no-op works without throwing
      expect(() => result.res.header('key', 'value')).not.toThrow();

      spyCreate.mockRestore();
    });
  });

  describe('getTracker', () => {
    const callGetTracker = (req: Record<string, unknown>): Promise<string> =>
      (
        guard as unknown as {
          getTracker(r: Record<string, unknown>): Promise<string>;
        }
      ).getTracker(req);

    it('should track authenticated requests by user id instead of shared IP', async () => {
      await expect(
        callGetTracker({ user: { id: 'user-a' }, ip: '127.0.0.1' }),
      ).resolves.toBe('user:user-a');
      await expect(
        callGetTracker({ user: { id: 'user-b' }, ip: '127.0.0.1' }),
      ).resolves.toBe('user:user-b');
    });

    it('should fall back to ip, socket.remoteAddress, or anonymous when unauthenticated', async () => {
      await expect(
        callGetTracker({ user: { id: '' }, ip: '10.0.0.5' }),
      ).resolves.toBe('10.0.0.5');
      await expect(
        callGetTracker({ socket: { remoteAddress: '::1' } }),
      ).resolves.toBe('::1');
      await expect(callGetTracker({})).resolves.toBe('anonymous');
    });
  });
});
