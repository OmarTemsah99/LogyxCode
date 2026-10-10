import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { Resolver, Query, Mutation, Args, ID } from '@nestjs/graphql';
import { GraphQLError } from 'graphql';
import { UseGuards } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { User } from './entities/user.entity.js';
import { UpdateUserInput } from './dto/update-user.input.js';

import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';

/**
 * UsersResolver exposes user management operations via GraphQL.
 * Access is mostly public for onboarding/profile lookup.
 */
@Resolver(() => User)
export class UsersResolver {
  constructor(private readonly usersService: UsersService) {}

  @UseGuards(CustomAuthGuard)
  @Query(() => [User], { name: 'users' })
  findAll() {
    throw new GraphQLError('Access to user directory is restricted.', {
      extensions: { code: 'FORBIDDEN' },
    });
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => User, { name: 'user' })
  findOne(@Args('id', { type: () => ID }) id: string) {
    void id;
    throw new GraphQLError('Direct user lookup is restricted.', {
      extensions: { code: 'FORBIDDEN' },
    });
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => User)
  updateUser(
    @Args('updateUserInput') updateUserInput: UpdateUserInput,
    @Session() session: UserSession,
  ) {
    if (updateUserInput.id !== session.user.id) {
      throw new GraphQLError(
        'Unauthorized: You can only update your own user profile',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }
    return this.usersService.updateUser({
      where: { id: updateUserInput.id },
      data: updateUserInput,
    });
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => User)
  removeUser(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
  ) {
    if (id !== session.user.id) {
      throw new GraphQLError(
        'Unauthorized: You can only delete your own user profile',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }
    return this.usersService.deleteUser({ id });
  }
}
