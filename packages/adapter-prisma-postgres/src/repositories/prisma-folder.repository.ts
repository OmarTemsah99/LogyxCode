import type { FolderEntity } from '@logyx/core/domain';
import type {
  CreateFolderRecordInput,
  FolderRepository,
  ListFoldersParams,
  UpdateFolderRecordInput,
} from '@logyx/core/ports';
import {
  mapFolderEntity,
  toCount,
  toNullableString,
} from '../types/mappers.js';
import {
  deleteOne,
  updateOne,
  type Prisma8ClientLike,
} from '../types/prisma8-client.js';

const FOLDER_AUTHOR_FIELDS = ['id', 'name', 'email', 'image'] as const;

function buildFolderPatch(
  patch: UpdateFolderRecordInput,
): Record<string, unknown> {
  const data: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  if (patch.name !== undefined) data.name = patch.name;
  if (patch.parentId !== undefined) data.parentId = patch.parentId;
  return data;
}

export function createPrismaFolderRepository(
  client: Prisma8ClientLike,
): FolderRepository {
  const folders = (): Prisma8ClientLike['orm']['public']['Folder'] =>
    client.orm.public.Folder;

  return {
    async findById(
      folderId: string,
      options?: { includeDeleted?: boolean; includeProject?: boolean },
    ): Promise<FolderEntity | null> {
      const includeDeleted = options?.includeDeleted ?? true;
      const includeProject = options?.includeProject ?? true;
      let query = folders().where((f) => f.id.eq(folderId));
      if (!includeDeleted) {
        query = query.where((f) => f.deletedAt.isNull());
      }
      query = query.include('author', (a) => a.select(...FOLDER_AUTHOR_FIELDS));
      if (includeProject) {
        query = query.include('project');
      }
      const row = await query.first();
      return row ? mapFolderEntity(row) : null;
    },

    async list(params: ListFoldersParams): Promise<FolderEntity[]> {
      let query = folders();
      if (params.projectId !== undefined) {
        query = query.where((f) => f.projectId.eq(params.projectId));
      }
      if (!params.includeDeleted) {
        query = query.where((f) => f.deletedAt.isNull());
      }
      query = query.orderBy((f) => f.createdAt.desc());
      if (params.skip !== undefined) {
        query = query.offset(params.skip);
      }
      if (params.take !== undefined) {
        query = query.limit(params.take);
      }
      const rows =
        (await query
          .include('author', (a) => a.select(...FOLDER_AUTHOR_FIELDS))
          .all()) ?? [];
      return rows.map(mapFolderEntity);
    },

    async create(input: CreateFolderRecordInput): Promise<FolderEntity> {
      const nowIso = new Date().toISOString();
      const payload: Record<string, unknown> = {
        name: input.name,
        authorId: input.authorId,
        projectId: input.projectId,
        parentId: input.parentId ?? null,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };
      if (input.id !== undefined) {
        payload.id = input.id;
      }
      const row = await folders().create(payload);
      return mapFolderEntity(row);
    },

    async update(
      folderId: string,
      patch: UpdateFolderRecordInput,
    ): Promise<FolderEntity> {
      const row = await updateOne(
        folders().where((f) => f.id.eq(folderId)),
        buildFolderPatch(patch),
      );
      return mapFolderEntity(row);
    },

    async softDelete(folderId: string, deletedAt: Date): Promise<FolderEntity> {
      const row = await updateOne(
        folders().where((f) => f.id.eq(folderId)),
        {
          deletedAt: deletedAt.toISOString(),
          updatedAt: new Date().toISOString(),
        },
      );
      return mapFolderEntity(row);
    },

    async restore(folderId: string): Promise<FolderEntity> {
      const row = await updateOne(
        folders().where((f) => f.id.eq(folderId)),
        {
          deletedAt: null,
          updatedAt: new Date().toISOString(),
        },
      );
      return mapFolderEntity(row);
    },

    async listDeletedByWorkspace(
      organizationId: string,
      since: Date,
    ): Promise<FolderEntity[]> {
      const rows =
        (await folders()
          .where((f) => f.project.some((p) => p.organizationId.eq(organizationId)))
          .where((f) => f.deletedAt.isNotNull())
          .where((f) => f.deletedAt.gte(since.toISOString()))
          .orderBy((f) => f.deletedAt.desc())
          .include('author', (a) => a.select(...FOLDER_AUTHOR_FIELDS))
          .all()) ?? [];
      return rows.map(mapFolderEntity);
    },

    async purgeExpired(cutoff: Date): Promise<number> {
      const result = await folders()
        .where((f) => f.deletedAt.isNotNull())
        .where((f) => f.deletedAt.lte(cutoff.toISOString()))
        .deleteAll();
      return toCount(result);
    },

    async findParentId(folderId: string): Promise<string | null> {
      const row = await folders()
        .where((f) => f.id.eq(folderId))
        .select('parentId')
        .first();
      return row ? toNullableString(row.parentId) : null;
    },

    async hardDelete(folderId: string): Promise<void> {
      await deleteOne(folders().where((f) => f.id.eq(folderId)));
    },

    async deleteDeletedByAuthor(authorId: string): Promise<number> {
      const result = await folders()
        .where((f) => f.authorId.eq(authorId))
        .where((f) => f.deletedAt.isNotNull())
        .deleteAll();
      return toCount(result);
    },
  };
}
