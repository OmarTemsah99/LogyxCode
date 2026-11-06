import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ApiKeysService } from './api-keys.service.js';
import { ApiKey, ApiKeyWithPlaintext } from './entities/api-key.entity.js';
import { CreateApiKeyInput } from './dto/create-api-key.input.js';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';

@Resolver(() => ApiKey)
export class ApiKeysResolver {
  constructor(private readonly apiKeysService: ApiKeysService) {}

  @UseGuards(CustomAuthGuard)
  @Mutation(() => ApiKeyWithPlaintext)
  async createApiKey(
    @Args('input') input: CreateApiKeyInput,
    @Session() session: UserSession,
  ) {
    return this.apiKeysService.createApiKey(
      session.user.id,
      input.name,
      input.expiresAt,
      Boolean(input.readOnly),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => [ApiKey], { name: 'apiKeys' })
  async apiKeys(@Session() session: UserSession) {
    return this.apiKeysService.listApiKeys(session.user.id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async revokeApiKey(@Args('id') id: string, @Session() session: UserSession) {
    return this.apiKeysService.revokeApiKey(session.user.id, id);
  }
}
