import type { FokeraEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateFokeraRecordInput,
  FokeraRepository,
  IdGeneratorPort,
  ListFokerasByWorkspaceParams,
  UpdateFokeraRecordInput,
} from '@logyx/core/ports';
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  appendPatchField,
  buildPlaceholders,
  orderEntitiesByIds,
  parseDate,
  parseJsonSafe,
  stringifyJson,
  toIso,
  type MysqlDateValue,
} from './row-mappers.js';

interface FokeraRow {
  id: string;
  thoughtsBoardId: string;
  elementId: string | null;
  name: string | null;
  content?: unknown;
  positionX: number | string;
  positionY: number | string;
  width: number | string;
  height: number | string;
  color: string | null;
  thoughtBubbleId: string | null;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
}

const DEFAULT_FOKERA_WIDTH = 400;
const DEFAULT_FOKERA_HEIGHT = 300;

const FOKERA_META_COLUMNS = `
  f.\`id\`, f.\`thoughtsBoardId\`, f.\`elementId\`, f.\`name\`,
  f.\`positionX\`, f.\`positionY\`, f.\`width\`, f.\`height\`,
  f.\`color\`, f.\`thoughtBubbleId\`, f.\`createdAt\`, f.\`updatedAt\`
`;

const FOKERA_FULL_COLUMNS = `
  f.\`id\`, f.\`thoughtsBoardId\`, f.\`elementId\`, f.\`name\`, f.\`content\`,
  f.\`positionX\`, f.\`positionY\`, f.\`width\`, f.\`height\`,
  f.\`color\`, f.\`thoughtBubbleId\`, f.\`createdAt\`, f.\`updatedAt\`
`;

function mapFokeraRow(row: FokeraRow, includeContent: boolean): FokeraEntity {
  const base: FokeraEntity = {
    id: row.id,
    thoughtsBoardId: row.thoughtsBoardId,
    elementId: row.elementId ?? null,
    name: row.name ?? null,
    positionX: Number(row.positionX),
    positionY: Number(row.positionY),
    width: Number(row.width),
    height: Number(row.height),
    color: row.color ?? null,
    thoughtBubbleId: row.thoughtBubbleId ?? null,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
  if (!includeContent) {
    return base;
  }
  return {
    ...base,
    content: parseJsonSafe(row.content),
  };
}

async function insertFokera(
  executor: MysqlExecutor,
  id: string,
  input: CreateFokeraRecordInput,
  now: string,
): Promise<void> {
  await executor.execute(
    `INSERT INTO \`Fokera\` (
       \`id\`, \`thoughtsBoardId\`, \`elementId\`, \`name\`, \`content\`,
       \`positionX\`, \`positionY\`, \`width\`, \`height\`, \`color\`,
       \`thoughtBubbleId\`, \`createdAt\`, \`updatedAt\`
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.thoughtsBoardId,
      input.elementId ?? null,
      input.name ?? null,
      stringifyJson(input.content),
      input.positionX,
      input.positionY,
      input.width ?? DEFAULT_FOKERA_WIDTH,
      input.height ?? DEFAULT_FOKERA_HEIGHT,
      input.color ?? null,
      input.thoughtBubbleId ?? null,
      now,
      now,
    ],
  );
}

async function findFokeraById(
  executor: MysqlExecutor,
  id: string,
): Promise<FokeraEntity | null> {
  const rows = await executor.query<FokeraRow>(
    `SELECT ${FOKERA_FULL_COLUMNS}
     FROM \`Fokera\` f
     WHERE f.\`id\` = ?
     LIMIT 1`,
    [id],
  );
  return rows[0] ? mapFokeraRow(rows[0], true) : null;
}

async function reloadRequiredFokera(
  executor: MysqlExecutor,
  id: string,
): Promise<FokeraEntity> {
  const fokera = await findFokeraById(executor, id);
  if (!fokera) {
    throw new Error(`Fokera ${id} not found`);
  }
  return fokera;
}

function buildUpdateFokeraQuery(
  id: string,
  patch: UpdateFokeraRecordInput,
  updatedAt: string,
): { sql: string; params: MysqlParam[] } {
  const assignments: string[] = [];
  const params: MysqlParam[] = [];

  appendPatchField(assignments, params, 'elementId', patch.elementId);
  appendPatchField(assignments, params, 'name', patch.name);
  if (patch.content !== undefined) {
    assignments.push('`content` = ?');
    params.push(stringifyJson(patch.content));
  }
  appendPatchField(assignments, params, 'positionX', patch.positionX);
  appendPatchField(assignments, params, 'positionY', patch.positionY);
  appendPatchField(assignments, params, 'width', patch.width);
  appendPatchField(assignments, params, 'height', patch.height);
  appendPatchField(assignments, params, 'color', patch.color);
  appendPatchField(assignments, params, 'thoughtBubbleId', patch.thoughtBubbleId);
  assignments.push('`updatedAt` = ?');
  params.push(updatedAt, id);

  return {
    sql: `UPDATE \`Fokera\` SET ${assignments.join(', ')} WHERE \`id\` = ?`,
    params,
  };
}

export function createMysqlFokeraRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): FokeraRepository {
  return {
    findById: (id) => findFokeraById(executor, id),

    async findByIds(targetIds) {
      if (targetIds.length === 0) {
        return [];
      }
      const rows = await executor.query<FokeraRow>(
        `SELECT ${FOKERA_FULL_COLUMNS}
         FROM \`Fokera\` f
         WHERE f.\`id\` IN (${buildPlaceholders(targetIds.length)})`,
        targetIds,
      );
      return rows.map((row) => mapFokeraRow(row, true));
    },

    async findByElementId(elementId) {
      const rows = await executor.query<FokeraRow>(
        `SELECT ${FOKERA_FULL_COLUMNS}
         FROM \`Fokera\` f
         WHERE f.\`elementId\` = ?
         LIMIT 1`,
        [elementId],
      );
      return rows[0] ? mapFokeraRow(rows[0], true) : null;
    },

    async findByElementIds(elementIds) {
      if (elementIds.length === 0) {
        return [];
      }
      const rows = await executor.query<FokeraRow>(
        `SELECT ${FOKERA_FULL_COLUMNS}
         FROM \`Fokera\` f
         WHERE f.\`elementId\` IN (${buildPlaceholders(elementIds.length)})`,
        elementIds,
      );
      return rows.map((row) => mapFokeraRow(row, true));
    },

    async listByBoard(thoughtsBoardId) {
      const rows = await executor.query<FokeraRow>(
        `SELECT ${FOKERA_FULL_COLUMNS}
         FROM \`Fokera\` f
         WHERE f.\`thoughtsBoardId\` = ?
         ORDER BY f.\`createdAt\` ASC, f.\`id\` ASC`,
        [thoughtsBoardId],
      );
      return rows.map((row) => mapFokeraRow(row, true));
    },

    async listByWorkspace(params: ListFokerasByWorkspaceParams) {
      const includeContent = Boolean(params.includeContent);
      const columns = includeContent ? FOKERA_FULL_COLUMNS : FOKERA_META_COLUMNS;
      const sqlParams: MysqlParam[] = [params.organizationId];
      let where = 'p.`organizationId` = ?';

      if (params.projectId) {
        where += ' AND tb.`projectId` = ?';
        sqlParams.push(params.projectId);
      }

      const rows = await executor.query<FokeraRow>(
        `SELECT ${columns}
         FROM \`Fokera\` f
         INNER JOIN \`ThoughtsBoard\` tb ON tb.\`id\` = f.\`thoughtsBoardId\`
         INNER JOIN \`Project\` p ON p.\`id\` = tb.\`projectId\`
         WHERE ${where}
         ORDER BY f.\`createdAt\` DESC, f.\`id\` DESC`,
        sqlParams,
      );
      return rows.map((row) => mapFokeraRow(row, includeContent));
    },

    async create(input: CreateFokeraRecordInput) {
      const id = input.id ?? ids.cuid();
      await insertFokera(executor, id, input, toIso(clock.now()));
      return reloadRequiredFokera(executor, id);
    },

    async createMany(inputs: CreateFokeraRecordInput[]) {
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
            await insertFokera(tx, id, input, now);
          }
        }
      });
      const rows = await executor.query<FokeraRow>(
        `SELECT ${FOKERA_FULL_COLUMNS}
         FROM \`Fokera\` f
         WHERE f.\`id\` IN (${buildPlaceholders(createdIds.length)})`,
        createdIds,
      );
      return orderEntitiesByIds(
        rows.map((row) => mapFokeraRow(row, true)),
        createdIds,
      );
    },

    async update(id, patch) {
      const { sql, params } = buildUpdateFokeraQuery(
        id,
        patch,
        toIso(clock.now()),
      );
      await executor.execute(sql, params);
      return reloadRequiredFokera(executor, id);
    },

    async clearBubbleReference(bubbleIds) {
      if (bubbleIds.length === 0) {
        return 0;
      }
      const result = await executor.execute(
        `UPDATE \`Fokera\`
         SET \`thoughtBubbleId\` = NULL, \`updatedAt\` = ?
         WHERE \`thoughtBubbleId\` IN (${buildPlaceholders(bubbleIds.length)})`,
        [toIso(clock.now()), ...bubbleIds],
      );
      return result.changes;
    },

    async deleteById(id) {
      await executor.execute('DELETE FROM `Fokera` WHERE `id` = ?', [id]);
    },

    async deleteByIds(targetIds) {
      if (targetIds.length === 0) {
        return 0;
      }
      const result = await executor.execute(
        `DELETE FROM \`Fokera\` WHERE \`id\` IN (${buildPlaceholders(targetIds.length)})`,
        targetIds,
      );
      return result.changes;
    },

    async deleteByElementId(elementId) {
      await executor.execute('DELETE FROM `Fokera` WHERE `elementId` = ?', [
        elementId,
      ]);
    },

    async deleteByBoard(thoughtsBoardId) {
      const result = await executor.execute(
        'DELETE FROM `Fokera` WHERE `thoughtsBoardId` = ?',
        [thoughtsBoardId],
      );
      return result.changes;
    },

    async deleteByBubbleIds(bubbleIds) {
      if (bubbleIds.length === 0) {
        return 0;
      }
      const result = await executor.execute(
        `DELETE FROM \`Fokera\` WHERE \`thoughtBubbleId\` IN (${buildPlaceholders(bubbleIds.length)})`,
        bubbleIds,
      );
      return result.changes;
    },
  };
}
