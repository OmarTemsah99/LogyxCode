import { Injectable } from '@nestjs/common';
import { Prisma8Service } from '../prisma8.service.js';
import { randomBytes, createHash } from 'crypto';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/components/runtime';

export type ApiKeyRecord = Scalars<Models.public_ApiKey>;

@Injectable()
export class ApiKeysService {
  constructor(private readonly prisma8: Prisma8Service) {}

  async createApiKey(
    userId: string,
    name: string,
    expiresAt?: Date,
    readOnly: boolean = false,
  ) {
    const keyPrefix = readOnly ? 'lyx_live_ro_' : 'lyx_live_';
    const rawKey = keyPrefix + randomBytes(32).toString('base64url');
    const keyHash = createHash('sha256').update(rawKey).digest('hex');
    const prefix = rawKey.slice(0, 16); // e.g. "lyx_live_ro_XXXX" or "lyx_live_XXXXXXX"

    const apiKey = await (this.prisma8.orm.public.ApiKey as any).create({
      name,
      keyHash,
      prefix,
      userId,
      expiresAt: expiresAt ?? null,
    });

    return {
      ...apiKey,
      key: rawKey,
    };
  }

  async listApiKeys(userId: string) {
    return this.prisma8.orm.public.ApiKey.where({ userId })
      .orderBy((k: any) => k.createdAt.desc())
      .all();
  }

  async revokeApiKey(userId: string, id: string): Promise<boolean> {
    const apiKey = await this.prisma8.orm.public.ApiKey.where({
      id,
      userId,
    }).first();

    if (!apiKey) {
      throw new Error('API Key not found');
    }

    await this.prisma8.orm.public.ApiKey.where({ id }).deleteFirst();

    return true;
  }

  async verifyApiKey(rawKey: string) {
    const keyHash = createHash('sha256').update(rawKey).digest('hex');

    const apiKey = await (this.prisma8.orm.public.ApiKey as any)
      .where({ keyHash })
      .include('user', (u: any) =>
        u.select('id', 'email', 'name', 'image', 'emailVerified'),
      )
      .first();

    if (!apiKey) {
      return null;
    }

    if (
      apiKey.expiresAt &&
      new Date(apiKey.expiresAt as string | Date) < new Date()
    ) {
      return null;
    }

    return apiKey;
  }
}
