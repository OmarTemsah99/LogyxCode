import {
  Query,
  Resolver,
  ObjectType,
  Field,
  Mutation,
  Args,
} from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { auth } from '../lib/auth.js';
import {
  Session,
  AllowAnonymous,
} from '@thallesp/nestjs-better-auth';
import { CustomAuthGuard } from './guards/custom-auth.guard.js';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { WsAuthService } from './ws-auth.service.js';
import { GqlThrottlerGuard } from '../common/guards/gql-throttler.guard.js';

@ObjectType()
class CurrentUser {
  @Field()
  id: string;

  @Field()
  email: string;

  @Field({ nullable: true })
  name?: string;

  @Field({ nullable: true })
  image?: string;
}

@Resolver()
export class AuthResolver {
  constructor(private wsAuthService: WsAuthService) {}

  /**
   * Query to get the current authenticated user.
   * Authentication is handled via Better Auth REST endpoints (/api/auth/*).
   * This resolver provides a way to query user info via GraphQL.
   */
  @UseGuards(CustomAuthGuard, GqlThrottlerGuard)
  @Query(() => CurrentUser, {
    description: 'Get the current authenticated user',
  })
  async me(@Session() session: UserSession): Promise<CurrentUser> {
    const user = session.user;
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.image,
    };
  }

  @UseGuards(CustomAuthGuard, GqlThrottlerGuard)
  @Mutation(() => String, {
    description:
      'Generate a short-lived one-time token for WebSocket authentication',
  })
  async generateWsToken(@Session() session: UserSession): Promise<string> {
    return this.wsAuthService.generateToken(session);
  }

  @Mutation(() => Boolean)
  @UseGuards(CustomAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  async resendVerificationEmail(
    @Session() session: UserSession,
  ): Promise<boolean> {
    await auth.api.sendVerificationEmail({
      body: { email: session.user.email },
    });
    return true;
  }

  @AllowAnonymous()
  @UseGuards(GqlThrottlerGuard)
  @Mutation(() => Boolean)
  @Throttle({ default: { limit: 5, ttl: 3600000 } })
  async forgotPassword(@Args('email') email: string): Promise<boolean> {
    await auth.api.requestPasswordReset({
      body: {
        email,
        redirectTo: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password`,
      },
    });
    return true; // always return true to avoid email enumeration
  }

  @AllowAnonymous()
  @UseGuards(GqlThrottlerGuard)
  @Mutation(() => Boolean)
  // SECURITY: Add rate limiting to resetPassword to prevent brute-forcing reset tokens
  @Throttle({ default: { limit: 5, ttl: 3600000 } })
  async resetPassword(
    @Args('token') token: string,
    @Args('newPassword') newPassword: string,
  ): Promise<boolean> {
    await auth.api.resetPassword({
      body: { token, newPassword },
    });
    return true;
  }
}
