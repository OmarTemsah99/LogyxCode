import type {
  UploadContext,
  UploadEntity,
  UploadType,
  UploadWithRelations,
} from '../domain/entities.js';

export interface CreateUploadRecordInput {
  id?: string;
  key: string;
  url: string;
  filename: string;
  mimeType: string;
  size: number;
  type: UploadType;
  context: UploadContext;
  uploadedBy: string;
  documentId?: string | null;
  projectId?: string | null;
  folderId?: string | null;
}

export interface UpdateUploadRecordInput {
  filename?: string;
  folderId?: string | null;
  url?: string;
}

export interface UploadRepository {
  findById(
    id: string,
    options?: { includeDeleted?: boolean },
  ): Promise<UploadEntity | null>;
  findByKey(
    key: string,
    options?: { includeDeleted?: boolean },
  ): Promise<UploadEntity | null>;
  findByIdWithRelations(id: string): Promise<UploadWithRelations | null>;
  create(input: CreateUploadRecordInput): Promise<UploadEntity>;
  update(id: string, patch: UpdateUploadRecordInput): Promise<UploadEntity>;
  softDelete(id: string, deletedAt: Date): Promise<void>;
  restore(id: string): Promise<void>;
  hardDelete(id: string): Promise<void>;
  hardDeleteManyByIds(ids: string[]): Promise<number>;
  listDeletedByWorkspace(workspaceId: string): Promise<UploadWithRelations[]>;
  listDeletedByUploader(userId: string): Promise<UploadEntity[]>;
  listExpiredDeleted(cutoff: Date): Promise<UploadEntity[]>;
  listByDocument(documentId: string): Promise<UploadEntity[]>;
  listByProject(projectId: string): Promise<UploadEntity[]>;
  listInlineByDocument(documentId: string): Promise<UploadEntity[]>;
  listByUploaderAndContext(
    userId: string,
    context: UploadContext,
  ): Promise<UploadEntity[]>;
  sumActiveSizeByWorkspace(workspaceId: string): Promise<number>;
}
