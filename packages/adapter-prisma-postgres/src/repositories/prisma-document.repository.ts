import type {
  DocumentEntity,
  DocumentLinkEntity,
  DocumentOperationEntity,
} from '@logyx/core/domain';
import type {
  CreateDocumentOperationInput,
  CreateDocumentRecordInput,
  DocumentRepository,
  ListDocumentsParams,
  UpdateDocumentRecordInput,
} from '@logyx/core/ports';
import {
  mapDocumentEntity,
  mapDocumentLinkEntity,
  mapDocumentOperationEntity,
  toCount,
} from '../types/mappers.js';
import {
  deleteOne,
  updateOne,
  type Prisma8ClientLike,
  type Prisma8Row,
} from '../types/prisma8-client.js';

export {
  createPrismaProjectGraphReadAdapter,
  type DecryptBoardElementDataFn,
} from './prisma-project-graph.adapter.js';

export const DOCUMENT_METADATA_FIELDS = [
  'id',
  'sid',
  'name',
  'authorId',
  'projectId',
  'folderId',
  'isPublic',
  'shareToken',
  'createdAt',
  'updatedAt',
  'version',
  'deletedAt',
] as const;

function buildDocumentPatch(
  patch: UpdateDocumentRecordInput,
): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  if (patch.name !== undefined) data.name = patch.name;
  if (patch.content !== undefined) data.content = patch.content;
  if (patch.rawContent !== undefined) data.rawContent = patch.rawContent;
  if (patch.projectId !== undefined) data.projectId = patch.projectId;
  if (patch.folderId !== undefined) data.folderId = patch.folderId;
  if (patch.isPublic !== undefined) data.isPublic = patch.isPublic;
  if (patch.shareToken !== undefined) data.shareToken = patch.shareToken;
  if (patch.version !== undefined) data.version = patch.version;
  if (patch.updatedBy !== undefined) data.updatedBy = patch.updatedBy;
  return data;
}

function mapLinkedDocuments(
  rows: Prisma8Row[] | null | undefined,
  relationKey: 'source' | 'target',
): DocumentEntity[] {
  const docs: DocumentEntity[] = [];
  for (const row of rows ?? []) {
    const related = row[relationKey];
    if (related && typeof related === 'object') {
      docs.push(mapDocumentEntity(related));
    }
  }
  return docs;
}

async function createBatch(
  delegate: {
    createAll?(rows: Record<string, unknown>[]): Promise<unknown>;
    create(row: Record<string, unknown>): Promise<unknown>;
  },
  rows: Record<string, unknown>[],
): Promise<void> {
  if (rows.length === 0) {
    return;
  }
  if (typeof delegate.createAll === 'function') {
    await delegate.createAll(rows);
    return;
  }
  for (const row of rows) {
    await delegate.create(row);
  }
}

export function createPrismaDocumentRepository(
  client: Prisma8ClientLike,
): DocumentRepository {
  const documents = (): Prisma8ClientLike['orm']['public']['Document'] =>
    client.orm.public.Document;
  const operations =
    (): Prisma8ClientLike['orm']['public']['DocumentOperation'] =>
      client.orm.public.DocumentOperation;
  const links = (): Prisma8ClientLike['orm']['public']['DocumentLink'] =>
    client.orm.public.DocumentLink;

  return {
    async findById(
      id: string,
      options?: { includeDeleted?: boolean; forUpdate?: boolean },
    ): Promise<DocumentEntity | null> {
      let query = documents().where((d) => d.id.eq(id));
      if (!options?.includeDeleted) {
        query = query.where((d) => d.deletedAt.isNull());
      }
      if (options?.forUpdate && typeof query.forUpdate === 'function') {
        query = query.forUpdate();
        const locked = await query.first();
        return locked ? mapDocumentEntity(locked) : null;
      }
      const row = await query.include('author').first();
      return row ? mapDocumentEntity(row) : null;
    },

    async findBySid(
      sid: number,
      options?: { includeDeleted?: boolean },
    ): Promise<DocumentEntity | null> {
      let query = documents().where((d) => d.sid.eq(sid));
      if (!options?.includeDeleted) {
        query = query.where((d) => d.deletedAt.isNull());
      }
      const row = await query.include('author').first();
      return row ? mapDocumentEntity(row) : null;
    },

    async findByShareToken(shareToken: string): Promise<DocumentEntity | null> {
      const row = await documents()
        .where({ shareToken, isPublic: true, deletedAt: null })
        .include('author')
        .first();
      return row ? mapDocumentEntity(row) : null;
    },

    async list(params: ListDocumentsParams): Promise<DocumentEntity[]> {
      let query = documents().where((d) =>
        d.project.some((p) => p.organizationId.eq(params.workspaceId)),
      );
      if (params.projectId) {
        query = query.where((d) => d.projectId.eq(params.projectId));
      }
      query = query.where((d) => d.deletedAt.isNull());
      if (params.skip !== undefined) {
        query = query.offset(params.skip);
      }
      if (params.take !== undefined) {
        query = query.limit(params.take);
      }
      query = query.orderBy((d) => d.createdAt.desc());
      if (!params.includeContent && typeof query.select === 'function') {
        query = query.select(...DOCUMENT_METADATA_FIELDS);
      }
      const rows = (await query.include('author').all()) ?? [];
      return rows.map(mapDocumentEntity);
    },

    async listDeletedByWorkspace(
      workspaceId: string,
      since: Date,
    ): Promise<DocumentEntity[]> {
      const rows =
        (await documents()
          .where((d) =>
            d.project.some((p) => p.organizationId.eq(workspaceId)),
          )
          .where((d) => d.deletedAt.isNotNull())
          .where((d) => d.deletedAt.gte(since.toISOString()))
          .orderBy((d) => d.deletedAt.desc())
          .include('author')
          .all()) ?? [];
      return rows.map(mapDocumentEntity);
    },

    async create(input: CreateDocumentRecordInput): Promise<DocumentEntity> {
      const payload: Record<string, unknown> = {
        name: input.name,
        authorId: input.authorId,
        projectId: input.projectId,
        folderId: input.folderId ?? null,
      };
      if (input.id !== undefined) {
        payload.id = input.id;
      }
      if (input.content !== undefined) {
        payload.content = input.content;
      }
      if (input.rawContent !== undefined) {
        payload.rawContent = input.rawContent;
      }
      const row = await documents().create(payload);
      return mapDocumentEntity(row);
    },

    async update(
      id: string,
      patch: UpdateDocumentRecordInput,
    ): Promise<DocumentEntity> {
      const row = await updateOne(
        documents().where((d) => d.id.eq(id)),
        buildDocumentPatch(patch),
      );
      return mapDocumentEntity(row);
    },

    async softDelete(id: string, deletedAt: Date): Promise<DocumentEntity> {
      const row = await updateOne(
        documents().where((d) => d.id.eq(id)),
        { deletedAt },
      );
      return mapDocumentEntity(row);
    },

    async restore(id: string): Promise<DocumentEntity> {
      const row = await updateOne(
        documents().where((d) => d.id.eq(id)),
        { deletedAt: null },
      );
      return mapDocumentEntity(row);
    },

    async hardDelete(id: string): Promise<void> {
      await deleteOne(documents().where((d) => d.id.eq(id)));
    },

    async deleteDeletedByAuthor(authorId: string): Promise<number> {
      const result = await documents()
        .where((d) => d.authorId.eq(authorId))
        .where((d) => d.deletedAt.isNotNull())
        .deleteAll();
      return toCount(result);
    },

    async purgeExpired(cutoff: Date): Promise<number> {
      const result = await documents()
        .where((d) => d.deletedAt.lte(cutoff.toISOString()))
        .deleteAll();
      return toCount(result);
    },

    async createOperations(ops: CreateDocumentOperationInput[]): Promise<void> {
      const now = new Date();
      await createBatch(
        operations(),
        ops.map((op) => ({
          docId: op.docId,
          blockId: op.blockId,
          userId: op.userId,
          opType: op.opType,
          beforeData: op.beforeData,
          afterData: op.afterData,
          // Explicit UTC timestamp avoids Postgres TimestampString(3) server-TZ drift on DEFAULT now().
          createdAt: now,
        })),
      );
    },

    async listOperations(docId: string): Promise<DocumentOperationEntity[]> {
      const rows =
        (await operations()
          .where((op) => op.docId.eq(docId))
          .orderBy((op) => op.createdAt.asc())
          .all()) ?? [];
      return rows.map(mapDocumentOperationEntity);
    },

    async purgeExpiredOperations(cutoff: Date): Promise<number> {
      const result = await operations()
        .where((op) => op.createdAt.lte(cutoff.toISOString()))
        .deleteAll();
      return toCount(result);
    },

    async listLinksBySource(sourceId: string): Promise<DocumentLinkEntity[]> {
      const rows = (await links().where({ sourceId }).all()) ?? [];
      return rows.map(mapDocumentLinkEntity);
    },

    async replaceLinks(
      sourceId: string,
      projectId: string,
      toAdd: string[],
      toRemove: string[],
    ): Promise<void> {
      if (toRemove.length > 0) {
        await links()
          .where({ sourceId })
          .where((l) => l.targetId.in(toRemove))
          .deleteAll();
      }
      await createBatch(
        links(),
        toAdd.map((targetId) => ({ sourceId, targetId, projectId })),
      );
    },

    async listBacklinkDocuments(documentId: string): Promise<DocumentEntity[]> {
      const rows = await links()
        .where({ targetId: documentId })
        .include('source')
        .all();
      return mapLinkedDocuments(rows, 'source');
    },

    async listOutgoingLinkDocuments(
      documentId: string,
    ): Promise<DocumentEntity[]> {
      const rows = await links()
        .where({ sourceId: documentId })
        .include('target')
        .all();
      return mapLinkedDocuments(rows, 'target');
    },
  };
}
