import type { BoardElementEntity } from '@logyx/core/domain';
import type {
  BoardElementRepository,
  ClockPort,
  CreateBoardElementRecordInput,
  IdGeneratorPort,
  UpdateBoardElementRecordInput,
} from '@logyx/core/ports';
import type { SqliteExecutor, SqliteParam } from '../executor/sqlite-executor.js';
import {
  appendPatchField,
  fromBool,
  parseDate,
  parseJson,
  toBool,
  toIso,
} from './row-mappers.js';

interface BoardElementRow {
  id: string;
  thoughtsBoardId: string;
  type: string;
  parentId: string | null;
  index: string;
  data: string;
  version: number;
  versionNonce: number;
  seq: number;
  isDeleted: number;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

const BOARD_ELEMENT_SELECT = `
  SELECT
    "id", "thoughtsBoardId", "type", "parentId", "index", "data",
    "version", "versionNonce", "seq", "isDeleted", "createdById",
    "createdAt", "updatedAt"
  FROM "BoardElement"
`;

function parseJsonRecord(value: string): Record<string, unknown> {
  const parsed = parseJson(value);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    return parsed as Record<string, unknown>;
  }
  return {};
}

function mapBoardElementRow(row: BoardElementRow): BoardElementEntity {
  return {
    id: row.id,
    thoughtsBoardId: row.thoughtsBoardId,
    type: row.type,
    parentId: row.parentId,
    index: row.index,
    data: parseJsonRecord(row.data),
    version: Number(row.version),
    versionNonce: Number(row.versionNonce),
    seq: Number(row.seq),
    isDeleted: toBool(row.isDeleted),
    createdById: row.createdById,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

function buildBoardElementUpdateSql(
  id: string,
  patch: UpdateBoardElementRecordInput,
  updatedAt: string,
): { sql: string; params: SqliteParam[] } {
  const assignments: string[] = [];
  const params: SqliteParam[] = [];

  appendPatchField(assignments, params, 'type', patch.type);
  appendPatchField(assignments, params, 'parentId', patch.parentId);
  appendPatchField(assignments, params, 'index', patch.index);
  if (patch.data !== undefined) {
    assignments.push('"data" = ?');
    params.push(JSON.stringify(patch.data));
  }
  appendPatchField(assignments, params, 'version', patch.version);
  appendPatchField(assignments, params, 'versionNonce', patch.versionNonce);
  appendPatchField(assignments, params, 'seq', patch.seq);
  if (patch.isDeleted !== undefined) {
    assignments.push('"isDeleted" = ?');
    params.push(fromBool(patch.isDeleted));
  }
  assignments.push('"updatedAt" = ?');
  params.push(updatedAt);
  params.push(id);

  return {
    sql: `UPDATE "BoardElement" SET ${assignments.join(', ')} WHERE "id" = ?`,
    params,
  };
}

async function insertBoardElement(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
  input: CreateBoardElementRecordInput,
): Promise<BoardElementEntity> {
  const id = input.id ?? ids.cuid();
  const nowDate = clock.now();
  const nowIso = toIso(nowDate);
  const parentId = input.parentId ?? null;
  const createdById = input.createdById ?? null;

  await executor.execute(
    `INSERT INTO "BoardElement" (
       "id", "thoughtsBoardId", "type", "parentId", "index", "data",
       "version", "versionNonce", "seq", "isDeleted", "createdById",
       "createdAt", "updatedAt"
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.thoughtsBoardId,
      input.type,
      parentId,
      input.index,
      JSON.stringify(input.data),
      input.version,
      input.versionNonce,
      input.seq,
      fromBool(input.isDeleted),
      createdById,
      nowIso,
      nowIso,
    ],
  );

  return {
    id,
    thoughtsBoardId: input.thoughtsBoardId,
    type: input.type,
    parentId,
    index: input.index,
    data: { ...input.data },
    version: input.version,
    versionNonce: input.versionNonce,
    seq: input.seq,
    isDeleted: input.isDeleted,
    createdById,
    createdAt: nowDate,
    updatedAt: nowDate,
  };
}

export function createSqliteBoardElementRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): BoardElementRepository {
  return {
    async listByBoard(thoughtsBoardId: string): Promise<BoardElementEntity[]> {
      const rows = await executor.query<BoardElementRow>(
        `${BOARD_ELEMENT_SELECT} WHERE "thoughtsBoardId" = ? ORDER BY "seq" ASC, "rowid" ASC`,
        [thoughtsBoardId],
      );
      return rows.map(mapBoardElementRow);
    },

    create: (input: CreateBoardElementRecordInput): Promise<BoardElementEntity> =>
      insertBoardElement(executor, clock, ids, input),

    async createMany(
      inputs: CreateBoardElementRecordInput[],
    ): Promise<BoardElementEntity[]> {
      if (inputs.length === 0) {
        return [];
      }
      return executor.transaction(async (tx) => {
        const created: BoardElementEntity[] = [];
        for (const input of inputs) {
          created.push(await insertBoardElement(tx, clock, ids, input));
        }
        return created;
      });
    },

    async update(
      id: string,
      patch: UpdateBoardElementRecordInput,
    ): Promise<BoardElementEntity> {
      const { sql, params } = buildBoardElementUpdateSql(
        id,
        patch,
        toIso(clock.now()),
      );
      const result = await executor.execute(sql, params);
      if (result.changes === 0) {
        throw new Error(`BoardElement ${id} not found`);
      }
      const rows = await executor.query<BoardElementRow>(
        `${BOARD_ELEMENT_SELECT} WHERE "id" = ? LIMIT 1`,
        [id],
      );
      if (!rows[0]) {
        throw new Error(`BoardElement ${id} not found`);
      }
      return mapBoardElementRow(rows[0]);
    },

    async deleteById(id: string): Promise<void> {
      await executor.execute('DELETE FROM "BoardElement" WHERE "id" = ?', [id]);
    },

    async deleteByBoard(thoughtsBoardId: string): Promise<number> {
      const result = await executor.execute(
        'DELETE FROM "BoardElement" WHERE "thoughtsBoardId" = ?',
        [thoughtsBoardId],
      );
      return result.changes;
    },
  };
}
