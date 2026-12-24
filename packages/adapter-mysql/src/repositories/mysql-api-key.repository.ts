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
import type { MysqlExecutor } from '../executor/mysql-executor.js';
import {
  parseDate,
  parseNullableDate,
  toBool,
  toIso,
  type MysqlDateValue,
} from './row-mappers.js';

interface ApiKeyRow {
  id: string;
  name: string;
  keyHash: string;
  prefix: string;
  userId: string;
  lastUsedAt: MysqlDateValue | null;
  createdAt: MysqlDateValue;
  expiresAt: MysqlDateValue | null;
}

interface ApiKeyWithUserRow extends ApiKeyRow {
  user_id: string | null;
  user_email: string | null;
  user_name: string | null;
  user_image: string | null;
  user_emailVerified: number | boolean | null;
}

const API_KEY_COLUMNS =
  '`id`, `name`, `keyHash`, `prefix`, `userId`, `lastUsedAt`, `createdAt`, `expiresAt`';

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

function mapApiKeyUser(row: ApiKeyWithUserRow): ApiKeyUserSummary | null {
  if (!row.user_id || !row.user_email) {
    return null;
  }
  return {
    id: row.user_id,
    email: row.user_email,
    name: row.user_name ?? null,
    image: row.user_image ?? null,
    emailVerified: toBool(row.user_emailVerified ?? 0),
  };
}

function mapApiKeyWithUserRow(row: ApiKeyWithUserRow): ApiKeyWithUser {
  return {
    ...mapApiKeyRow(row),
    user: mapApiKeyUser(row),
  };
}

export function createMysqlApiKeyRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): ApiKeyRepository {
  return {
    async create(input: CreateApiKeyRecordInput) {
      const id = ids.cuid();
      const createdAt = clock.now();
      const expiresAt = input.expiresAt ?? null;
      const entity: ApiKeyEntity = {
        id,
        name: input.name,
        keyHash: input.keyHash,
        prefix: input.prefix,
        userId: input.userId,
        lastUsedAt: null,
        createdAt: new Date(createdAt.getTime()),
        expiresAt: expiresAt ? new Date(expiresAt.getTime()) : null,
      };

      await executor.execute(
        `INSERT INTO \`ApiKey\` (
           \`id\`, \`name\`, \`keyHash\`, \`prefix\`, \`userId\`, \`lastUsedAt\`, \`createdAt\`, \`expiresAt\`
         ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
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

    async listByUser(userId) {
      const rows = await executor.query<ApiKeyRow>(
        `SELECT ${API_KEY_COLUMNS}
         FROM \`ApiKey\`
         WHERE \`userId\` = ?
         ORDER BY \`createdAt\` DESC, \`id\` DESC`,
        [userId],
      );
      return rows.map(mapApiKeyRow);
    },

    async findByIdAndUser(id, userId) {
      const rows = await executor.query<ApiKeyRow>(
        `SELECT ${API_KEY_COLUMNS}
         FROM \`ApiKey\`
         WHERE \`id\` = ? AND \`userId\` = ?
         LIMIT 1`,
        [id, userId],
      );
      return rows[0] ? mapApiKeyRow(rows[0]) : null;
    },

    async findByKeyHashWithUser(keyHash) {
      const rows = await executor.query<ApiKeyWithUserRow>(
        `SELECT
           k.\`id\`, k.\`name\`, k.\`keyHash\`, k.\`prefix\`, k.\`userId\`,
           k.\`lastUsedAt\`, k.\`createdAt\`, k.\`expiresAt\`,
           u.\`id\` AS \`user_id\`, u.\`email\` AS \`user_email\`,
           u.\`name\` AS \`user_name\`, u.\`image\` AS \`user_image\`,
           u.\`emailVerified\` AS \`user_emailVerified\`
         FROM \`ApiKey\` k
         LEFT JOIN \`User\` u ON u.\`id\` = k.\`userId\`
         WHERE k.\`keyHash\` = ?
         LIMIT 1`,
        [keyHash],
      );
      return rows[0] ? mapApiKeyWithUserRow(rows[0]) : null;
    },

    async deleteById(id) {
      await executor.execute('DELETE FROM `ApiKey` WHERE `id` = ?', [id]);
    },
  };
}
