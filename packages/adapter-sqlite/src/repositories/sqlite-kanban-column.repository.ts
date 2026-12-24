import type { KanbanColumnEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  ColumnPositionRange,
  CreateKanbanColumnInput,
  IdGeneratorPort,
  KanbanColumnRepository,
  UpdateKanbanColumnInput,
} from '@logyx/core/ports';
import type { SqliteExecutor, SqliteParam } from '../executor/sqlite-executor.js';
import { appendPatchField, parseDate, toIso } from './row-mappers.js';

interface KanbanColumnRow {
  id: string;
  name: string;
  projectId: string;
  position: number;
  color: string | null;
  createdAt: string;
  updatedAt: string;
}

const COLUMN_SELECT =
  '"id", "name", "projectId", "position", "color", "createdAt", "updatedAt"';

function mapColumnRow(row: KanbanColumnRow): KanbanColumnEntity {
  return {
    id: row.id,
    name: row.name,
    projectId: row.projectId,
    position: Number(row.position),
    color: row.color,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

function buildColumnUpdateSql(
  id: string,
  data: UpdateKanbanColumnInput,
  updatedAt: string,
): { sql: string; params: SqliteParam[] } {
  const assignments: string[] = [];
  const params: SqliteParam[] = [];

  appendPatchField(assignments, params, 'name', data.name);
  appendPatchField(assignments, params, 'color', data.color);
  appendPatchField(assignments, params, 'position', data.position);
  assignments.push('"updatedAt" = ?');
  params.push(updatedAt, id);

  return {
    sql: `UPDATE "KanbanColumn" SET ${assignments.join(', ')} WHERE "id" = ?`,
    params,
  };
}

function appendRangeConditions(
  conditions: string[],
  params: SqliteParam[],
  range: ColumnPositionRange,
): void {
  if (range.gt !== undefined) {
    conditions.push('"position" > ?');
    params.push(range.gt);
  }
  if (range.gte !== undefined) {
    conditions.push('"position" >= ?');
    params.push(range.gte);
  }
  if (range.lt !== undefined) {
    conditions.push('"position" < ?');
    params.push(range.lt);
  }
  if (range.lte !== undefined) {
    conditions.push('"position" <= ?');
    params.push(range.lte);
  }
}

export function createSqliteKanbanColumnRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): KanbanColumnRepository {
  const findById = async (id: string): Promise<KanbanColumnEntity | null> => {
    const rows = await executor.query<KanbanColumnRow>(
      `SELECT ${COLUMN_SELECT} FROM "KanbanColumn" WHERE "id" = ? LIMIT 1`,
      [id],
    );
    return rows[0] ? mapColumnRow(rows[0]) : null;
  };

  return {
    findById,

    async listByProject(projectId: string): Promise<KanbanColumnEntity[]> {
      const rows = await executor.query<KanbanColumnRow>(
        `SELECT ${COLUMN_SELECT}
         FROM "KanbanColumn"
         WHERE "projectId" = ?
         ORDER BY "position" ASC, "rowid" ASC`,
        [projectId],
      );
      return rows.map(mapColumnRow);
    },

    async listAll(): Promise<KanbanColumnEntity[]> {
      const rows = await executor.query<KanbanColumnRow>(
        `SELECT ${COLUMN_SELECT}
         FROM "KanbanColumn"
         ORDER BY "projectId" ASC, "position" ASC, "rowid" ASC`,
      );
      return rows.map(mapColumnRow);
    },

    async getMaxPosition(projectId: string): Promise<number | null> {
      const rows = await executor.query<{ maxPos: number | null }>(
        'SELECT MAX("position") AS "maxPos" FROM "KanbanColumn" WHERE "projectId" = ?',
        [projectId],
      );
      const maxPos = rows[0]?.maxPos;
      return maxPos === null || maxPos === undefined ? null : Number(maxPos);
    },

    async create(input: CreateKanbanColumnInput): Promise<KanbanColumnEntity> {
      const id = input.id ?? ids.cuid();
      const now = clock.now();
      const nowIso = toIso(now);
      const color = input.color ?? null;

      await executor.execute(
        `INSERT INTO "KanbanColumn" (${COLUMN_SELECT}) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, input.name, input.projectId, input.position, color, nowIso, nowIso],
      );

      return {
        id,
        name: input.name,
        projectId: input.projectId,
        position: input.position,
        color,
        createdAt: now,
        updatedAt: now,
      };
    },

    async update(
      id: string,
      data: UpdateKanbanColumnInput,
    ): Promise<KanbanColumnEntity> {
      const { sql, params } = buildColumnUpdateSql(id, data, toIso(clock.now()));
      const result = await executor.execute(sql, params);
      if (result.changes === 0) {
        throw new Error(`KanbanColumn ${id} not found`);
      }
      const updated = await findById(id);
      if (!updated) {
        throw new Error(`KanbanColumn ${id} not found`);
      }
      return updated;
    },

    async shiftPositions(
      projectId: string,
      range: ColumnPositionRange,
      delta: 1 | -1,
    ): Promise<void> {
      const conditions: string[] = ['"projectId" = ?'];
      const params: SqliteParam[] = [delta, toIso(clock.now()), projectId];
      appendRangeConditions(conditions, params, range);

      await executor.execute(
        `UPDATE "KanbanColumn"
         SET "position" = "position" + ?, "updatedAt" = ?
         WHERE ${conditions.join(' AND ')}`,
        params,
      );
    },

    async delete(id: string): Promise<boolean> {
      const result = await executor.execute(
        'DELETE FROM "KanbanColumn" WHERE "id" = ?',
        [id],
      );
      return result.changes > 0;
    },
  };
}
