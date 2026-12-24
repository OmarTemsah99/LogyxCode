import type { ApiKeyEntity, ApiKeyWithUser } from '@logyx/core/domain';
import type {
  ApiKeyRepository,
  CreateApiKeyRecordInput,
} from '@logyx/core/ports';
import { mapApiKeyEntity, mapApiKeyWithUser } from '../types/mappers.js';
import { deleteOne, type Prisma8ClientLike } from '../types/prisma8-client.js';

const API_KEY_USER_FIELDS = [
  'id',
  'email',
  'name',
  'image',
  'emailVerified',
] as const;

export function createPrismaApiKeyRepository(
  client: Prisma8ClientLike,
): ApiKeyRepository {
  const apiKeys = (): Prisma8ClientLike['orm']['public']['ApiKey'] =>
    client.orm.public.ApiKey;

  return {
    async create(input: CreateApiKeyRecordInput): Promise<ApiKeyEntity> {
      const row = await apiKeys().create({
        name: input.name,
        keyHash: input.keyHash,
        prefix: input.prefix,
        userId: input.userId,
        lastUsedAt: null,
        createdAt: new Date().toISOString(),
        expiresAt: input.expiresAt ? input.expiresAt.toISOString() : null,
      });
      return mapApiKeyEntity(row);
    },

    async listByUser(userId: string): Promise<ApiKeyEntity[]> {
      const rows =
        (await apiKeys()
          .where((k) => k.userId.eq(userId))
          .orderBy((k) => k.createdAt.desc())
          .all()) ?? [];
      return rows.map(mapApiKeyEntity);
    },

    async findByIdAndUser(
      id: string,
      userId: string,
    ): Promise<ApiKeyEntity | null> {
      const row = await apiKeys()
        .where((k) => k.id.eq(id))
        .where((k) => k.userId.eq(userId))
        .first();
      return row ? mapApiKeyEntity(row) : null;
    },

    async findByKeyHashWithUser(keyHash: string): Promise<ApiKeyWithUser | null> {
      const row = await apiKeys()
        .where((k) => k.keyHash.eq(keyHash))
        .include('user', (u) => u.select(...API_KEY_USER_FIELDS))
        .first();
      return row ? mapApiKeyWithUser(row) : null;
    },

    async deleteById(id: string): Promise<void> {
      await deleteOne(apiKeys().where((k) => k.id.eq(id)));
    },
  };
}
