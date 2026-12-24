import type {
  ApiKeyEntity,
  ApiKeyUserSummary,
  ApiKeyWithUser,
} from '@logyx/core/domain';
import type {
  ApiKeyRepository,
  ClockPort,
  CreateApiKeyRecordInput,
  IdGeneratorPort,
} from '@logyx/core/ports';
import type { SqliteExecutor } from '../executor/sqlite-executor.js';
import {
  parseDate,
  parseNullableDate,
  toBool,
  toIso,
} from './row-mappers.js';

interface ApiKeyRow {
  id: string;
  name: string;
  keyHash: string;
  prefix: string;
  userId: string;
  lastUsedAt: string | null;
  createdAt: string;
  expiresAt: string | null;
}

interface ApiKeyJoinedRow extends ApiKeyRow {
  u_id: string | null;
  u_email: string | null;
  u_name: string | null;
  u_image: string | null;
  u_emailVerified: number | null;
}

const API_KEY_COLUMNS =
  '"id", "name", "keyHash", "prefix", "userId", "lastUsedAt", "createdAt", "expiresAt"';

function mapApiKeyRow(row: ApiKeyRow): ApiKeyEntity {
  return {
    id: row.id,
    name: row.name,
    keyHash: row.keyHash,
    prefix: row.prefix,
    userId: row.userId,
    lastUsedAt: parseNullableDate(row.lastUsedAt),
    createdAt: parseDate(row.createdAt),
    expiresAt: parseNullableDate(row.expiresAt),
  };
}

function mapApiKeyUser(row: ApiKeyJoinedRow): ApiKeyUserSummary | null {
  if (!row.u_id || !row.u_email) {
    return null;
  }
  return {
    id: row.u_id,
    email: row.u_email,
    name: row.u_name,
    image: row.u_image,
    emailVerified: toBool(row.u_emailVerified ?? 0),
  };
}

export function createSqliteApiKeyRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): ApiKeyRepository {
  return {
    async create(input: CreateApiKeyRecordInput): Promise<ApiKeyEntity> {
      const createdAt = clock.now();
      const expiresAt = input.expiresAt ?? null;
      const entity: ApiKeyEntity = {
        id: ids.cuid(),
        name: input.name,
        keyHash: input.keyHash,
        prefix: input.prefix,
        userId: input.userId,
        lastUsedAt: null,
        createdAt,
        expiresAt,
      };
      await executor.execute(
        `INSERT INTO "ApiKey" (${API_KEY_COLUMNS}) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
        [
          entity.id,
          entity.name,
          entity.keyHash,
          entity.prefix,
          entity.userId,
          toIso(createdAt),
          expiresAt ? toIso(expiresAt) : null,
        ],
      );
      return entity;
    },

    async listByUser(userId: string): Promise<ApiKeyEntity[]> {
      const rows = await executor.query<ApiKeyRow>(
        `SELECT ${API_KEY_COLUMNS} FROM "ApiKey" WHERE "userId" = ? ORDER BY "createdAt" DESC`,
        [userId],
      );
      return rows.map(mapApiKeyRow);
    },

    async findByIdAndUser(
      id: string,
      userId: string,
    ): Promise<ApiKeyEntity | null> {
      const rows = await executor.query<ApiKeyRow>(
        `SELECT ${API_KEY_COLUMNS} FROM "ApiKey" WHERE "id" = ? AND "userId" = ? LIMIT 1`,
        [id, userId],
      );
      return rows[0] ? mapApiKeyRow(rows[0]) : null;
    },

    async findByKeyHashWithUser(keyHash: string): Promise<ApiKeyWithUser | null> {
      const rows = await executor.query<ApiKeyJoinedRow>(
        `SELECT
           k."id", k."name", k."keyHash", k."prefix", k."userId",
           k."lastUsedAt", k."createdAt", k."expiresAt",
           u."id" AS "u_id", u."email" AS "u_email", u."name" AS "u_name",
           u."image" AS "u_image", u."emailVerified" AS "u_emailVerified"
         FROM "ApiKey" k
         LEFT JOIN "User" u ON u."id" = k."userId"
         WHERE k."keyHash" = ?
         LIMIT 1`,
        [keyHash],
      );
      const row = rows[0];
      if (!row) {
        return null;
      }
      return {
        ...mapApiKeyRow(row),
        user: mapApiKeyUser(row),
      };
    },

    async deleteById(id: string): Promise<void> {
      await executor.execute('DELETE FROM "ApiKey" WHERE "id" = ?', [id]);
    },
  };
}
