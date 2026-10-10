import { Test, TestingModule } from '@nestjs/testing';
import { AuthResolver } from './auth.resolver.js';
import { WsAuthService } from './ws-auth.service.js';
import {
  AuthGuard,
  AUTH_MODULE_OPTIONS_KEY,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { GqlThrottlerGuard } from '../common/guards/gql-throttler.guard.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('AuthResolver', () => {
  let resolver: AuthResolver;
  let service: WsAuthService;

  const mockWsAuthService = {
    generateToken: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthResolver,
        { provide: WsAuthService, useValue: mockWsAuthService },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(GqlThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<AuthResolver>(AuthResolver);
    service = module.get<WsAuthService>(WsAuthService);
  });

  it('should return current user for me query', async () => {
    const session = {
      user: { id: 'u1', email: 'test@test.com', name: 'Test', image: 'url' },
    };
    const result = await resolver.me(session as unknown as UserSession);
    expect(result).toEqual({
      id: 'u1',
      email: 'test@test.com',
      name: 'Test',
      image: 'url',
    });
  });

  it('should return token for generateWsToken', async () => {
    const session = { user: { id: 'u1' } };
    (service.generateToken as any).mockReturnValue('token123');

    const result = await resolver.generateWsToken(session as unknown as UserSession);
    expect(result).toBe('token123');
    expect(service.generateToken).toHaveBeenCalledWith(session);
  });
});
