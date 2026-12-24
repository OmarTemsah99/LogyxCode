import type { ThoughtBubbleEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateThoughtBubbleRecordInput,
  IdGeneratorPort,
  ThoughtBubbleRepository,
  UpdateThoughtBubbleRecordInput,
} from '@logyx/core/ports';
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  appendPatchField,
  buildPlaceholders,
  orderEntitiesByIds,
  parseDate,
  toIso,
  type MysqlDateValue,
} from './row-mappers.js';

interface ThoughtBubbleRow {
  id: string;
  thoughtsBoardId: string;
  label: string | null;
  color: string | null;
  positionX: number | string;
  positionY: number | string;
  width: number | string;
  height: number | string;
  thoughtBubbleId: string | null;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
}

const DEFAULT_BUBBLE_WIDTH = 600;
const DEFAULT_BUBBLE_HEIGHT = 500;

const THOUGHT_BUBBLE_COLUMNS = `
  \`id\`, \`thoughtsBoardId\`, \`label\`, \`color\`, \`positionX\`, \`positionY\`,
  \`width\`, \`height\`, \`thoughtBubbleId\`, \`createdAt\`, \`updatedAt\`
`;

function mapThoughtBubbleRow(row: ThoughtBubbleRow): ThoughtBubbleEntity {
  return {
    id: row.id,
    thoughtsBoardId: row.thoughtsBoardId,
    label: row.label ?? null,
    color: row.color ?? null,
    positionX: Number(row.positionX),
    positionY: Number(row.positionY),
    width: Number(row.width),
    height: Number(row.height),
    thoughtBubbleId: row.thoughtBubbleId ?? null,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

async function insertThoughtBubble(
  executor: MysqlExecutor,
  id: string,
  input: CreateThoughtBubbleRecordInput,
  now: string,
): Promise<void> {
  await executor.execute(
    `INSERT INTO \`ThoughtBubble\` (
       \`id\`, \`thoughtsBoardId\`, \`label\`, \`color\`, \`positionX\`, \`positionY\`,
       \`width\`, \`height\`, \`thoughtBubbleId\`, \`createdAt\`, \`updatedAt\`
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.thoughtsBoardId,
      input.label ?? null,
      input.color ?? null,
      input.positionX,
      input.positionY,
      input.width ?? DEFAULT_BUBBLE_WIDTH,
      input.height ?? DEFAULT_BUBBLE_HEIGHT,
      input.thoughtBubbleId ?? null,
      now,
      now,
    ],
  );
}

async function findBubbleById(
  executor: MysqlExecutor,
  id: string,
): Promise<ThoughtBubbleEntity | null> {
  const rows = await executor.query<ThoughtBubbleRow>(
    `SELECT ${THOUGHT_BUBBLE_COLUMNS}
     FROM \`ThoughtBubble\`
     WHERE \`id\` = ?
     LIMIT 1`,
    [id],
  );
  return rows[0] ? mapThoughtBubbleRow(rows[0]) : null;
}

async function reloadRequiredBubble(
  executor: MysqlExecutor,
  id: string,
): Promise<ThoughtBubbleEntity> {
  const bubble = await findBubbleById(executor, id);
  if (!bubble) {
    throw new Error(`ThoughtBubble ${id} not found`);
  }
  return bubble;
}

function buildUpdateBubbleQuery(
  id: string,
  patch: UpdateThoughtBubbleRecordInput,
  updatedAt: string,
): { sql: string; params: MysqlParam[] } {
  const assignments: string[] = [];
  const params: MysqlParam[] = [];

  appendPatchField(assignments, params, 'label', patch.label);
  appendPatchField(assignments, params, 'color', patch.color);
  appendPatchField(assignments, params, 'positionX', patch.positionX);
  appendPatchField(assignments, params, 'positionY', patch.positionY);
  appendPatchField(assignments, params, 'width', patch.width);
  appendPatchField(assignments, params, 'height', patch.height);
  appendPatchField(assignments, params, 'thoughtBubbleId', patch.thoughtBubbleId);
  assignments.push('`updatedAt` = ?');
  params.push(updatedAt, id);

  return {
    sql: `UPDATE \`ThoughtBubble\` SET ${assignments.join(', ')} WHERE \`id\` = ?`,
    params,
  };
}

export function createMysqlThoughtBubbleRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): ThoughtBubbleRepository {
  return {
    findById: (id) => findBubbleById(executor, id),

    async findByIds(targetIds) {
      if (targetIds.length === 0) {
        return [];
      }
      const rows = await executor.query<ThoughtBubbleRow>(
        `SELECT ${THOUGHT_BUBBLE_COLUMNS}
         FROM \`ThoughtBubble\`
         WHERE \`id\` IN (${buildPlaceholders(targetIds.length)})`,
        targetIds,
      );
      return rows.map(mapThoughtBubbleRow);
    },

    async listByBoard(thoughtsBoardId) {
      const rows = await executor.query<ThoughtBubbleRow>(
        `SELECT ${THOUGHT_BUBBLE_COLUMNS}
         FROM \`ThoughtBubble\`
         WHERE \`thoughtsBoardId\` = ?
         ORDER BY \`createdAt\` ASC, \`id\` ASC`,
        [thoughtsBoardId],
      );
      return rows.map(mapThoughtBubbleRow);
    },

    async create(input: CreateThoughtBubbleRecordInput) {
      const id = input.id ?? ids.cuid();
      await insertThoughtBubble(executor, id, input, toIso(clock.now()));
      return reloadRequiredBubble(executor, id);
    },

    async createMany(inputs: CreateThoughtBubbleRecordInput[]) {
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
            await insertThoughtBubble(tx, id, input, now);
          }
        }
      });
      const rows = await executor.query<ThoughtBubbleRow>(
        `SELECT ${THOUGHT_BUBBLE_COLUMNS}
         FROM \`ThoughtBubble\`
         WHERE \`id\` IN (${buildPlaceholders(createdIds.length)})`,
        createdIds,
      );
      return orderEntitiesByIds(rows.map(mapThoughtBubbleRow), createdIds);
    },

    async update(id, patch) {
      const { sql, params } = buildUpdateBubbleQuery(
        id,
        patch,
        toIso(clock.now()),
      );
      await executor.execute(sql, params);
      return reloadRequiredBubble(executor, id);
    },

    async clearParentReference(parentIds) {
      if (parentIds.length === 0) {
        return 0;
      }
      const result = await executor.execute(
        `UPDATE \`ThoughtBubble\`
         SET \`thoughtBubbleId\` = NULL, \`updatedAt\` = ?
         WHERE \`thoughtBubbleId\` IN (${buildPlaceholders(parentIds.length)})`,
        [toIso(clock.now()), ...parentIds],
      );
      return result.changes;
    },

    async deleteById(id) {
      await executor.execute('DELETE FROM `ThoughtBubble` WHERE `id` = ?', [id]);
    },

    async deleteByIds(targetIds) {
      if (targetIds.length === 0) {
        return 0;
      }
      const result = await executor.execute(
        `DELETE FROM \`ThoughtBubble\` WHERE \`id\` IN (${buildPlaceholders(targetIds.length)})`,
        targetIds,
      );
      return result.changes;
    },

    async deleteByBoard(thoughtsBoardId) {
      const result = await executor.execute(
        'DELETE FROM `ThoughtBubble` WHERE `thoughtsBoardId` = ?',
        [thoughtsBoardId],
      );
      return result.changes;
    },
  };
}
