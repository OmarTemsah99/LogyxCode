import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { UserSession } from '@thallesp/nestjs-better-auth';

/**
 * WsAuthService provides a secure, one-time-use token mechanism for WebSocket authentication.
 *
 * Since WebSockets often cannot send custom headers (like Authorization) during the initial
 * handshake in all environments, this service allows swapping a standard session for a
 * short-lived token that can be passed as a query parameter or sub-protocol.
 */
@Injectable()
export class WsAuthService {
  /**
   * Temporary store for generated tokens and their associated sessions.
   * Tokens are purged after use or expiration.
   */
  private tokens = new Map<
    string,
    { session: UserSession; expiresAt: number }
  >();

  generateToken(session: UserSession): string {
    const token = randomUUID();
    // Token is only valid for 60 seconds to initiate a connection
    this.tokens.set(token, { session, expiresAt: Date.now() + 60000 });

    // SECURITY: Automatically remove the token after 60 seconds to prevent memory leaks/OOM
    setTimeout(() => {
      this.tokens.delete(token);
    }, 60000);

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
