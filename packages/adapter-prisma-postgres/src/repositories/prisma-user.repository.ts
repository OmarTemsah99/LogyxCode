import type { UserEntity } from '@logyx/core/domain';
import type {
  CreateUserRecordInput,
  ListUsersParams,
  UpdateUserRecordInput,
  UserRepository,
} from '@logyx/core/ports';
import { mapUserEntity } from '../types/mappers.js';
import {
  deleteAndReturn,
  updateOne,
  type Prisma8ClientLike,
} from '../types/prisma8-client.js';

function buildUserPatch(patch: UpdateUserRecordInput): Record<string, unknown> {
  const data: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  if (patch.name !== undefined) data.name = patch.name;
  if (patch.email !== undefined) data.email = patch.email;
  if (patch.emailVerified !== undefined) data.emailVerified = patch.emailVerified;
  if (patch.image !== undefined) data.image = patch.image;
  if (patch.settings !== undefined) data.settings = patch.settings;
  return data;
}

function buildCreateUserPayload(input: CreateUserRecordInput): Record<string, unknown> {
  const nowIso = new Date().toISOString();
  const payload: Record<string, unknown> = {
    name: input.name ?? null,
    email: input.email,
    emailVerified: input.emailVerified ?? false,
    image: input.image ?? null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  if (input.id !== undefined) payload.id = input.id;
  if (input.settings !== undefined) payload.settings = input.settings;
  return payload;
}

export function createPrismaUserRepository(
  client: Prisma8ClientLike,
): UserRepository {
  const users = (): Prisma8ClientLike['orm']['public']['User'] =>
    client.orm.public.User;

  return {
    async findById(userId: string): Promise<UserEntity | null> {
      const row = await users().where((u) => u.id.eq(userId)).first();
      return row ? mapUserEntity(row) : null;
    },

    async findByEmail(email: string): Promise<UserEntity | null> {
      const row = await users().where((u) => u.email.eq(email)).first();
      return row ? mapUserEntity(row) : null;
    },

    async list(params?: ListUsersParams): Promise<UserEntity[]> {
      let query = users();
      if (params?.id !== undefined) {
        query = query.where((u) => u.id.eq(params.id));
      }
      if (params?.email !== undefined) {
        query = query.where((u) => u.email.eq(params.email));
      }
      if (params?.name !== undefined) {
        query = query.where((u) => u.name.eq(params.name));
      }
      if (params?.orderByCreatedAt === 'asc') {
        query = query.orderBy((u) => u.createdAt.asc());
      } else if (params?.orderByCreatedAt === 'desc') {
        query = query.orderBy((u) => u.createdAt.desc());
      }
      if (params?.skip !== undefined) {
        query = query.offset(params.skip);
      }
      if (params?.take !== undefined) {
        query = query.limit(params.take);
      }
      const rows = (await query.all()) ?? [];
      return rows.map(mapUserEntity);
    },

    async create(input: CreateUserRecordInput): Promise<UserEntity> {
      const row = await users().create(buildCreateUserPayload(input));
      return mapUserEntity(row);
    },

    async update(
      userId: string,
      patch: UpdateUserRecordInput,
    ): Promise<UserEntity> {
      const row = await updateOne(
        users().where((u) => u.id.eq(userId)),
        buildUserPatch(patch),
      );
      return mapUserEntity(row);
    },

    async updateImage(userId: string, imageUrl: string | null): Promise<void> {
      await updateOne(users().where((u) => u.id.eq(userId)), {
        image: imageUrl,
        updatedAt: new Date().toISOString(),
      });
    },

    async delete(userId: string): Promise<UserEntity | null> {
      const row = await deleteAndReturn(
        users().where((u) => u.id.eq(userId)),
        users().where((u) => u.id.eq(userId)),
      );
      return row ? mapUserEntity(row) : null;
    },
  };
}
