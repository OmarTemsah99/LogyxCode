import type { UserEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateUserRecordInput,
  IdGeneratorPort,
  ListUsersParams,
  UpdateUserRecordInput,
  UserRepository,
} from '@logyx/core/ports';
import type { SqliteExecutor, SqliteParam } from '../executor/sqlite-executor.js';
import {
  appendPatchField,
  buildLimitOffsetClause,
  fromBool,
  parseDate,
  toBool,
  toIso,
} from './row-mappers.js';

interface UserRow {
  id: string;
  name: string | null;
  email: string;
  emailVerified: number;
  image: string | null;
  settings: string | null;
  createdAt: string;
  updatedAt: string;
}

const USER_COLUMNS =
  '"id", "name", "email", "emailVerified", "image", "settings", "createdAt", "updatedAt"';

function mapUserRow(row: UserRow): UserEntity {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: toBool(row.emailVerified),
    image: row.image,
    settings: row.settings,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

function buildListUsersQuery(params: ListUsersParams): {
  sql: string;
  values: SqliteParam[];
} {
  const conditions: string[] = [];
  const values: SqliteParam[] = [];

  if (params.id !== undefined) {
    conditions.push('"id" = ?');
    values.push(params.id);
  }
  if (params.email !== undefined) {
    conditions.push('"email" = ?');
    values.push(params.email);
  }
  if (params.name !== undefined) {
    conditions.push('"name" = ?');
    values.push(params.name);
  }

  const whereClause =
    conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
  const orderClause = buildUserOrderClause(params.orderByCreatedAt);
  const limitClause = buildLimitOffsetClause(values, params.skip, params.take);

  return {
    sql: `SELECT ${USER_COLUMNS} FROM "User"${whereClause}${orderClause}${limitClause}`,
    values,
  };
}

function buildUserOrderClause(direction?: 'asc' | 'desc'): string {
  if (direction === 'asc') {
    return ' ORDER BY "createdAt" ASC';
  }
  if (direction === 'desc') {
    return ' ORDER BY "createdAt" DESC';
  }
  return '';
}

function buildUserUpdateSql(
  userId: string,
  patch: UpdateUserRecordInput,
  updatedAt: string,
): { sql: string; values: SqliteParam[] } {
  const assignments: string[] = [];
  const values: SqliteParam[] = [];

  appendPatchField(assignments, values, 'name', patch.name);
  appendPatchField(assignments, values, 'email', patch.email);
  if (patch.emailVerified !== undefined) {
    assignments.push('"emailVerified" = ?');
    values.push(fromBool(patch.emailVerified));
  }
  appendPatchField(assignments, values, 'image', patch.image);
  appendPatchField(assignments, values, 'settings', patch.settings);

  assignments.push('"updatedAt" = ?');
  values.push(updatedAt);
  values.push(userId);

  return {
    sql: `UPDATE "User" SET ${assignments.join(', ')} WHERE "id" = ?`,
    values,
  };
}

export function createSqliteUserRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): UserRepository {
  const findById = async (userId: string): Promise<UserEntity | null> => {
    const rows = await executor.query<UserRow>(
      `SELECT ${USER_COLUMNS} FROM "User" WHERE "id" = ? LIMIT 1`,
      [userId],
    );
    return rows[0] ? mapUserRow(rows[0]) : null;
  };

  return {
    findById,

    async findByEmail(email: string): Promise<UserEntity | null> {
      const rows = await executor.query<UserRow>(
        `SELECT ${USER_COLUMNS} FROM "User" WHERE "email" = ? LIMIT 1`,
        [email],
      );
      return rows[0] ? mapUserRow(rows[0]) : null;
    },

    async list(params: ListUsersParams = {}): Promise<UserEntity[]> {
      const { sql, values } = buildListUsersQuery(params);
      const rows = await executor.query<UserRow>(sql, values);
      return rows.map(mapUserRow);
    },

    async create(input: CreateUserRecordInput): Promise<UserEntity> {
      const now = clock.now();
      const nowIso = toIso(now);
      const entity: UserEntity = {
        id: input.id ?? ids.cuid(),
        name: input.name ?? null,
        email: input.email,
        emailVerified: input.emailVerified ?? false,
        image: input.image ?? null,
        settings: input.settings ?? null,
        createdAt: now,
        updatedAt: now,
      };
      await executor.execute(
        `INSERT INTO "User" (${USER_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          entity.id,
          entity.name,
          entity.email,
          fromBool(entity.emailVerified),
          entity.image,
          entity.settings,
          nowIso,
          nowIso,
        ],
      );
      return entity;
    },

    async update(
      userId: string,
      patch: UpdateUserRecordInput,
    ): Promise<UserEntity> {
      const { sql, values } = buildUserUpdateSql(
        userId,
        patch,
        toIso(clock.now()),
      );
      await executor.execute(sql, values);
      const updated = await findById(userId);
      if (!updated) {
        throw new Error(`User ${userId} not found`);
      }
      return updated;
    },

    async updateImage(userId: string, imageUrl: string | null): Promise<void> {
      await executor.execute(
        'UPDATE "User" SET "image" = ?, "updatedAt" = ? WHERE "id" = ?',
        [imageUrl, toIso(clock.now()), userId],
      );
    },

    async delete(userId: string): Promise<UserEntity | null> {
      const existing = await findById(userId);
      if (!existing) {
        return null;
      }
      await executor.execute('DELETE FROM "User" WHERE "id" = ?', [userId]);
      return existing;
    },
  };
}
