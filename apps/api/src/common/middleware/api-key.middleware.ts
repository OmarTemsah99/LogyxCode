import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { ApiKeysService } from '../../api-keys/api-keys.service.js';

/**
 * ApiKeyMiddleware intercepts requests with an 'Authorization: Bearer lyx_live_...' header.
 * It verifies the API key and populates the request object with a mock session
 * to allow standard NestJS AuthGuards to function correctly.
 */
@Injectable()
export class ApiKeyMiddleware implements NestMiddleware {
  private readonly logger = new Logger(ApiKeyMiddleware.name);

  constructor(private apiKeysService: ApiKeysService) {}

  async use(req: Request, res: Response, next: NextFunction) {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer lyx_live_')) {
      this.logger.log(
        `Incoming Auth Header: ${authHeader.slice(0, 20)}...`,
      );
      const rawKey = authHeader.slice(7);

      try {
        const apiKey = await this.apiKeysService.verifyApiKey(rawKey);

        if (apiKey && apiKey.user) {
          this.logger.log(`Verified user: ${apiKey.user.email}`);
          // Check if key is expired
          if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
            return next(); // Key expired, let standard auth handle it (likely fail)
          }

          // Populate req.session and req.user for compatibility with @thallesp/nestjs-better-auth
          // and other guards that expect a user session.
          const session = {
            user: apiKey.user,
            session: {
              id: `api_key_${apiKey.id}`,
              userId: apiKey.user.id,
              expiresAt: new Date(Date.now() + 3600000), // Mock 1 hour expiry
              token: rawKey,
              createdAt: apiKey.createdAt,
              userAgent: req.headers['user-agent'] || 'MCP-Server',
              ipAddress: req.ip || '127.0.0.1',
            },
          };

          // Attach to request
          (req as any).session = session;
          (req as any).user = apiKey.user;

          // Clear Authorization header so standard AuthGuard doesn't try to validate it
          // as a Better Auth session token and fail.
          delete req.headers.authorization;
        }
      } catch (error) {
        this.logger.error('API Key verification failed:', error);
      }
    }

    next();
  }
}
