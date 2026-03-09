import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { UserSession } from '@thallesp/nestjs-better-auth';

@Injectable()
export class WsAuthService {
  private tokens = new Map<
    string,
    { session: UserSession; expiresAt: number }
  >();

  generateToken(session: UserSession): string {
    const token = randomUUID();
    // Token is only valid for 60 seconds to initiate a connection
    this.tokens.set(token, { session, expiresAt: Date.now() + 60000 });
    return token;
  }

  acknowledgeToken(token: string): UserSession | null {
    const data = this.tokens.get(token);
    if (!data) return null;
    this.tokens.delete(token); // one-time use
    if (data.expiresAt < Date.now()) return null;
    return data.session;
  }
}
