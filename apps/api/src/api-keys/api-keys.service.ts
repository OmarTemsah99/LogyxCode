import { Inject, Injectable } from '@nestjs/common';
import type {
  ActorContext,
  ApiKeyEntity,
  ApiKeyWithUser,
  CreatedApiKeyResult,
  LogyxKernel,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';

export type ApiKeyRecord = ApiKeyEntity;

function createUserActor(userId: string): ActorContext {
  return {
    userId,
    name: null,
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

@Injectable()
export class ApiKeysService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  public async createApiKey(
    userId: string,
    name: string,
    expiresAt?: Date,
    readOnly: boolean = false,
  ): Promise<CreatedApiKeyResult> {
    try {
      return await this.kernel.executeCommand<CreatedApiKeyResult>(
        'apiKeys.create',
        {
          name,
          expiresAt: expiresAt ?? null,
          readOnly,
        },
        createUserActor(userId),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async listApiKeys(userId: string): Promise<ApiKeyRecord[]> {
    try {
      return await this.kernel.executeQuery<ApiKeyRecord[]>(
        'apiKeys.listMine',
        {},
        createUserActor(userId),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async revokeApiKey(userId: string, id: string): Promise<boolean> {
    try {
      return await this.kernel.executeCommand<boolean>(
        'apiKeys.revoke',
        { id },
        createUserActor(userId),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async verifyApiKey(rawKey: string): Promise<ApiKeyWithUser | null> {
    try {
      return await this.kernel.executeQuery<ApiKeyWithUser | null>(
        'apiKeys.verify',
        { rawKey },
        null,
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }
}
