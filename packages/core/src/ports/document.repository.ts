import type {
  DocumentEntity,
  DocumentLinkEntity,
  DocumentOperationEntity,
  OperationType,
  ProjectGraphSnapshot,
} from '../domain/entities.js';

export interface CreateDocumentRecordInput {
  id?: string;
  name: string;
  content?: unknown;
  rawContent?: string | null;
  authorId: string;
  projectId: string;
  folderId?: string | null;
}

export interface UpdateDocumentRecordInput {
  name?: string;
  content?: unknown;
  rawContent?: string | null;
  projectId?: string;
  folderId?: string | null;
  isPublic?: boolean;
  shareToken?: string | null;
  version?: number;
  updatedBy?: string | null;
}

export interface ListDocumentsParams {
  workspaceId: string;
  projectId?: string;
  skip?: number;
  take?: number;
  includeContent?: boolean;
}

export interface CreateDocumentOperationInput {
  docId: string;
  blockId: string;
  userId: string;
  opType: OperationType;
  beforeData: unknown;
  afterData: unknown;
}

export interface DocumentRepository {
  findById(
    id: string,
    options?: { includeDeleted?: boolean; forUpdate?: boolean },
  ): Promise<DocumentEntity | null>;
  findBySid(
    sid: number,
    options?: { includeDeleted?: boolean },
  ): Promise<DocumentEntity | null>;
  findByShareToken(shareToken: string): Promise<DocumentEntity | null>;
  list(params: ListDocumentsParams): Promise<DocumentEntity[]>;
  listDeletedByWorkspace(
    workspaceId: string,
    since: Date,
  ): Promise<DocumentEntity[]>;
  create(input: CreateDocumentRecordInput): Promise<DocumentEntity>;
  update(id: string, patch: UpdateDocumentRecordInput): Promise<DocumentEntity>;
  softDelete(id: string, deletedAt: Date): Promise<DocumentEntity>;
  restore(id: string): Promise<DocumentEntity>;
  hardDelete(id: string): Promise<void>;
  deleteDeletedByAuthor(authorId: string): Promise<number>;
  purgeExpired(cutoff: Date): Promise<number>;
  createOperations(ops: CreateDocumentOperationInput[]): Promise<void>;
  listOperations(docId: string): Promise<DocumentOperationEntity[]>;
  purgeExpiredOperations(cutoff: Date): Promise<number>;
  listLinksBySource(sourceId: string): Promise<DocumentLinkEntity[]>;
  replaceLinks(
    sourceId: string,
    projectId: string,
    toAdd: string[],
    toRemove: string[],
  ): Promise<void>;
  listBacklinkDocuments(documentId: string): Promise<DocumentEntity[]>;
  listOutgoingLinkDocuments(documentId: string): Promise<DocumentEntity[]>;
}

export interface ProjectGraphReadPort {
  loadSnapshot(
    projectId: string,
    workspaceId: string,
  ): Promise<ProjectGraphSnapshot>;
}
