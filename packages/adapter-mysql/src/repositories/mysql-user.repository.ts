import type { UserEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateUserRecordInput,
  IdGeneratorPort,
  ListUsersParams,
  UpdateUserRecordInput,
  UserRepository,
} from '@logyx/core/ports';
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  appendPatchField,
  buildPaginationClause,
  fromBool,
  parseDate,
  toBool,
  toIso,
  toNullableJsonString,
  type MysqlDateValue,
} from './row-mappers.js';

interface UserRow {
  id: string;
  name: string | null;
  email: string;
  emailVerified: number | boolean;
  image: string | null;
  settings: unknown;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
}

const USER_COLUMNS =
  '`id`, `name`, `email`, `emailVerified`, `image`, `settings`, `createdAt`, `updatedAt`';

function mapUserRow(row: UserRow): UserEntity {
  return {
    id: row.id,
    name: row.name ?? null,
    email: row.email,
    emailVerified: toBool(row.emailVerified),
    image: row.image ?? null,
    settings: toNullableJsonString(row.settings),
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

function buildListUsersQuery(params: ListUsersParams): {
  sql: string;
  sqlParams: MysqlParam[];
} {
  const conditions: string[] = [];
  const sqlParams: MysqlParam[] = [];

  if (params.id !== undefined) {
    conditions.push('`id` = ?');
    sqlParams.push(params.id);
  }
  if (params.email !== undefined) {
    conditions.push('`email` = ?');
    sqlParams.push(params.email);
  }
  if (params.name !== undefined) {
    conditions.push('`name` = ?');
    sqlParams.push(params.name);
  }

  const where = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
  const order =
    params.orderByCreatedAt === 'asc'
      ? ' ORDER BY `createdAt` ASC, `id` ASC'
      : params.orderByCreatedAt === 'desc'
        ? ' ORDER BY `createdAt` DESC, `id` DESC'
        : '';
  const pagination = buildPaginationClause(params.skip, params.take);

  return {
    sql: `SELECT ${USER_COLUMNS} FROM \`User\`${where}${order}${pagination}`,
    sqlParams,
  };
}

function buildUpdateUserQuery(
  userId: string,
  patch: UpdateUserRecordInput,
  updatedAt: string,
): { sql: string; params: MysqlParam[] } {
  const assignments: string[] = [];
  const params: MysqlParam[] = [];

  appendPatchField(assignments, params, 'name', patch.name);
  appendPatchField(assignments, params, 'email', patch.email);
  if (patch.emailVerified !== undefined) {
    assignments.push('`emailVerified` = ?');
    params.push(fromBool(patch.emailVerified));
  }
  appendPatchField(assignments, params, 'image', patch.image);
  appendPatchField(assignments, params, 'settings', patch.settings);

  assignments.push('`updatedAt` = ?');
  params.push(updatedAt, userId);

  return {
    sql: `UPDATE \`User\` SET ${assignments.join(', ')} WHERE \`id\` = ?`,
    params,
  };
}

async function findUserById(
  executor: MysqlExecutor,
  userId: string,
): Promise<UserEntity | null> {
  const rows = await executor.query<UserRow>(
    `SELECT ${USER_COLUMNS} FROM \`User\` WHERE \`id\` = ? LIMIT 1`,
    [userId],
  );
  return rows[0] ? mapUserRow(rows[0]) : null;
}

export function createMysqlUserRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): UserRepository {
  return {
    findById: (userId) => findUserById(executor, userId),

    async findByEmail(email) {
      const rows = await executor.query<UserRow>(
        `SELECT ${USER_COLUMNS} FROM \`User\` WHERE \`email\` = ? LIMIT 1`,
        [email],
      );
      return rows[0] ? mapUserRow(rows[0]) : null;
    },

    async list(params: ListUsersParams = {}) {
      const { sql, sqlParams } = buildListUsersQuery(params);
      const rows = await executor.query<UserRow>(sql, sqlParams);
      return rows.map(mapUserRow);
    },

    async create(input: CreateUserRecordInput) {
      const id = input.id ?? ids.cuid();
      const now = clock.now();
      const iso = toIso(now);
      const entity: UserEntity = {
        id,
        name: input.name ?? null,
        email: input.email,
        emailVerified: input.emailVerified ?? false,
        image: input.image ?? null,
        settings: input.settings ?? null,
        createdAt: new Date(now.getTime()),
        updatedAt: new Date(now.getTime()),
      };

      await executor.execute(
        `INSERT INTO \`User\` (
           \`id\`, \`name\`, \`email\`, \`emailVerified\`, \`image\`, \`settings\`, \`createdAt\`, \`updatedAt\`
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          entity.id,
          entity.name,
          entity.email,
          fromBool(entity.emailVerified),
          entity.image,
          entity.settings,
          iso,
          iso,
        ],
      );
      return entity;
    },

    async update(userId, patch) {
      const { sql, params } = buildUpdateUserQuery(userId, patch, toIso(clock.now()));
      await executor.execute(sql, params);
      const updated = await findUserById(executor, userId);
      if (!updated) {
        throw new Error(`User ${userId} not found`);
      }
      return updated;
    },

    async updateImage(userId, imageUrl) {
      await executor.execute(
        'UPDATE `User` SET `image` = ?, `updatedAt` = ? WHERE `id` = ?',
        [imageUrl, toIso(clock.now()), userId],
      );
    },

    async delete(userId) {
      const existing = await findUserById(executor, userId);
      if (!existing) {
        return null;
      }
      await executor.execute('DELETE FROM `User` WHERE `id` = ?', [userId]);
      return existing;
    },
  };
}
