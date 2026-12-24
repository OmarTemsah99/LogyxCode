import type { BookmarkEntity } from '../domain/entities.js';

export interface CreateBookmarkRecordInput {
  userId: string;
  documentId: string;
  projectId: string;
}

export interface BookmarkRepository {
  findByUserAndDocument(
    userId: string,
    documentId: string,
  ): Promise<BookmarkEntity | null>;
  create(input: CreateBookmarkRecordInput): Promise<BookmarkEntity>;
  deleteById(id: string): Promise<void>;
  listByUser(userId: string, projectId?: string): Promise<BookmarkEntity[]>;
}
