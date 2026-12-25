import type { FolderEntity } from '../domain/entities.js';
import type { FolderReadPort } from './workspace-read.port.js';

export interface ListFoldersParams {
  projectId?: string;
  includeDeleted?: boolean;
  skip?: number;
  take?: number;
}

export interface CreateFolderRecordInput {
  id?: string;
  name: string;
  authorId: string;
  projectId: string;
  parentId?: string | null;
}

export interface UpdateFolderRecordInput {
  name?: string;
  parentId?: string | null;
}

export interface FolderRepository extends FolderReadPort {
  findById(
    folderId: string,
    options?: { includeDeleted?: boolean; includeProject?: boolean },
  ): Promise<FolderEntity | null>;
  list(params: ListFoldersParams): Promise<FolderEntity[]>;
  create(input: CreateFolderRecordInput): Promise<FolderEntity>;
  update(folderId: string, patch: UpdateFolderRecordInput): Promise<FolderEntity>;
  softDelete(folderId: string, deletedAt: Date): Promise<FolderEntity>;
  restore(folderId: string): Promise<FolderEntity>;
  listDeletedByWorkspace(organizationId: string, since: Date): Promise<FolderEntity[]>;
  purgeExpired(cutoff: Date): Promise<number>;
  findParentId(folderId: string): Promise<string | null>;
  hardDelete(folderId: string): Promise<void>;
  deleteDeletedByAuthor(authorId: string): Promise<number>;
}
