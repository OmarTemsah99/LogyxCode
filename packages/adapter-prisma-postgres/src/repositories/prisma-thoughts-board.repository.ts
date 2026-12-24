import { BoardType, type ThoughtsBoardEntity } from '@logyx/core/domain';
import type {
  CreateThoughtsBoardRecordInput,
  ThoughtsBoardRepository,
  UpdateThoughtsBoardRecordInput,
} from '@logyx/core/ports';
import { mapThoughtsBoardEntity } from '../types/mappers.js';
import { updateOne, type Prisma8ClientLike } from '../types/prisma8-client.js';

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

const BOARD_PATCH_KEYS = [
  'isPublic',
  'shareToken',
  'strings',
  'seq',
  'engineVersion',
] as const;

function buildCreateThoughtsBoardPayload(
  input: CreateThoughtsBoardRecordInput,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    _type: input.type,
    projectId: input.projectId ?? null,
    userId: input.userId ?? null,
    isPublic: input.isPublic ?? false,
    shareToken: input.shareToken ?? null,
    strings: input.strings ?? [],
    seq: input.seq ?? 0,
    engineVersion: input.engineVersion ?? 1,
    updatedAt: new Date().toISOString(),
  };
  if (input.id !== undefined) {
    payload.id = input.id;
  }
  return payload;
}

function buildThoughtsBoardPatch(
  patch: UpdateThoughtsBoardRecordInput,
): Record<string, unknown> {
  const data: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  assignDefined(data, patch, BOARD_PATCH_KEYS);
  return data;
}

export function createPrismaThoughtsBoardRepository(
  client: Prisma8ClientLike,
): ThoughtsBoardRepository {
  const boards = (): Prisma8ClientLike['orm']['public']['ThoughtsBoard'] =>
    client.orm.public.ThoughtsBoard;

  return {
    async findById(id: string): Promise<ThoughtsBoardEntity | null> {
      const row = await boards().where((b) => b.id.eq(id)).first();
      return row ? mapThoughtsBoardEntity(row) : null;
    },

    async findByIds(ids: string[]): Promise<ThoughtsBoardEntity[]> {
      if (ids.length === 0) {
        return [];
      }
      const rows = (await boards().where((b) => b.id.in(ids)).all()) ?? [];
      return rows.map(mapThoughtsBoardEntity);
    },

    async findByProjectId(
      projectId: string,
    ): Promise<ThoughtsBoardEntity | null> {
      const row = await boards().where((b) => b.projectId.eq(projectId)).first();
      return row ? mapThoughtsBoardEntity(row) : null;
    },

    async findPersonalByUserId(
      userId: string,
    ): Promise<ThoughtsBoardEntity | null> {
      const row = await boards()
        .where((b) => b.userId.eq(userId))
        .where((b) => b._type.eq(BoardType.PERSONAL))
        .first();
      return row ? mapThoughtsBoardEntity(row) : null;
    },

    async findByShareToken(
      shareToken: string,
    ): Promise<ThoughtsBoardEntity | null> {
      const row = await boards()
        .where((b) => b.shareToken.eq(shareToken))
        .where((b) => b.isPublic.eq(true))
        .first();
      return row ? mapThoughtsBoardEntity(row) : null;
    },

    async create(
      input: CreateThoughtsBoardRecordInput,
    ): Promise<ThoughtsBoardEntity> {
      const row = await boards().create(buildCreateThoughtsBoardPayload(input));
      return mapThoughtsBoardEntity(row);
    },

    async update(
      id: string,
      patch: UpdateThoughtsBoardRecordInput,
    ): Promise<ThoughtsBoardEntity> {
      const row = await updateOne(
        boards().where((b) => b.id.eq(id)),
        buildThoughtsBoardPatch(patch),
      );
      return mapThoughtsBoardEntity(row);
    },
  };
}
