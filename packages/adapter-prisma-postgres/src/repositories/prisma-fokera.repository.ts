import type { FokeraEntity } from '@logyx/core/domain';
import type {
  CreateFokeraRecordInput,
  FokeraRepository,
  ListFokerasByWorkspaceParams,
  UpdateFokeraRecordInput,
} from '@logyx/core/ports';
import { mapFokeraEntity, toCount } from '../types/mappers.js';
import {
  createManyRows,
  deleteOne,
  updateMany,
  updateOne,
  type Prisma8ClientLike,
} from '../types/prisma8-client.js';

export const FOKERA_METADATA_FIELDS = [
  'id',
  'thoughtsBoardId',
  'elementId',
  'name',
  'positionX',
  'positionY',
  'width',
  'height',
  'color',
  'thoughtBubbleId',
  'createdAt',
  'updatedAt',
] as const;

const FOKERA_PATCH_KEYS = [
  'elementId',
  'name',
  'content',
  'positionX',
  'positionY',
  'width',
  'height',
  'color',
  'thoughtBubbleId',
] as const;

function assignDefined(
  target: Record<string, unknown>,
  source: object,
  keys: readonly string[],
): void {
  const record = source as Record<string, unknown>;
  for (const key of keys) {
    if (record[key] !== undefined) {
      target[key] = record[key];
    }
  }
}

function buildCreateFokeraPayload(
  input: CreateFokeraRecordInput,
  nowIso: string,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    thoughtsBoardId: input.thoughtsBoardId,
    elementId: input.elementId ?? null,
    name: input.name ?? null,
    content: input.content ?? null,
    positionX: input.positionX,
    positionY: input.positionY,
    width: input.width ?? 400,
    height: input.height ?? 300,
    color: input.color ?? null,
    thoughtBubbleId: input.thoughtBubbleId ?? null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  if (input.id !== undefined) {
    payload.id = input.id;
  }
  return payload;
}

function buildFokeraPatch(
  patch: UpdateFokeraRecordInput,
): Record<string, unknown> {
  const data: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  assignDefined(data, patch, FOKERA_PATCH_KEYS);
  return data;
}

export function createPrismaFokeraRepository(
  client: Prisma8ClientLike,
): FokeraRepository {
  const fokeras = (): Prisma8ClientLike['orm']['public']['Fokera'] =>
    client.orm.public.Fokera;

  return {
    async findById(id: string): Promise<FokeraEntity | null> {
      const row = await fokeras().where((f) => f.id.eq(id)).first();
      return row ? mapFokeraEntity(row) : null;
    },

    async findByIds(ids: string[]): Promise<FokeraEntity[]> {
      if (ids.length === 0) {
        return [];
      }
      const rows = (await fokeras().where((f) => f.id.in(ids)).all()) ?? [];
      return rows.map(mapFokeraEntity);
    },

    async findByElementId(elementId: string): Promise<FokeraEntity | null> {
      const row = await fokeras()
        .where((f) => f.elementId.eq(elementId))
        .first();
      return row ? mapFokeraEntity(row) : null;
    },

    async findByElementIds(elementIds: string[]): Promise<FokeraEntity[]> {
      if (elementIds.length === 0) {
        return [];
      }
      const rows =
        (await fokeras().where((f) => f.elementId.in(elementIds)).all()) ?? [];
      return rows.map(mapFokeraEntity);
    },

    async listByBoard(thoughtsBoardId: string): Promise<FokeraEntity[]> {
      const rows =
        (await fokeras()
          .where((f) => f.thoughtsBoardId.eq(thoughtsBoardId))
          .all()) ?? [];
      return rows.map(mapFokeraEntity);
    },

    async listByWorkspace(
      params: ListFokerasByWorkspaceParams,
    ): Promise<FokeraEntity[]> {
      let query = fokeras().where((f) =>
        f.thoughtsBoard.some((tb) =>
          tb.project.some((p) => p.organizationId.eq(params.organizationId)),
        ),
      );
      if (params.projectId !== undefined) {
        query = query.where((f) =>
          f.thoughtsBoard.some((tb) => tb.projectId.eq(params.projectId)),
        );
      }
      query = query.orderBy((f) => f.createdAt.desc());
      if (!params.includeContent) {
        query = query.select(...FOKERA_METADATA_FIELDS);
      }
      const rows = (await query.all()) ?? [];
      return rows.map(mapFokeraEntity);
    },

    async create(input: CreateFokeraRecordInput): Promise<FokeraEntity> {
      const row = await fokeras().create(
        buildCreateFokeraPayload(input, new Date().toISOString()),
      );
      return mapFokeraEntity(row);
    },

    async createMany(
      inputs: CreateFokeraRecordInput[],
    ): Promise<FokeraEntity[]> {
      const nowIso = new Date().toISOString();
      const payloads = inputs.map((input) =>
        buildCreateFokeraPayload(input, nowIso),
      );
      return createManyRows(fokeras(), payloads, mapFokeraEntity);
    },

    async update(
      id: string,
      patch: UpdateFokeraRecordInput,
    ): Promise<FokeraEntity> {
      const row = await updateOne(
        fokeras().where((f) => f.id.eq(id)),
        buildFokeraPatch(patch),
      );
      return mapFokeraEntity(row);
    },

    async clearBubbleReference(bubbleIds: string[]): Promise<number> {
      if (bubbleIds.length === 0) {
        return 0;
      }
      const result = await updateMany(
        fokeras().where((f) => f.thoughtBubbleId.in(bubbleIds)),
        {
          thoughtBubbleId: null,
          updatedAt: new Date().toISOString(),
        },
      );
      return toCount(result);
    },

    async deleteById(id: string): Promise<void> {
      await deleteOne(fokeras().where((f) => f.id.eq(id)));
    },

    async deleteByIds(ids: string[]): Promise<number> {
      if (ids.length === 0) {
        return 0;
      }
      const result = await fokeras().where((f) => f.id.in(ids)).deleteAll();
      return toCount(result);
    },

    async deleteByElementId(elementId: string): Promise<void> {
      await deleteOne(fokeras().where((f) => f.elementId.eq(elementId)));
    },

    async deleteByBoard(thoughtsBoardId: string): Promise<number> {
      const result = await fokeras()
        .where((f) => f.thoughtsBoardId.eq(thoughtsBoardId))
        .deleteAll();
      return toCount(result);
    },

    async deleteByBubbleIds(bubbleIds: string[]): Promise<number> {
      if (bubbleIds.length === 0) {
        return 0;
      }
      const result = await fokeras()
        .where((f) => f.thoughtBubbleId.in(bubbleIds))
        .deleteAll();
      return toCount(result);
    },
  };
}
