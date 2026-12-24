import type { BoardElementEntity } from '@logyx/core/domain';
import type {
  BoardElementRepository,
  CreateBoardElementRecordInput,
  UpdateBoardElementRecordInput,
} from '@logyx/core/ports';
import { mapBoardElementEntity, toCount } from '../types/mappers.js';
import {
  createManyRows,
  deleteOne,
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

const BOARD_ELEMENT_PATCH_KEYS = [
  'type',
  'parentId',
  'index',
  'data',
  'version',
  'versionNonce',
  'seq',
  'isDeleted',
] as const;

function buildCreateBoardElementPayload(
  input: CreateBoardElementRecordInput,
  nowIso: string,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    thoughtsBoardId: input.thoughtsBoardId,
    type: input.type,
    parentId: input.parentId ?? null,
    index: input.index,
    data: input.data,
    version: input.version,
    versionNonce: input.versionNonce,
    seq: input.seq,
    isDeleted: input.isDeleted,
    createdById: input.createdById ?? null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  if (input.id !== undefined) {
    payload.id = input.id;
  }
  return payload;
}

function buildBoardElementPatch(
  patch: UpdateBoardElementRecordInput,
): Record<string, unknown> {
  const data: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  assignDefined(data, patch, BOARD_ELEMENT_PATCH_KEYS);
  return data;
}

export function createPrismaBoardElementRepository(
  client: Prisma8ClientLike,
): BoardElementRepository {
  const elements = (): Prisma8ClientLike['orm']['public']['BoardElement'] =>
    client.orm.public.BoardElement;

  return {
    async listByBoard(thoughtsBoardId: string): Promise<BoardElementEntity[]> {
      const rows =
        (await elements()
          .where((e) => e.thoughtsBoardId.eq(thoughtsBoardId))
          .all()) ?? [];
      return rows.map(mapBoardElementEntity);
    },

    async create(
      input: CreateBoardElementRecordInput,
    ): Promise<BoardElementEntity> {
      const row = await elements().create(
        buildCreateBoardElementPayload(input, new Date().toISOString()),
      );
      return mapBoardElementEntity(row);
    },

    async createMany(
      inputs: CreateBoardElementRecordInput[],
    ): Promise<BoardElementEntity[]> {
      const nowIso = new Date().toISOString();
      const payloads = inputs.map((input) =>
        buildCreateBoardElementPayload(input, nowIso),
      );
      return createManyRows(elements(), payloads, mapBoardElementEntity);
    },

    async update(
      id: string,
      patch: UpdateBoardElementRecordInput,
    ): Promise<BoardElementEntity> {
      const row = await updateOne(
        elements().where((e) => e.id.eq(id)),
        buildBoardElementPatch(patch),
      );
      return mapBoardElementEntity(row);
    },

    async deleteById(id: string): Promise<void> {
      await deleteOne(elements().where((e) => e.id.eq(id)));
    },

    async deleteByBoard(thoughtsBoardId: string): Promise<number> {
      const result = await elements()
        .where((e) => e.thoughtsBoardId.eq(thoughtsBoardId))
        .deleteAll();
      return toCount(result);
    },
  };
}
