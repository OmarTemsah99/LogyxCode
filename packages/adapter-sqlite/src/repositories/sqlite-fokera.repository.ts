import type { FokeraEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateFokeraRecordInput,
  FokeraRepository,
  IdGeneratorPort,
  ListFokerasByWorkspaceParams,
  UpdateFokeraRecordInput,
} from '@logyx/core/ports';
import type { SqliteExecutor, SqliteParam } from '../executor/sqlite-executor.js';
import {
  appendPatchField,
  buildPlaceholders,
  parseDate,
  parseJson,
  stringifyJson,
  toIso,
} from './row-mappers.js';

interface FokeraRow {
  id: string;
  thoughtsBoardId: string;
  elementId: string | null;
  name: string | null;
  content?: string | null;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  color: string | null;
  thoughtBubbleId: string | null;
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_FOKERA_WIDTH = 400;
const DEFAULT_FOKERA_HEIGHT = 300;

const FOKERA_META_COLUMNS = `
  f."id", f."thoughtsBoardId", f."elementId", f."name",
  f."positionX", f."positionY", f."width", f."height",
  f."color", f."thoughtBubbleId", f."createdAt", f."updatedAt"
`;

const FOKERA_FULL_COLUMNS = `
  f."id", f."thoughtsBoardId", f."elementId", f."name", f."content",
  f."positionX", f."positionY", f."width", f."height",
  f."color", f."thoughtBubbleId", f."createdAt", f."updatedAt"
`;

function mapFokeraRow(row: FokeraRow, includeContent: boolean): FokeraEntity {
  const base: FokeraEntity = {
    id: row.id,
    thoughtsBoardId: row.thoughtsBoardId,
    elementId: row.elementId,
    name: row.name,
    positionX: Number(row.positionX),
    positionY: Number(row.positionY),
    width: Number(row.width),
    height: Number(row.height),
    color: row.color,
    thoughtBubbleId: row.thoughtBubbleId,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };

  if (!includeContent) {
    return base;
  }

  return {
    ...base,
    content: parseJson(row.content),
  };
}

function buildFokeraUpdateSql(
  id: string,
  patch: UpdateFokeraRecordInput,
  updatedAt: string,
): { sql: string; params: SqliteParam[] } {
  const assignments: string[] = [];
  const params: SqliteParam[] = [];

  appendPatchField(assignments, params, 'elementId', patch.elementId);
  appendPatchField(assignments, params, 'name', patch.name);
  if (patch.content !== undefined) {
    assignments.push('"content" = ?');
    params.push(stringifyJson(patch.content));
  }
  appendPatchField(assignments, params, 'positionX', patch.positionX);
  appendPatchField(assignments, params, 'positionY', patch.positionY);
  appendPatchField(assignments, params, 'width', patch.width);
  appendPatchField(assignments, params, 'height', patch.height);
  appendPatchField(assignments, params, 'color', patch.color);
  appendPatchField(assignments, params, 'thoughtBubbleId', patch.thoughtBubbleId);
  assignments.push('"updatedAt" = ?');
  params.push(updatedAt);
  params.push(id);

  return {
    sql: `UPDATE "Fokera" SET ${assignments.join(', ')} WHERE "id" = ?`,
    params,
  };
}

async function insertFokera(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
  input: CreateFokeraRecordInput,
): Promise<FokeraEntity> {
  const id = input.id ?? ids.cuid();
  const nowDate = clock.now();
  const nowIso = toIso(nowDate);
  const elementId = input.elementId ?? null;
  const name = input.name ?? null;
  const width = input.width ?? DEFAULT_FOKERA_WIDTH;
  const height = input.height ?? DEFAULT_FOKERA_HEIGHT;
  const color = input.color ?? null;
  const thoughtBubbleId = input.thoughtBubbleId ?? null;

  await executor.execute(
    `INSERT INTO "Fokera" (
       "id", "thoughtsBoardId", "elementId", "name", "content",
       "positionX", "positionY", "width", "height", "color",
       "thoughtBubbleId", "createdAt", "updatedAt"
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.thoughtsBoardId,
      elementId,
      name,
      stringifyJson(input.content),
      input.positionX,
      input.positionY,
      width,
      height,
      color,
      thoughtBubbleId,
      nowIso,
      nowIso,
    ],
  );

  return {
    id,
    thoughtsBoardId: input.thoughtsBoardId,
    elementId,
    name,
    content: input.content ?? null,
    positionX: input.positionX,
    positionY: input.positionY,
    width,
    height,
    color,
    thoughtBubbleId,
    createdAt: nowDate,
    updatedAt: nowDate,
  };
}

async function listFokerasByWorkspace(
  executor: SqliteExecutor,
  params: ListFokerasByWorkspaceParams,
): Promise<FokeraEntity[]> {
  const includeContent = Boolean(params.includeContent);
  const columns = includeContent ? FOKERA_FULL_COLUMNS : FOKERA_META_COLUMNS;
  const sqlParams: SqliteParam[] = [params.organizationId];
  let whereClause = 'p."organizationId" = ?';

  if (params.projectId !== undefined) {
    whereClause += ' AND b."projectId" = ?';
    sqlParams.push(params.projectId);
  }

  const rows = await executor.query<FokeraRow>(
    `SELECT ${columns}
     FROM "Fokera" f
     INNER JOIN "ThoughtsBoard" b ON b."id" = f."thoughtsBoardId"
     INNER JOIN "Project" p ON p."id" = b."projectId"
     WHERE ${whereClause}
     ORDER BY f."createdAt" DESC, f."rowid" DESC`,
    sqlParams,
  );
  return rows.map((row) => mapFokeraRow(row, includeContent));
}

export function createSqliteFokeraRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): FokeraRepository {
  const findById = async (id: string): Promise<FokeraEntity | null> => {
    const rows = await executor.query<FokeraRow>(
      `SELECT ${FOKERA_FULL_COLUMNS} FROM "Fokera" f WHERE f."id" = ? LIMIT 1`,
      [id],
    );
    return rows[0] ? mapFokeraRow(rows[0], true) : null;
  };

  return {
    findById,

    async findByIds(targetIds: string[]): Promise<FokeraEntity[]> {
      if (targetIds.length === 0) {
        return [];
      }
      const placeholders = buildPlaceholders(targetIds.length);
      const rows = await executor.query<FokeraRow>(
        `SELECT ${FOKERA_FULL_COLUMNS} FROM "Fokera" f WHERE f."id" IN (${placeholders})`,
        targetIds,
      );
      return rows.map((row) => mapFokeraRow(row, true));
    },

    async findByElementId(elementId: string): Promise<FokeraEntity | null> {
      const rows = await executor.query<FokeraRow>(
        `SELECT ${FOKERA_FULL_COLUMNS} FROM "Fokera" f WHERE f."elementId" = ? LIMIT 1`,
        [elementId],
      );
      return rows[0] ? mapFokeraRow(rows[0], true) : null;
    },

    async findByElementIds(elementIds: string[]): Promise<FokeraEntity[]> {
      if (elementIds.length === 0) {
        return [];
      }
      const placeholders = buildPlaceholders(elementIds.length);
      const rows = await executor.query<FokeraRow>(
        `SELECT ${FOKERA_FULL_COLUMNS} FROM "Fokera" f WHERE f."elementId" IN (${placeholders})`,
        elementIds,
      );
      return rows.map((row) => mapFokeraRow(row, true));
    },

    async listByBoard(thoughtsBoardId: string): Promise<FokeraEntity[]> {
      const rows = await executor.query<FokeraRow>(
        `SELECT ${FOKERA_FULL_COLUMNS}
         FROM "Fokera" f
         WHERE f."thoughtsBoardId" = ?
         ORDER BY f."createdAt" ASC, f."rowid" ASC`,
        [thoughtsBoardId],
      );
      return rows.map((row) => mapFokeraRow(row, true));
    },

    listByWorkspace: (params: ListFokerasByWorkspaceParams): Promise<FokeraEntity[]> =>
      listFokerasByWorkspace(executor, params),

    create: (input: CreateFokeraRecordInput): Promise<FokeraEntity> =>
      insertFokera(executor, clock, ids, input),

    async createMany(inputs: CreateFokeraRecordInput[]): Promise<FokeraEntity[]> {
      if (inputs.length === 0) {
        return [];
      }
      return executor.transaction(async (tx) => {
        const created: FokeraEntity[] = [];
        for (const input of inputs) {
          created.push(await insertFokera(tx, clock, ids, input));
        }
        return created;
      });
    },

    async update(id: string, patch: UpdateFokeraRecordInput): Promise<FokeraEntity> {
      const { sql, params } = buildFokeraUpdateSql(id, patch, toIso(clock.now()));
      const result = await executor.execute(sql, params);
      if (result.changes === 0) {
        throw new Error(`Fokera ${id} not found`);
      }
      const updated = await findById(id);
      if (!updated) {
        throw new Error(`Fokera ${id} not found`);
      }
      return updated;
    },

    async clearBubbleReference(bubbleIds: string[]): Promise<number> {
      if (bubbleIds.length === 0) {
        return 0;
      }
      const placeholders = buildPlaceholders(bubbleIds.length);
      const result = await executor.execute(
        `UPDATE "Fokera" SET "thoughtBubbleId" = NULL, "updatedAt" = ? WHERE "thoughtBubbleId" IN (${placeholders})`,
        [toIso(clock.now()), ...bubbleIds],
      );
      return result.changes;
    },

    async deleteById(id: string): Promise<void> {
      await executor.execute('DELETE FROM "Fokera" WHERE "id" = ?', [id]);
    },

    async deleteByIds(targetIds: string[]): Promise<number> {
      if (targetIds.length === 0) {
        return 0;
      }
      const placeholders = buildPlaceholders(targetIds.length);
      const result = await executor.execute(
        `DELETE FROM "Fokera" WHERE "id" IN (${placeholders})`,
        targetIds,
      );
      return result.changes;
    },

    async deleteByElementId(elementId: string): Promise<void> {
      await executor.execute('DELETE FROM "Fokera" WHERE "elementId" = ?', [
        elementId,
      ]);
    },

    async deleteByBoard(thoughtsBoardId: string): Promise<number> {
      const result = await executor.execute(
        'DELETE FROM "Fokera" WHERE "thoughtsBoardId" = ?',
        [thoughtsBoardId],
      );
      return result.changes;
    },

    async deleteByBubbleIds(bubbleIds: string[]): Promise<number> {
      if (bubbleIds.length === 0) {
        return 0;
      }
      const placeholders = buildPlaceholders(bubbleIds.length);
      const result = await executor.execute(
        `DELETE FROM "Fokera" WHERE "thoughtBubbleId" IN (${placeholders})`,
        bubbleIds,
      );
      return result.changes;
    },
  };
}
