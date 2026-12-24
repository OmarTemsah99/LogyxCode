import type { ThoughtBubbleEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateThoughtBubbleRecordInput,
  IdGeneratorPort,
  ThoughtBubbleRepository,
  UpdateThoughtBubbleRecordInput,
} from '@logyx/core/ports';
import type { SqliteExecutor, SqliteParam } from '../executor/sqlite-executor.js';
import {
  appendPatchField,
  buildPlaceholders,
  parseDate,
  toIso,
} from './row-mappers.js';

interface ThoughtBubbleRow {
  id: string;
  thoughtsBoardId: string;
  label: string | null;
  color: string | null;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  thoughtBubbleId: string | null;
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_BUBBLE_WIDTH = 600;
const DEFAULT_BUBBLE_HEIGHT = 500;

const THOUGHT_BUBBLE_SELECT = `
  SELECT
    "id", "thoughtsBoardId", "label", "color", "positionX", "positionY",
    "width", "height", "thoughtBubbleId", "createdAt", "updatedAt"
  FROM "ThoughtBubble"
`;

function mapThoughtBubbleRow(row: ThoughtBubbleRow): ThoughtBubbleEntity {
  return {
    id: row.id,
    thoughtsBoardId: row.thoughtsBoardId,
    label: row.label,
    color: row.color,
    positionX: Number(row.positionX),
    positionY: Number(row.positionY),
    width: Number(row.width),
    height: Number(row.height),
    thoughtBubbleId: row.thoughtBubbleId,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

function buildThoughtBubbleUpdateSql(
  id: string,
  patch: UpdateThoughtBubbleRecordInput,
  updatedAt: string,
): { sql: string; params: SqliteParam[] } {
  const assignments: string[] = [];
  const params: SqliteParam[] = [];

  appendPatchField(assignments, params, 'label', patch.label);
  appendPatchField(assignments, params, 'color', patch.color);
  appendPatchField(assignments, params, 'positionX', patch.positionX);
  appendPatchField(assignments, params, 'positionY', patch.positionY);
  appendPatchField(assignments, params, 'width', patch.width);
  appendPatchField(assignments, params, 'height', patch.height);
  appendPatchField(assignments, params, 'thoughtBubbleId', patch.thoughtBubbleId);
  assignments.push('"updatedAt" = ?');
  params.push(updatedAt);
  params.push(id);

  return {
    sql: `UPDATE "ThoughtBubble" SET ${assignments.join(', ')} WHERE "id" = ?`,
    params,
  };
}

async function insertThoughtBubble(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
  input: CreateThoughtBubbleRecordInput,
): Promise<ThoughtBubbleEntity> {
  const id = input.id ?? ids.cuid();
  const nowDate = clock.now();
  const nowIso = toIso(nowDate);
  const label = input.label ?? null;
  const color = input.color ?? null;
  const width = input.width ?? DEFAULT_BUBBLE_WIDTH;
  const height = input.height ?? DEFAULT_BUBBLE_HEIGHT;
  const thoughtBubbleId = input.thoughtBubbleId ?? null;

  await executor.execute(
    `INSERT INTO "ThoughtBubble" (
       "id", "thoughtsBoardId", "label", "color", "positionX", "positionY",
       "width", "height", "thoughtBubbleId", "createdAt", "updatedAt"
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.thoughtsBoardId,
      label,
      color,
      input.positionX,
      input.positionY,
      width,
      height,
      thoughtBubbleId,
      nowIso,
      nowIso,
    ],
  );

  return {
    id,
    thoughtsBoardId: input.thoughtsBoardId,
    label,
    color,
    positionX: input.positionX,
    positionY: input.positionY,
    width,
    height,
    thoughtBubbleId,
    createdAt: nowDate,
    updatedAt: nowDate,
  };
}

export function createSqliteThoughtBubbleRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): ThoughtBubbleRepository {
  const findById = async (id: string): Promise<ThoughtBubbleEntity | null> => {
    const rows = await executor.query<ThoughtBubbleRow>(
      `${THOUGHT_BUBBLE_SELECT} WHERE "id" = ? LIMIT 1`,
      [id],
    );
    return rows[0] ? mapThoughtBubbleRow(rows[0]) : null;
  };

  return {
    findById,

    async findByIds(targetIds: string[]): Promise<ThoughtBubbleEntity[]> {
      if (targetIds.length === 0) {
        return [];
      }
      const placeholders = buildPlaceholders(targetIds.length);
      const rows = await executor.query<ThoughtBubbleRow>(
        `${THOUGHT_BUBBLE_SELECT} WHERE "id" IN (${placeholders})`,
        targetIds,
      );
      return rows.map(mapThoughtBubbleRow);
    },

    async listByBoard(thoughtsBoardId: string): Promise<ThoughtBubbleEntity[]> {
      const rows = await executor.query<ThoughtBubbleRow>(
        `${THOUGHT_BUBBLE_SELECT} WHERE "thoughtsBoardId" = ? ORDER BY "createdAt" ASC, "rowid" ASC`,
        [thoughtsBoardId],
      );
      return rows.map(mapThoughtBubbleRow);
    },

    create: (input: CreateThoughtBubbleRecordInput): Promise<ThoughtBubbleEntity> =>
      insertThoughtBubble(executor, clock, ids, input),

    async createMany(
      inputs: CreateThoughtBubbleRecordInput[],
    ): Promise<ThoughtBubbleEntity[]> {
      if (inputs.length === 0) {
        return [];
      }
      return executor.transaction(async (tx) => {
        const created: ThoughtBubbleEntity[] = [];
        for (const input of inputs) {
          created.push(await insertThoughtBubble(tx, clock, ids, input));
        }
        return created;
      });
    },

    async update(
      id: string,
      patch: UpdateThoughtBubbleRecordInput,
    ): Promise<ThoughtBubbleEntity> {
      const { sql, params } = buildThoughtBubbleUpdateSql(
        id,
        patch,
        toIso(clock.now()),
      );
      const result = await executor.execute(sql, params);
      if (result.changes === 0) {
        throw new Error(`ThoughtBubble ${id} not found`);
      }
      const updated = await findById(id);
      if (!updated) {
        throw new Error(`ThoughtBubble ${id} not found`);
      }
      return updated;
    },

    async clearParentReference(parentIds: string[]): Promise<number> {
      if (parentIds.length === 0) {
        return 0;
      }
      const placeholders = buildPlaceholders(parentIds.length);
      const result = await executor.execute(
        `UPDATE "ThoughtBubble" SET "thoughtBubbleId" = NULL, "updatedAt" = ? WHERE "thoughtBubbleId" IN (${placeholders})`,
        [toIso(clock.now()), ...parentIds],
      );
      return result.changes;
    },

    async deleteById(id: string): Promise<void> {
      await executor.execute('DELETE FROM "ThoughtBubble" WHERE "id" = ?', [id]);
    },

    async deleteByIds(targetIds: string[]): Promise<number> {
      if (targetIds.length === 0) {
        return 0;
      }
      const placeholders = buildPlaceholders(targetIds.length);
      const result = await executor.execute(
        `DELETE FROM "ThoughtBubble" WHERE "id" IN (${placeholders})`,
        targetIds,
      );
      return result.changes;
    },

    async deleteByBoard(thoughtsBoardId: string): Promise<number> {
      const result = await executor.execute(
        'DELETE FROM "ThoughtBubble" WHERE "thoughtsBoardId" = ?',
        [thoughtsBoardId],
      );
      return result.changes;
    },
  };
}
