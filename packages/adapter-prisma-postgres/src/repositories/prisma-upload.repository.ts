import {
  UploadContext,
  type UploadEntity,
  type UploadWithRelations,
} from '@logyx/core/domain';
import type {
  CreateUploadRecordInput,
  UpdateUploadRecordInput,
  UploadRepository,
} from '@logyx/core/ports';
import {
  mapUploadEntity,
  mapUploadWithRelations,
  toCount,
  toSumNumber,
} from '../types/mappers.js';
import {
  deleteOne,
  updateOne,
  type Prisma8ClientLike,
  type Prisma8QueryChain,
} from '../types/prisma8-client.js';

function withUploadRelations(query: Prisma8QueryChain): Prisma8QueryChain {
  return query
    .include('project')
    .include('document', (d) => d.include('project'))
    .include('folder', (f) => f.include('project'));
}

function resolveOrganizationId(upload: UploadWithRelations): string | null {
  return (
    upload.project?.organizationId ??
    upload.document?.project?.organizationId ??
    upload.folder?.project?.organizationId ??
    null
  );
}

export function createPrismaUploadRepository(
  client: Prisma8ClientLike,
): UploadRepository {
  const uploads = (): Prisma8ClientLike['orm']['public']['Upload'] =>
    client.orm.public.Upload;

  return {
    async findById(
      id: string,
      options?: { includeDeleted?: boolean },
    ): Promise<UploadEntity | null> {
      let query = uploads().where((u) => u.id.eq(id));
      if (!options?.includeDeleted) {
        query = query.where((u) => u.deletedAt.isNull());
      }
      const row = await query.first();
      return row ? mapUploadEntity(row) : null;
    },

    async findByKey(
      key: string,
      options?: { includeDeleted?: boolean },
    ): Promise<UploadEntity | null> {
      let query = uploads().where((u) => u.key.eq(key));
      if (!options?.includeDeleted) {
        query = query.where((u) => u.deletedAt.isNull());
      }
      const row = await query.first();
      return row ? mapUploadEntity(row) : null;
    },

    async findByIdWithRelations(
      id: string,
    ): Promise<UploadWithRelations | null> {
      const row = await withUploadRelations(uploads().where({ id }))
        .include('user')
        .first();
      return row ? mapUploadWithRelations(row) : null;
    },

    async create(input: CreateUploadRecordInput): Promise<UploadEntity> {
      const payload: Record<string, unknown> = {
        key: input.key,
        url: input.url,
        filename: input.filename,
        mimeType: input.mimeType,
        size: input.size,
        _type: input.type,
        context: input.context,
        uploadedBy: input.uploadedBy,
        documentId: input.documentId ?? null,
        projectId: input.projectId ?? null,
        folderId: input.folderId ?? null,
      };
      if (input.id !== undefined) {
        payload.id = input.id;
      }
      const row = await uploads().create(payload);
      return mapUploadEntity(row, input.type);
    },

    async update(
      id: string,
      patch: UpdateUploadRecordInput,
    ): Promise<UploadEntity> {
      const data: Record<string, unknown> = {};
      if (patch.filename !== undefined) {
        data.filename = patch.filename;
      }
      if (patch.folderId !== undefined) {
        data.folderId = patch.folderId;
      }
      if (patch.url !== undefined) {
        data.url = patch.url;
      }
      const row = await updateOne(uploads().where({ id }), data);
      return mapUploadEntity(row);
    },

    async softDelete(id: string, deletedAt: Date): Promise<void> {
      await updateOne(uploads().where({ id }), { deletedAt });
    },

    async restore(id: string): Promise<void> {
      await updateOne(uploads().where({ id }), { deletedAt: null });
    },

    async hardDelete(id: string): Promise<void> {
      await deleteOne(uploads().where({ id }));
    },

    async hardDeleteManyByIds(ids: string[]): Promise<number> {
      if (ids.length === 0) {
        return 0;
      }
      const result = await uploads()
        .where((u) => u.id.in(ids))
        .deleteAll();
      return toCount(result, ids.length);
    },

    async listDeletedByWorkspace(
      workspaceId: string,
    ): Promise<UploadWithRelations[]> {
      const rows =
        (await withUploadRelations(
          uploads()
            .where((u) => u.deletedAt.isNotNull())
            .orderBy((u) => u.deletedAt.desc())
            .include('user'),
        ).all()) ?? [];

      const mapped = rows.map(mapUploadWithRelations);
      if (!workspaceId) {
        return mapped;
      }
      return mapped.filter(
        (upload) => resolveOrganizationId(upload) === workspaceId,
      );
    },

    async listDeletedByUploader(userId: string): Promise<UploadEntity[]> {
      const rows =
        (await uploads()
          .where((u) => u.uploadedBy.eq(userId))
          .where((u) => u.deletedAt.isNotNull())
          .all()) ?? [];
      return rows.map((row) => mapUploadEntity(row));
    },

    async listExpiredDeleted(cutoff: Date): Promise<UploadEntity[]> {
      const rows =
        (await uploads()
          .where((u) => u.deletedAt.lte(cutoff.toISOString()))
          .all()) ?? [];
      return rows.map((row) => mapUploadEntity(row));
    },

    async listByDocument(documentId: string): Promise<UploadEntity[]> {
      const rows =
        (await uploads()
          .where((u) => u.documentId.eq(documentId))
          .where((u) => u.deletedAt.isNull())
          .orderBy((u) => u.createdAt.desc())
          .all()) ?? [];
      return rows.map((row) => mapUploadEntity(row));
    },

    async listByProject(projectId: string): Promise<UploadEntity[]> {
      const [directRows, projectDocs] = await Promise.all([
        uploads()
          .where((u) => u.projectId.eq(projectId))
          .where((u) => u.deletedAt.isNull())
          .orderBy((u) => u.createdAt.desc())
          .all(),
        client.orm.public.Document.where((d) => d.projectId.eq(projectId))
          .select('id')
          .all(),
      ]);

      const docIds = Array.from(
        new Set(
          (projectDocs ?? [])
            .map((doc) => (typeof doc.id === 'string' ? doc.id : ''))
            .filter((id) => id.length > 0),
        ),
      );
      const docRows =
        docIds.length > 0
          ? ((await uploads()
              .where((u) => u.documentId.in(docIds))
              .where((u) => u.deletedAt.isNull())
              .orderBy((u) => u.createdAt.desc())
              .all()) ?? [])
          : [];

      const merged = new Map<string, UploadEntity>();
      for (const row of [...(directRows ?? []), ...docRows]) {
        const entity = mapUploadEntity(row);
        merged.set(entity.id, entity);
      }
      return Array.from(merged.values()).sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
      );
    },

    async listInlineByDocument(documentId: string): Promise<UploadEntity[]> {
      const rows =
        (await uploads()
          .where({ documentId, context: UploadContext.EDITOR_INLINE })
          .all()) ?? [];
      return rows.map((row) => mapUploadEntity(row));
    },

    async listByUploaderAndContext(
      userId: string,
      context: UploadContext,
    ): Promise<UploadEntity[]> {
      const rows =
        (await uploads()
          .where((u) => u.uploadedBy.eq(userId))
          .where((u) => u.context.eq(context))
          .all()) ?? [];
      return rows.map((row) => mapUploadEntity(row));
    },

    async sumActiveSizeByWorkspace(workspaceId: string): Promise<number> {
      // Matches apps/api UploadsService: Upload has no direct organizationId column in Postgres schema.
      void workspaceId;
      const result = await uploads()
        .where({ deletedAt: null })
        .aggregate((a) => ({
          size: a.sum ? a.sum('size') : a.count(),
        }));
      return toSumNumber(result);
    },
  };
}
