import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ApiKeysService } from './api-keys.service.js';
import { ApiKey, ApiKeyWithPlaintext } from './entities/api-key.entity.js';
import { CreateApiKeyInput } from './dto/create-api-key.input.js';

@Resolver(() => ApiKey)
export class ApiKeysResolver {
  constructor(private readonly apiKeysService: ApiKeysService) {}

  @UseGuards(AuthGuard)
  @Mutation(() => ApiKeyWithPlaintext)
  async createApiKey(
    @Args('input') input: CreateApiKeyInput,
    @Session() session: UserSession,
  ) {
    return this.apiKeysService.createApiKey(
      session.user.id,
      input.name,
      input.expiresAt,
    );
  }

  @UseGuards(AuthGuard)
  @Query(() => [ApiKey], { name: 'apiKeys' })
  async apiKeys(@Session() session: UserSession) {
    return this.apiKeysService.listApiKeys(session.user.id);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  async revokeApiKey(
    @Args('id') id: string,
    @Session() session: UserSession,
  ) {
    return this.apiKeysService.revokeApiKey(session.user.id, id);
  }
}
