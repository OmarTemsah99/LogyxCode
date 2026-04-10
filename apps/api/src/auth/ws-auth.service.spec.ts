import { Test, TestingModule } from '@nestjs/testing';
import { WsAuthService } from './ws-auth.service.js';
import { beforeEach, describe, expect, it } from '@jest/globals';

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
    const session = { user: { id: '1' } } as any;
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
});
