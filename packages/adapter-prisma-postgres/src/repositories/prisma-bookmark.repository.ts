import type { BookmarkEntity } from '@logyx/core/domain';
import type {
  BookmarkRepository,
  CreateBookmarkRecordInput,
} from '@logyx/core/ports';
import { mapBookmarkEntity } from '../types/mappers.js';
import { deleteOne, type Prisma8ClientLike } from '../types/prisma8-client.js';

export const BOOKMARK_DOCUMENT_FIELDS = [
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
  'updatedBy',
  'deletedAt',
  'version',
] as const;

export function createPrismaBookmarkRepository(
  client: Prisma8ClientLike,
): BookmarkRepository {
  const bookmarks = (): Prisma8ClientLike['orm']['public']['Bookmark'] =>
    client.orm.public.Bookmark;

  return {
    async findByUserAndDocument(
      userId: string,
      documentId: string,
    ): Promise<BookmarkEntity | null> {
      const row = await bookmarks().where({ userId, documentId }).first();
      return row ? mapBookmarkEntity(row) : null;
    },

    async create(input: CreateBookmarkRecordInput): Promise<BookmarkEntity> {
      const payload: Record<string, unknown> = {
        userId: input.userId,
        documentId: input.documentId,
        projectId: input.projectId,
      };
      if (input.id !== undefined) {
        payload.id = input.id;
      }
      const row = await bookmarks().create(payload);
      return mapBookmarkEntity(row);
    },

    async deleteById(id: string): Promise<void> {
      await deleteOne(bookmarks().where({ id }));
    },

    async listByUser(
      userId: string,
      projectId?: string,
    ): Promise<BookmarkEntity[]> {
      let query = bookmarks().where({ userId });
      if (projectId) {
        query = query.where({ projectId });
      }
      const rows =
        (await query
          .include('document', (d) => d.select(...BOOKMARK_DOCUMENT_FIELDS))
          .orderBy((b) => b.createdAt.desc())
          .all()) ?? [];
      return rows.map(mapBookmarkEntity);
    },
  };
}
