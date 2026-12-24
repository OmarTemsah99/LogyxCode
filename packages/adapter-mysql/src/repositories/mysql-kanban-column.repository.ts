import type { KanbanColumnEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  ColumnPositionRange,
  CreateKanbanColumnInput,
  IdGeneratorPort,
  KanbanColumnRepository,
  UpdateKanbanColumnInput,
} from '@logyx/core/ports';
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  appendPatchField,
  mapKanbanColumnRow,
  mysqlDateTimeSelect,
  toMysqlDateTime,
  type KanbanColumnRow,
} from './row-mappers.js';

const KANBAN_COLUMN_SELECT = `
  \`id\`, \`name\`, \`projectId\`, \`position\`, \`color\`,
  ${mysqlDateTimeSelect('`createdAt`', 'createdAt')},
  ${mysqlDateTimeSelect('`updatedAt`', 'updatedAt')}
`;

async function findColumnById(
  executor: MysqlExecutor,
  id: string,
): Promise<KanbanColumnEntity | null> {
  const rows = await executor.query<KanbanColumnRow>(
    `SELECT ${KANBAN_COLUMN_SELECT}
     FROM \`KanbanColumn\`
     WHERE \`id\` = ?
     LIMIT 1`,
    [id],
  );
  return rows[0] ? mapKanbanColumnRow(rows[0]) : null;
}

async function reloadRequiredColumn(
  executor: MysqlExecutor,
  id: string,
): Promise<KanbanColumnEntity> {
  const column = await findColumnById(executor, id);
  if (!column) {
    throw new Error(`KanbanColumn ${id} not found`);
  }
  return column;
}

function buildUpdateColumnQuery(
  id: string,
  patch: UpdateKanbanColumnInput,
  updatedAt: string,
): { sql: string; params: MysqlParam[] } {
  const assignments: string[] = [];
  const params: MysqlParam[] = [];

  appendPatchField(assignments, params, 'name', patch.name);
  appendPatchField(assignments, params, 'color', patch.color);
  appendPatchField(assignments, params, 'position', patch.position);
  assignments.push('`updatedAt` = ?');
  params.push(updatedAt, id);

  return {
    sql: `UPDATE \`KanbanColumn\` SET ${assignments.join(', ')} WHERE \`id\` = ?`,
    params,
  };
}

function appendRangeCondition(
  conditions: string[],
  params: MysqlParam[],
  operator: '>' | '>=' | '<' | '<=',
  value: number | undefined,
): void {
  if (value === undefined) {
    return;
  }
  conditions.push(`\`position\` ${operator} ?`);
  params.push(value);
}

function buildShiftConditions(
  projectId: string,
  range: ColumnPositionRange,
): { where: string; params: MysqlParam[] } {
  const conditions = ['`projectId` = ?'];
  const params: MysqlParam[] = [projectId];
  appendRangeCondition(conditions, params, '>', range.gt);
  appendRangeCondition(conditions, params, '>=', range.gte);
  appendRangeCondition(conditions, params, '<', range.lt);
  appendRangeCondition(conditions, params, '<=', range.lte);
  return { where: conditions.join(' AND '), params };
}

export function createMysqlKanbanColumnRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): KanbanColumnRepository {
  return {
    findById: (id) => findColumnById(executor, id),

    async listByProject(projectId) {
      const rows = await executor.query<KanbanColumnRow>(
        `SELECT ${KANBAN_COLUMN_SELECT}
         FROM \`KanbanColumn\`
         WHERE \`projectId\` = ?
         ORDER BY \`position\` ASC, \`id\` ASC`,
        [projectId],
      );
      return rows.map(mapKanbanColumnRow);
    },

    async listAll() {
      const rows = await executor.query<KanbanColumnRow>(
        `SELECT ${KANBAN_COLUMN_SELECT}
         FROM \`KanbanColumn\`
         ORDER BY \`projectId\` ASC, \`position\` ASC, \`id\` ASC`,
      );
      return rows.map(mapKanbanColumnRow);
    },

    async getMaxPosition(projectId) {
      const rows = await executor.query<{ maxPos: number | string | null }>(
        'SELECT MAX(`position`) AS `maxPos` FROM `KanbanColumn` WHERE `projectId` = ?',
        [projectId],
      );
      const raw = rows[0]?.maxPos;
      if (raw === null || raw === undefined) {
        return null;
      }
      return Number(raw);
    },

    async create(input: CreateKanbanColumnInput) {
      const id = input.id ?? ids.cuid();
      const now = toMysqlDateTime(clock.now());
      await executor.execute(
        `INSERT INTO \`KanbanColumn\` (
           \`id\`, \`name\`, \`projectId\`, \`position\`, \`color\`, \`createdAt\`, \`updatedAt\`
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, input.name, input.projectId, input.position, input.color ?? null, now, now],
      );
      return reloadRequiredColumn(executor, id);
    },

    async update(id, data) {
      const { sql, params } = buildUpdateColumnQuery(
        id,
        data,
        toMysqlDateTime(clock.now()),
      );
      await executor.execute(sql, params);
      return reloadRequiredColumn(executor, id);
    },

    async shiftPositions(projectId, range, delta) {
      const { where, params } = buildShiftConditions(projectId, range);
      const updatedAt = toMysqlDateTime(clock.now());
      await executor.execute(
        `UPDATE \`KanbanColumn\`
         SET \`position\` = \`position\` + ?, \`updatedAt\` = ?
         WHERE ${where}`,
        [delta, updatedAt, ...params],
      );
    },

    async delete(id) {
      const result = await executor.execute(
        'DELETE FROM `KanbanColumn` WHERE `id` = ?',
        [id],
      );
      return result.changes > 0;
    },
  };
}
