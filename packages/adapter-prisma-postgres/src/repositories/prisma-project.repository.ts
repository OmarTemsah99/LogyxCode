import type { ProjectEntity } from '@logyx/core/domain';
import type {
  CreateProjectRecordInput,
  ListProjectsParams,
  ProjectRepository,
  UpdateProjectRecordInput,
} from '@logyx/core/ports';
import { mapProjectEntity, toCount } from '../types/mappers.js';
import {
  deleteOne,
  updateOne,
  type Prisma8ClientLike,
} from '../types/prisma8-client.js';

const PROJECT_AUTHOR_FIELDS = ['id', 'name', 'email', 'image'] as const;

function buildProjectPatch(
  patch: UpdateProjectRecordInput,
): Record<string, unknown> {
  const data: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  if (patch.name !== undefined) data.name = patch.name;
  if (patch.position !== undefined) data.position = patch.position;
  return data;
}

export function createPrismaProjectRepository(
  client: Prisma8ClientLike,
): ProjectRepository {
  const projects = (): Prisma8ClientLike['orm']['public']['Project'] =>
    client.orm.public.Project;
  const documents = (): Prisma8ClientLike['orm']['public']['Document'] =>
    client.orm.public.Document;

  return {
    async findById(
      projectId: string,
      options?: { includeDeleted?: boolean },
    ): Promise<ProjectEntity | null> {
      const includeDeleted = options?.includeDeleted ?? true;
      let query = projects().where((p) => p.id.eq(projectId));
      if (!includeDeleted) {
        query = query.where((p) => p.deletedAt.isNull());
      }
      const row = await query
        .include('author', (a) => a.select(...PROJECT_AUTHOR_FIELDS))
        .first();
      return row ? mapProjectEntity(row) : null;
    },

    async list(params: ListProjectsParams): Promise<ProjectEntity[]> {
      let query = projects();
      if (params.organizationId !== undefined) {
        query = query.where((p) => p.organizationId.eq(params.organizationId));
      }
      if (!params.includeDeleted) {
        query = query.where((p) => p.deletedAt.isNull());
      }
      query = query.orderBy((p) => p.createdAt.desc());
      if (params.skip !== undefined) {
        query = query.offset(params.skip);
      }
      if (params.take !== undefined) {
        query = query.limit(params.take);
      }
      const rows =
        (await query
          .include('author', (a) => a.select(...PROJECT_AUTHOR_FIELDS))
          .all()) ?? [];
      return rows.map(mapProjectEntity);
    },

    async countActiveByWorkspace(organizationId: string): Promise<number> {
      const result = await projects()
        .where((p) => p.organizationId.eq(organizationId))
        .where((p) => p.deletedAt.isNull())
        .aggregate((a) => ({ count: a.count() }));
      return toCount(result);
    },

    async create(input: CreateProjectRecordInput): Promise<ProjectEntity> {
      const nowIso = new Date().toISOString();
      const payload: Record<string, unknown> = {
        name: input.name,
        authorId: input.authorId,
        organizationId: input.organizationId,
        position: input.position ?? 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };
      if (input.id !== undefined) {
        payload.id = input.id;
      }
      const row = await projects().create(payload);
      return mapProjectEntity(row);
    },

    async update(
      projectId: string,
      patch: UpdateProjectRecordInput,
    ): Promise<ProjectEntity> {
      const row = await updateOne(
        projects().where((p) => p.id.eq(projectId)),
        buildProjectPatch(patch),
      );
      return mapProjectEntity(row);
    },

    async softDelete(
      projectId: string,
      deletedAt: Date,
    ): Promise<ProjectEntity> {
      const row = await updateOne(
        projects().where((p) => p.id.eq(projectId)),
        {
          deletedAt: deletedAt.toISOString(),
          updatedAt: new Date().toISOString(),
        },
      );
      return mapProjectEntity(row);
    },

    async restore(projectId: string): Promise<ProjectEntity> {
      const row = await updateOne(
        projects().where((p) => p.id.eq(projectId)),
        {
          deletedAt: null,
          updatedAt: new Date().toISOString(),
        },
      );
      return mapProjectEntity(row);
    },

    async listDeletedByWorkspace(
      organizationId: string,
      since: Date,
    ): Promise<ProjectEntity[]> {
      const rows =
        (await projects()
          .where((p) => p.organizationId.eq(organizationId))
          .where((p) => p.deletedAt.isNotNull())
          .where((p) => p.deletedAt.gte(since.toISOString()))
          .orderBy((p) => p.deletedAt.desc())
          .include('author', (a) => a.select(...PROJECT_AUTHOR_FIELDS))
          .all()) ?? [];
      return rows.map(mapProjectEntity);
    },

    async purgeExpired(cutoff: Date): Promise<number> {
      const result = await projects()
        .where((p) => p.deletedAt.isNotNull())
        .where((p) => p.deletedAt.lte(cutoff.toISOString()))
        .deleteAll();
      return toCount(result);
    },

    async countActiveDocuments(projectId: string): Promise<number> {
      const result = await documents()
        .where((d) => d.projectId.eq(projectId))
        .where((d) => d.deletedAt.isNull())
        .aggregate((a) => ({ count: a.count() }));
      return toCount(result);
    },

    async hardDelete(projectId: string): Promise<void> {
      await deleteOne(projects().where((p) => p.id.eq(projectId)));
    },

    async deleteDeletedByAuthor(authorId: string): Promise<number> {
      const result = await projects()
        .where((p) => p.authorId.eq(authorId))
        .where((p) => p.deletedAt.isNotNull())
        .deleteAll();
      return toCount(result);
    },
  };
}
