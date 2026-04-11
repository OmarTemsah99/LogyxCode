import { Resolver, Query, Mutation, Args, ID } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { User } from './entities/user.entity.js';
import { CreateUserInput } from './dto/create-user.input.js';
import { UpdateUserInput } from './dto/update-user.input.js';

import { AllowAnonymous, AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';

/**
 * UsersResolver exposes user management operations via GraphQL.
 * Access is mostly public for onboarding/profile lookup.
 */
@AllowAnonymous()
@Resolver(() => User)
export class UsersResolver {
  constructor(private readonly usersService: UsersService) {}

  @UseGuards(AuthGuard)
  @Mutation(() => User)
  createUser(@Args('createUserInput') createUserInput: CreateUserInput) {
    return this.usersService.createUser(createUserInput);
  }

  @UseGuards(AuthGuard)
  @Query(() => [User], { name: 'users' })
  findAll() {
    return this.usersService.users({});
  }

  @UseGuards(AuthGuard)
  @Query(() => User, { name: 'user' })
  findOne(@Args('id', { type: () => ID }) id: string) {
    return this.usersService.user({ id });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => User)
  updateUser(
    @Args('updateUserInput') updateUserInput: UpdateUserInput,
    @Session() session: UserSession,
  ) {
    if (updateUserInput.id !== session.user.id) {
      throw new Error('Unauthorized: You can only update your own user profile');
    }
    return this.usersService.updateUser({
      where: { id: updateUserInput.id },
      data: updateUserInput,
    });
  }

  @UseGuards(AuthGuard)
  @Mutation(() => User)
  removeUser(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
  ) {
    if (id !== session.user.id) {
      throw new Error('Unauthorized: You can only delete your own user profile');
    }
    return this.usersService.deleteUser({ id });
  }
}
