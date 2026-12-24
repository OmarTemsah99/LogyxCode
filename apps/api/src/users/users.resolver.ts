import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { Resolver, Query, Mutation, Args, ID } from '@nestjs/graphql';
import { GraphQLError } from 'graphql';
import { UseGuards } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { toActorContext } from '../core/actor-context.helper.js';
import { UsersService, type UserRecord } from './users.service.js';
import { User } from './entities/user.entity.js';
import { UpdateUserInput } from './dto/update-user.input.js';

/**
 * UsersResolver exposes user management operations via GraphQL.
 * Directory and direct lookup remain restricted.
 */
@Resolver(() => User)
export class UsersResolver {
  constructor(private readonly usersService: UsersService) {}

  @UseGuards(CustomAuthGuard)
  @Query(() => [User], { name: 'users' })
  public findAll(): never {
    throw new GraphQLError('Access to user directory is restricted.', {
      extensions: { code: 'FORBIDDEN' },
    });
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => User, { name: 'user' })
  public findOne(@Args('id', { type: () => ID }) id: string): never {
    void id;
    throw new GraphQLError('Direct user lookup is restricted.', {
      extensions: { code: 'FORBIDDEN' },
    });
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => User)
  public updateUser(
    @Args('updateUserInput') updateUserInput: UpdateUserInput,
    @Session() session: UserSession,
  ): Promise<UserRecord> {
    if (updateUserInput.id !== session.user.id) {
      throw new GraphQLError(
        'Unauthorized: You can only update your own user profile',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }
    return this.usersService.updateUser(
      {
        where: { id: updateUserInput.id },
        data: updateUserInput,
      },
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => User)
  public removeUser(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
  ): Promise<UserRecord> {
    if (id !== session.user.id) {
      throw new GraphQLError(
        'Unauthorized: You can only delete your own user profile',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }
    return this.usersService.deleteUser({ id }, toActorContext(session));
  }
}
