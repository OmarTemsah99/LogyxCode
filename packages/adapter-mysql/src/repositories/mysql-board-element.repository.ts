import type { BoardElementEntity } from '@logyx/core/domain';
import type {
  BoardElementRepository,
  ClockPort,
  CreateBoardElementRecordInput,
  IdGeneratorPort,
  UpdateBoardElementRecordInput,
} from '@logyx/core/ports';
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  appendPatchField,
  buildPlaceholders,
  fromBool,
  orderEntitiesByIds,
  parseDate,
  parseJsonObject,
  stringifyJson,
  toBool,
  toIso,
  type MysqlDateValue,
} from './row-mappers.js';

interface BoardElementRow {
  id: string;
  thoughtsBoardId: string;
  type: string;
  parentId: string | null;
  index: string;
  data: unknown;
  version: number | string;
  versionNonce: number | string;
  seq: number | string;
  isDeleted: number | boolean;
  createdById: string | null;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
}

const BOARD_ELEMENT_COLUMNS = `
  \`id\`, \`thoughtsBoardId\`, \`type\`, \`parentId\`, \`index\`, \`data\`,
  \`version\`, \`versionNonce\`, \`seq\`, \`isDeleted\`, \`createdById\`,
  \`createdAt\`, \`updatedAt\`
`;

function mapBoardElementRow(row: BoardElementRow): BoardElementEntity {
  return {
    id: row.id,
    thoughtsBoardId: row.thoughtsBoardId,
    type: row.type,
    parentId: row.parentId ?? null,
    index: row.index,
    data: parseJsonObject(row.data),
    version: Number(row.version),
    versionNonce: Number(row.versionNonce),
    seq: Number(row.seq),
    isDeleted: toBool(row.isDeleted),
    createdById: row.createdById ?? null,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

async function insertBoardElement(
  executor: MysqlExecutor,
  id: string,
  input: CreateBoardElementRecordInput,
  now: string,
): Promise<void> {
  await executor.execute(
    `INSERT INTO \`BoardElement\` (
       \`id\`, \`thoughtsBoardId\`, \`type\`, \`parentId\`, \`index\`, \`data\`,
       \`version\`, \`versionNonce\`, \`seq\`, \`isDeleted\`, \`createdById\`,
       \`createdAt\`, \`updatedAt\`
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.thoughtsBoardId,
      input.type,
      input.parentId ?? null,
      input.index,
      stringifyJson(input.data) ?? '{}',
      input.version,
      input.versionNonce,
      input.seq,
      fromBool(input.isDeleted),
      input.createdById ?? null,
      now,
      now,
    ],
  );
}

async function reloadRequiredElement(
  executor: MysqlExecutor,
  id: string,
): Promise<BoardElementEntity> {
  const rows = await executor.query<BoardElementRow>(
    `SELECT ${BOARD_ELEMENT_COLUMNS}
     FROM \`BoardElement\`
     WHERE \`id\` = ?
     LIMIT 1`,
    [id],
  );
  if (!rows[0]) {
    throw new Error(`BoardElement ${id} not found`);
  }
  return mapBoardElementRow(rows[0]);
}

function buildUpdateElementQuery(
  id: string,
  patch: UpdateBoardElementRecordInput,
  updatedAt: string,
): { sql: string; params: MysqlParam[] } {
  const assignments: string[] = [];
  const params: MysqlParam[] = [];

  appendPatchField(assignments, params, 'type', patch.type);
  appendPatchField(assignments, params, 'parentId', patch.parentId);
  appendPatchField(assignments, params, 'index', patch.index);
  if (patch.data !== undefined) {
    assignments.push('`data` = ?');
    params.push(stringifyJson(patch.data) ?? '{}');
  }
  appendPatchField(assignments, params, 'version', patch.version);
  appendPatchField(assignments, params, 'versionNonce', patch.versionNonce);
  appendPatchField(assignments, params, 'seq', patch.seq);
  if (patch.isDeleted !== undefined) {
    assignments.push('`isDeleted` = ?');
    params.push(fromBool(patch.isDeleted));
  }
  assignments.push('`updatedAt` = ?');
  params.push(updatedAt, id);

  return {
    sql: `UPDATE \`BoardElement\` SET ${assignments.join(', ')} WHERE \`id\` = ?`,
    params,
  };
}

export function createMysqlBoardElementRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): BoardElementRepository {
  return {
    async listByBoard(thoughtsBoardId) {
      const rows = await executor.query<BoardElementRow>(
        `SELECT ${BOARD_ELEMENT_COLUMNS}
         FROM \`BoardElement\`
         WHERE \`thoughtsBoardId\` = ?
         ORDER BY \`seq\` ASC, \`id\` ASC`,
        [thoughtsBoardId],
      );
      return rows.map(mapBoardElementRow);
    },

    async create(input: CreateBoardElementRecordInput) {
      const id = input.id ?? ids.cuid();
      await insertBoardElement(executor, id, input, toIso(clock.now()));
      return reloadRequiredElement(executor, id);
    },

    async createMany(inputs: CreateBoardElementRecordInput[]) {
      if (inputs.length === 0) {
        return [];
      }
      const now = toIso(clock.now());
      const createdIds = inputs.map((input) => input.id ?? ids.cuid());
      await executor.transaction(async (tx) => {
        for (let i = 0; i < inputs.length; i += 1) {
          const input = inputs[i];
          const id = createdIds[i];
          if (input && id) {
            await insertBoardElement(tx, id, input, now);
          }
        }
      });
      const rows = await executor.query<BoardElementRow>(
        `SELECT ${BOARD_ELEMENT_COLUMNS}
         FROM \`BoardElement\`
         WHERE \`id\` IN (${buildPlaceholders(createdIds.length)})`,
        createdIds,
      );
      return orderEntitiesByIds(rows.map(mapBoardElementRow), createdIds);
    },

    async update(id, patch) {
      const { sql, params } = buildUpdateElementQuery(
        id,
        patch,
        toIso(clock.now()),
      );
      await executor.execute(sql, params);
      return reloadRequiredElement(executor, id);
    },

    async deleteById(id) {
      await executor.execute('DELETE FROM `BoardElement` WHERE `id` = ?', [id]);
    },

    async deleteByBoard(thoughtsBoardId) {
      const result = await executor.execute(
        'DELETE FROM `BoardElement` WHERE `thoughtsBoardId` = ?',
        [thoughtsBoardId],
      );
      return result.changes;
    },
  };
}
