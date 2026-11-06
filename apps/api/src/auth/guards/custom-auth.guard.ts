import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '@thallesp/nestjs-better-auth';

/**
 * CustomAuthGuard wraps the library's AuthGuard to support API key authentication.
 *
 * If ApiKeyMiddleware has already verified an API key and populated `request.user`
 * and `request.session`, this guard short-circuits and returns true — skipping the
 * Better Auth session lookup that would otherwise overwrite the injected data with null.
 *
 * For all other requests (cookie-based sessions, unauthenticated), it delegates to
 * the library's standard AuthGuard logic.
 */
@Injectable()
export class CustomAuthGuard extends AuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = await this.getRequest(context);

    // If middleware already authenticated via API key, allow immediately.
    // The session and user are already attached to the request — no need to
    // call Better Auth's getSession() which would overwrite them with null.
    if (request.user && request.session) {
      if (!request.user.emailVerified) {
        throw new ForbiddenException('EMAIL_NOT_VERIFIED');
      }
      if (request.apiKeyReadOnly && (await this.isGraphQLMutation(context))) {
        throw new ForbiddenException(
          'Read-only API keys (lyx_live_ro_) cannot execute write mutations',
        );
      }
      return true;
    }

    // No API key session — delegate to the standard Better Auth guard
    const authenticated = await super.canActivate(context);
    if (!authenticated) {
      return false;
    }

    // Check email verification status
    if (request.user && !request.user.emailVerified) {
      throw new ForbiddenException('EMAIL_NOT_VERIFIED');
    }

    return true;
  }

  /**
   * Extracts the request object from any execution context type (HTTP, GraphQL, WS).
   * Mirrors the library's internal `getRequestFromContext` helper.
   */
  private async getRequest(context: ExecutionContext): Promise<any> {
    const contextType = context.getType() as string;
    if (contextType === 'graphql') {
      const { GqlExecutionContext } = await import('@nestjs/graphql');
      return GqlExecutionContext.create(context).getContext().req;
    }
    if (contextType === 'ws') {
      return context.switchToWs().getClient();
    }
    return context.switchToHttp().getRequest();
  }

  private async isGraphQLMutation(
    context: ExecutionContext,
  ): Promise<boolean> {
    if ((context.getType() as string) !== 'graphql') {
      return false;
    }
    const { GqlExecutionContext } = await import('@nestjs/graphql');
    const gqlCtx = GqlExecutionContext.create(context);
    const info = gqlCtx.getInfo<{ operation?: { operation?: string } }>();
    return info?.operation?.operation === 'mutation';
  }
}
