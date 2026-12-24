import { BoardType, type ThoughtsBoardEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateThoughtsBoardRecordInput,
  IdGeneratorPort,
  ThoughtsBoardRepository,
  UpdateThoughtsBoardRecordInput,
} from '@logyx/core/ports';
import type { SqliteExecutor, SqliteParam } from '../executor/sqlite-executor.js';
import {
  appendPatchField,
  buildPlaceholders,
  fromBool,
  parseDate,
  parseJson,
  stringifyJson,
  toBool,
  toIso,
} from './row-mappers.js';

interface ThoughtsBoardRow {
  id: string;
  projectId: string | null;
  userId: string | null;
  type: string;
  isPublic: number;
  shareToken: string | null;
  strings: string;
  seq: number;
  engineVersion: number;
  updatedAt: string;
}

const BOARD_SELECT = `
  SELECT
    "id", "projectId", "userId", "type", "isPublic",
    "shareToken", "strings", "seq", "engineVersion", "updatedAt"
  FROM "ThoughtsBoard"
`;

function mapThoughtsBoardRow(row: ThoughtsBoardRow): ThoughtsBoardEntity {
  return {
    id: row.id,
    type: row.type === BoardType.PERSONAL ? BoardType.PERSONAL : BoardType.TEAM,
    projectId: row.projectId,
    userId: row.userId,
    isPublic: toBool(row.isPublic),
    shareToken: row.shareToken,
    strings: parseJson(row.strings) ?? [],
    seq: Number(row.seq),
    engineVersion: Number(row.engineVersion),
    updatedAt: parseDate(row.updatedAt),
  };
}

function buildThoughtsBoardUpdateSql(
  id: string,
  patch: UpdateThoughtsBoardRecordInput,
  updatedAt: string,
): { sql: string; params: SqliteParam[] } {
  const assignments: string[] = [];
  const params: SqliteParam[] = [];

  if (patch.isPublic !== undefined) {
    assignments.push('"isPublic" = ?');
    params.push(fromBool(patch.isPublic));
  }
  appendPatchField(assignments, params, 'shareToken', patch.shareToken);
  if (patch.strings !== undefined) {
    assignments.push('"strings" = ?');
    params.push(stringifyJson(patch.strings) ?? '[]');
  }
  appendPatchField(assignments, params, 'seq', patch.seq);
  appendPatchField(assignments, params, 'engineVersion', patch.engineVersion);
  assignments.push('"updatedAt" = ?');
  params.push(updatedAt);
  params.push(id);

  return {
    sql: `UPDATE "ThoughtsBoard" SET ${assignments.join(', ')} WHERE "id" = ?`,
    params,
  };
}

export function createSqliteThoughtsBoardRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): ThoughtsBoardRepository {
  const findById = async (id: string): Promise<ThoughtsBoardEntity | null> => {
    const rows = await executor.query<ThoughtsBoardRow>(
      `${BOARD_SELECT} WHERE "id" = ? LIMIT 1`,
      [id],
    );
    return rows[0] ? mapThoughtsBoardRow(rows[0]) : null;
  };

  const requireById = async (id: string): Promise<ThoughtsBoardEntity> => {
    const found = await findById(id);
    if (!found) {
      throw new Error(`ThoughtsBoard ${id} not found`);
    }
    return found;
  };

  return {
    findById,

    async findByIds(targetIds: string[]): Promise<ThoughtsBoardEntity[]> {
      if (targetIds.length === 0) {
        return [];
      }
      const placeholders = buildPlaceholders(targetIds.length);
      const rows = await executor.query<ThoughtsBoardRow>(
        `${BOARD_SELECT} WHERE "id" IN (${placeholders})`,
        targetIds,
      );
      return rows.map(mapThoughtsBoardRow);
    },

    async findByProjectId(projectId: string): Promise<ThoughtsBoardEntity | null> {
      const rows = await executor.query<ThoughtsBoardRow>(
        `${BOARD_SELECT} WHERE "projectId" = ? LIMIT 1`,
        [projectId],
      );
      return rows[0] ? mapThoughtsBoardRow(rows[0]) : null;
    },

    async findPersonalByUserId(userId: string): Promise<ThoughtsBoardEntity | null> {
      const rows = await executor.query<ThoughtsBoardRow>(
        `${BOARD_SELECT} WHERE "userId" = ? AND "type" = 'PERSONAL' LIMIT 1`,
        [userId],
      );
      return rows[0] ? mapThoughtsBoardRow(rows[0]) : null;
    },

    async findByShareToken(shareToken: string): Promise<ThoughtsBoardEntity | null> {
      const rows = await executor.query<ThoughtsBoardRow>(
        `${BOARD_SELECT} WHERE "shareToken" = ? AND "isPublic" = 1 LIMIT 1`,
        [shareToken],
      );
      return rows[0] ? mapThoughtsBoardRow(rows[0]) : null;
    },

    async create(input: CreateThoughtsBoardRecordInput): Promise<ThoughtsBoardEntity> {
      const id = input.id ?? ids.cuid();
      const updatedAt = toIso(clock.now());
      await executor.execute(
        `INSERT INTO "ThoughtsBoard" (
           "id", "projectId", "userId", "type", "isPublic",
           "shareToken", "strings", "seq", "engineVersion", "updatedAt"
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.projectId ?? null,
          input.userId ?? null,
          input.type,
          fromBool(input.isPublic ?? false),
          input.shareToken ?? null,
          stringifyJson(input.strings ?? []) ?? '[]',
          input.seq ?? 0,
          input.engineVersion ?? 1,
          updatedAt,
        ],
      );
      return requireById(id);
    },

    async update(
      id: string,
      patch: UpdateThoughtsBoardRecordInput,
    ): Promise<ThoughtsBoardEntity> {
      const { sql, params } = buildThoughtsBoardUpdateSql(
        id,
        patch,
        toIso(clock.now()),
      );
      const result = await executor.execute(sql, params);
      if (result.changes === 0) {
        throw new Error(`ThoughtsBoard ${id} not found`);
      }
      return requireById(id);
    },
  };
}
