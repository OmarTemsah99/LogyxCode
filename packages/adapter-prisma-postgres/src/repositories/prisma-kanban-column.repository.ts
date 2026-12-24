import type { KanbanColumnEntity } from '@logyx/core/domain';
import type {
  ColumnPositionRange,
  CreateKanbanColumnInput,
  KanbanColumnRepository,
  UpdateKanbanColumnInput,
} from '@logyx/core/ports';
import {
  mapKanbanColumnEntity,
  toMaxNumber,
  toNumber,
  toString,
} from '../types/mappers.js';
import {
  deleteAndReturn,
  updateOne,
  type Prisma8ClientLike,
  type Prisma8QueryChain,
} from '../types/prisma8-client.js';

function applyPositionRange(
  query: Prisma8QueryChain,
  range: ColumnPositionRange,
): Prisma8QueryChain {
  let next = query;
  if (range.gt !== undefined) {
    next = next.where((c) => c.position.gt(range.gt));
  }
  if (range.gte !== undefined) {
    next = next.where((c) => c.position.gte(range.gte));
  }
  if (range.lt !== undefined) {
    next = next.where((c) => c.position.lt(range.lt));
  }
  if (range.lte !== undefined) {
    next = next.where((c) => c.position.lte(range.lte));
  }
  return next;
}

function buildColumnPatch(
  data: UpdateKanbanColumnInput,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  if (data.name !== undefined) {
    patch.name = data.name;
  }
  if (data.color !== undefined) {
    patch.color = data.color;
  }
  if (data.position !== undefined) {
    patch.position = data.position;
  }
  return patch;
}

export function createPrismaKanbanColumnRepository(
  client: Prisma8ClientLike,
): KanbanColumnRepository {
  const columns = (): Prisma8ClientLike['orm']['public']['KanbanColumn'] =>
    client.orm.public.KanbanColumn;

  return {
    async findById(id: string): Promise<KanbanColumnEntity | null> {
      const row = await columns().where((c) => c.id.eq(id)).first();
      return row ? mapKanbanColumnEntity(row) : null;
    },

    async listByProject(projectId: string): Promise<KanbanColumnEntity[]> {
      const rows =
        (await columns()
          .where((c) => c.projectId.eq(projectId))
          .orderBy((c) => c.position.asc())
          .all()) ?? [];
      return rows.map(mapKanbanColumnEntity);
    },

    async listAll(): Promise<KanbanColumnEntity[]> {
      const rows =
        (await columns().orderBy((c) => c.position.asc()).all()) ?? [];
      return rows.map(mapKanbanColumnEntity);
    },

    async getMaxPosition(projectId: string): Promise<number | null> {
      const result = await columns()
        .where((c) => c.projectId.eq(projectId))
        .aggregate((agg) =>
          typeof agg.max === 'function'
            ? { max: agg.max('position') }
            : { count: agg.count() },
        );
      return toMaxNumber(result, 'position');
    },

    async create(input: CreateKanbanColumnInput): Promise<KanbanColumnEntity> {
      const nowIso = new Date().toISOString();
      const payload: Record<string, unknown> = {
        name: input.name,
        projectId: input.projectId,
        position: input.position,
        color: input.color ?? null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (input.id !== undefined) {
        payload.id = input.id;
      }
      const row = await columns().create(payload);
      return mapKanbanColumnEntity(row);
    },

    async update(
      id: string,
      data: UpdateKanbanColumnInput,
    ): Promise<KanbanColumnEntity> {
      const row = await updateOne(
        columns().where((c) => c.id.eq(id)),
        buildColumnPatch(data),
      );
      return mapKanbanColumnEntity(row);
    },

    async shiftPositions(
      projectId: string,
      range: ColumnPositionRange,
      delta: 1 | -1,
    ): Promise<void> {
      const filtered = applyPositionRange(
        columns().where((c) => c.projectId.eq(projectId)),
        range,
      );
      const ordered = filtered.orderBy((c) =>
        delta > 0 ? c.position.desc() : c.position.asc(),
      );
      const rows = (await ordered.all()) ?? [];
      const nowIso = new Date().toISOString();
      for (const row of rows) {
        await updateOne(
          columns().where((c) => c.id.eq(toString(row.id))),
          {
            position: toNumber(row.position, 0) + delta,
            updatedAt: nowIso,
          },
        );
      }
    },

    async delete(id: string): Promise<boolean> {
      const deleted = await deleteAndReturn(
        columns().where((c) => c.id.eq(id)),
        columns().where((c) => c.id.eq(id)),
      );
      return deleted !== null;
    },
  };
}
