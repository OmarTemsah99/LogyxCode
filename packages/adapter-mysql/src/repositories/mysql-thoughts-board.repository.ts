import type { BoardType, ThoughtsBoardEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateThoughtsBoardRecordInput,
  IdGeneratorPort,
  ThoughtsBoardRepository,
  UpdateThoughtsBoardRecordInput,
} from '@logyx/core/ports';
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  appendPatchField,
  buildPlaceholders,
  fromBool,
  parseDate,
  parseJsonSafe,
  stringifyJson,
  toBool,
  toIso,
  type MysqlDateValue,
} from './row-mappers.js';

interface ThoughtsBoardRow {
  id: string;
  projectId: string | null;
  userId: string | null;
  type: BoardType;
  isPublic: number | boolean;
  shareToken: string | null;
  strings: unknown;
  seq: number | string;
  engineVersion: number | string;
  updatedAt: MysqlDateValue;
}

const THOUGHTS_BOARD_COLUMNS = `
  \`id\`, \`projectId\`, \`userId\`, \`type\`, \`isPublic\`,
  \`shareToken\`, \`strings\`, \`seq\`, \`engineVersion\`, \`updatedAt\`
`;

function mapThoughtsBoardRow(row: ThoughtsBoardRow): ThoughtsBoardEntity {
  return {
    id: row.id,
    type: row.type,
    projectId: row.projectId ?? null,
    userId: row.userId ?? null,
    isPublic: toBool(row.isPublic),
    shareToken: row.shareToken ?? null,
    strings: parseJsonSafe(row.strings) ?? [],
    seq: Number(row.seq),
    engineVersion: Number(row.engineVersion),
    updatedAt: parseDate(row.updatedAt),
  };
}

async function findBoardById(
  executor: MysqlExecutor,
  id: string,
): Promise<ThoughtsBoardEntity | null> {
  const rows = await executor.query<ThoughtsBoardRow>(
    `SELECT ${THOUGHTS_BOARD_COLUMNS}
     FROM \`ThoughtsBoard\`
     WHERE \`id\` = ?
     LIMIT 1`,
    [id],
  );
  return rows[0] ? mapThoughtsBoardRow(rows[0]) : null;
}

async function reloadRequiredBoard(
  executor: MysqlExecutor,
  id: string,
): Promise<ThoughtsBoardEntity> {
  const board = await findBoardById(executor, id);
  if (!board) {
    throw new Error(`ThoughtsBoard ${id} not found`);
  }
  return board;
}

function buildUpdateBoardQuery(
  id: string,
  patch: UpdateThoughtsBoardRecordInput,
  updatedAt: string,
): { sql: string; params: MysqlParam[] } {
  const assignments: string[] = [];
  const params: MysqlParam[] = [];

  if (patch.isPublic !== undefined) {
    assignments.push('`isPublic` = ?');
    params.push(fromBool(patch.isPublic));
  }
  appendPatchField(assignments, params, 'shareToken', patch.shareToken);
  if (patch.strings !== undefined) {
    assignments.push('`strings` = ?');
    params.push(stringifyJson(patch.strings));
  }
  appendPatchField(assignments, params, 'seq', patch.seq);
  appendPatchField(assignments, params, 'engineVersion', patch.engineVersion);
  assignments.push('`updatedAt` = ?');
  params.push(updatedAt, id);

  return {
    sql: `UPDATE \`ThoughtsBoard\` SET ${assignments.join(', ')} WHERE \`id\` = ?`,
    params,
  };
}

export function createMysqlThoughtsBoardRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): ThoughtsBoardRepository {
  return {
    findById: (id) => findBoardById(executor, id),

    async findByIds(targetIds) {
      if (targetIds.length === 0) {
        return [];
      }
      const rows = await executor.query<ThoughtsBoardRow>(
        `SELECT ${THOUGHTS_BOARD_COLUMNS}
         FROM \`ThoughtsBoard\`
         WHERE \`id\` IN (${buildPlaceholders(targetIds.length)})`,
        targetIds,
      );
      return rows.map(mapThoughtsBoardRow);
    },

    async findByProjectId(projectId) {
      const rows = await executor.query<ThoughtsBoardRow>(
        `SELECT ${THOUGHTS_BOARD_COLUMNS}
         FROM \`ThoughtsBoard\`
         WHERE \`projectId\` = ?
         LIMIT 1`,
        [projectId],
      );
      return rows[0] ? mapThoughtsBoardRow(rows[0]) : null;
    },

    async findPersonalByUserId(userId) {
      const rows = await executor.query<ThoughtsBoardRow>(
        `SELECT ${THOUGHTS_BOARD_COLUMNS}
         FROM \`ThoughtsBoard\`
         WHERE \`userId\` = ? AND \`type\` = 'PERSONAL'
         LIMIT 1`,
        [userId],
      );
      return rows[0] ? mapThoughtsBoardRow(rows[0]) : null;
    },

    async findByShareToken(shareToken) {
      const rows = await executor.query<ThoughtsBoardRow>(
        `SELECT ${THOUGHTS_BOARD_COLUMNS}
         FROM \`ThoughtsBoard\`
         WHERE \`shareToken\` = ? AND \`isPublic\` = 1
         LIMIT 1`,
        [shareToken],
      );
      return rows[0] ? mapThoughtsBoardRow(rows[0]) : null;
    },

    async create(input: CreateThoughtsBoardRecordInput) {
      const id = input.id ?? ids.cuid();
      const updatedAt = toIso(clock.now());
      await executor.execute(
        `INSERT INTO \`ThoughtsBoard\` (
           \`id\`, \`projectId\`, \`userId\`, \`type\`, \`isPublic\`,
           \`shareToken\`, \`strings\`, \`seq\`, \`engineVersion\`, \`updatedAt\`
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.projectId ?? null,
          input.userId ?? null,
          input.type,
          fromBool(input.isPublic ?? false),
          input.shareToken ?? null,
          stringifyJson(input.strings ?? []),
          input.seq ?? 0,
          input.engineVersion ?? 1,
          updatedAt,
        ],
      );
      return reloadRequiredBoard(executor, id);
    },

    async update(id, patch) {
      const { sql, params } = buildUpdateBoardQuery(
        id,
        patch,
        toIso(clock.now()),
      );
      await executor.execute(sql, params);
      return reloadRequiredBoard(executor, id);
    },
  };
}
