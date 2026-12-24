import type { ThoughtBubbleEntity } from '@logyx/core/domain';
import type {
  CreateThoughtBubbleRecordInput,
  ThoughtBubbleRepository,
  UpdateThoughtBubbleRecordInput,
} from '@logyx/core/ports';
import { mapThoughtBubbleEntity, toCount } from '../types/mappers.js';
import {
  createManyRows,
  deleteOne,
  updateMany,
  updateOne,
  type Prisma8ClientLike,
} from '../types/prisma8-client.js';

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

const THOUGHT_BUBBLE_PATCH_KEYS = [
  'label',
  'color',
  'positionX',
  'positionY',
  'width',
  'height',
  'thoughtBubbleId',
] as const;

function buildCreateThoughtBubblePayload(
  input: CreateThoughtBubbleRecordInput,
  nowIso: string,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    thoughtsBoardId: input.thoughtsBoardId,
    label: input.label ?? null,
    color: input.color ?? null,
    positionX: input.positionX,
    positionY: input.positionY,
    width: input.width ?? 600,
    height: input.height ?? 500,
    thoughtBubbleId: input.thoughtBubbleId ?? null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  if (input.id !== undefined) {
    payload.id = input.id;
  }
  return payload;
}

function buildThoughtBubblePatch(
  patch: UpdateThoughtBubbleRecordInput,
): Record<string, unknown> {
  const data: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  assignDefined(data, patch, THOUGHT_BUBBLE_PATCH_KEYS);
  return data;
}

export function createPrismaThoughtBubbleRepository(
  client: Prisma8ClientLike,
): ThoughtBubbleRepository {
  const bubbles = (): Prisma8ClientLike['orm']['public']['ThoughtBubble'] =>
    client.orm.public.ThoughtBubble;

  return {
    async findById(id: string): Promise<ThoughtBubbleEntity | null> {
      const row = await bubbles().where((b) => b.id.eq(id)).first();
      return row ? mapThoughtBubbleEntity(row) : null;
    },

    async findByIds(ids: string[]): Promise<ThoughtBubbleEntity[]> {
      if (ids.length === 0) {
        return [];
      }
      const rows = (await bubbles().where((b) => b.id.in(ids)).all()) ?? [];
      return rows.map(mapThoughtBubbleEntity);
    },

    async listByBoard(thoughtsBoardId: string): Promise<ThoughtBubbleEntity[]> {
      const rows =
        (await bubbles()
          .where((b) => b.thoughtsBoardId.eq(thoughtsBoardId))
          .all()) ?? [];
      return rows.map(mapThoughtBubbleEntity);
    },

    async create(
      input: CreateThoughtBubbleRecordInput,
    ): Promise<ThoughtBubbleEntity> {
      const row = await bubbles().create(
        buildCreateThoughtBubblePayload(input, new Date().toISOString()),
      );
      return mapThoughtBubbleEntity(row);
    },

    async createMany(
      inputs: CreateThoughtBubbleRecordInput[],
    ): Promise<ThoughtBubbleEntity[]> {
      const nowIso = new Date().toISOString();
      const payloads = inputs.map((input) =>
        buildCreateThoughtBubblePayload(input, nowIso),
      );
      return createManyRows(bubbles(), payloads, mapThoughtBubbleEntity);
    },

    async update(
      id: string,
      patch: UpdateThoughtBubbleRecordInput,
    ): Promise<ThoughtBubbleEntity> {
      const row = await updateOne(
        bubbles().where((b) => b.id.eq(id)),
        buildThoughtBubblePatch(patch),
      );
      return mapThoughtBubbleEntity(row);
    },

    async clearParentReference(parentIds: string[]): Promise<number> {
      if (parentIds.length === 0) {
        return 0;
      }
      const result = await updateMany(
        bubbles().where((b) => b.thoughtBubbleId.in(parentIds)),
        {
          thoughtBubbleId: null,
          updatedAt: new Date().toISOString(),
        },
      );
      return toCount(result);
    },

    async deleteById(id: string): Promise<void> {
      await deleteOne(bubbles().where((b) => b.id.eq(id)));
    },

    async deleteByIds(ids: string[]): Promise<number> {
      if (ids.length === 0) {
        return 0;
      }
      const result = await bubbles().where((b) => b.id.in(ids)).deleteAll();
      return toCount(result);
    },

    async deleteByBoard(thoughtsBoardId: string): Promise<number> {
      const result = await bubbles()
        .where((b) => b.thoughtsBoardId.eq(thoughtsBoardId))
        .deleteAll();
      return toCount(result);
    },
  };
}
