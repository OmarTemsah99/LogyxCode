import { Test, TestingModule } from '@nestjs/testing';
import { WsAuthService } from './ws-auth.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { UserSession } from '@thallesp/nestjs-better-auth';

describe('WsAuthService', () => {
  let service: WsAuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [WsAuthService],
    }).compile();

    service = module.get<WsAuthService>(WsAuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should generate and acknowledge a token', () => {
    const session = { user: { id: '1' } } as unknown as UserSession;
    const token = service.generateToken(session);

    expect(token).toBeDefined();

    const retrievedSession = service.acknowledgeToken(token);
    expect(retrievedSession).toBe(session);

    // Should be one-time use
    const retry = service.acknowledgeToken(token);
    expect(retry).toBeNull();
  });

  it('should reject invalid tokens', () => {
    const result = service.acknowledgeToken('invalid-token');
    expect(result).toBeNull();
  });

  it('should expire tokens after 60 seconds', () => {
    jest.useFakeTimers();
    const session = { user: { id: '1' } } as unknown as UserSession;
    const token = service.generateToken(session);

    jest.advanceTimersByTime(60001);

    const result = service.acknowledgeToken(token);
    expect(result).toBeNull();
    jest.useRealTimers();
  });

  it('should remove expired tokens from the store automatically', () => {
    jest.useFakeTimers();
    const session = { user: { id: '1' } } as unknown as UserSession;
    service.generateToken(session);

    expect((service as any).tokens.size).toBe(1);

    jest.advanceTimersByTime(60001);

    // This is where it currently fails (it stays at 1)
    expect((service as any).tokens.size).toBe(0);
    jest.useRealTimers();
  });
});
