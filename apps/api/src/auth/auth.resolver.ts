import { Query, Resolver, ObjectType, Field } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';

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
  /**
   * Query to get the current authenticated user.
   * Authentication is handled via Better Auth REST endpoints (/api/auth/*).
   * This resolver provides a way to query user info via GraphQL.
   */
  @UseGuards(AuthGuard)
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
}
