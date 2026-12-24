import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import {
  ConflictError,
  type ActorContext,
  type DocumentEntity,
  type DocumentGraphEntity,
  type LogyxKernel,
  type OperationType,
} from '@logyx/core';
import { createAnonymousActor } from '../core/actor-context.helper.js';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';

export type DocumentRecord = DocumentEntity;
export type { OperationType };

const SYSTEM_ACTOR: ActorContext = {
  userId: 'system',
  name: 'System',
  email: null,
  emailVerified: true,
  activeOrganizationId: null,
  mode: 'cloud',
  readOnly: false,
};

export interface EditorBlock {
  id: string;
  [key: string]: unknown;
}

export interface EditorChange extends EditorBlock {
  _deleted?: boolean;
}

export interface ListDocumentsParams {
  workspaceId: string;
  projectId?: string;
  skip?: number;
  take?: number;
  includeContent?: boolean;
}

export interface CreateDocumentPayload {
  name?: string;
  rawContent?: string | null;
  content?: unknown;
  projectId: string;
  folderId?: string | null;
  authorId?: string;
}

export interface UpdateDocumentPayload {
  name?: string;
  rawContent?: string | null;
  content?: unknown;
  projectId?: string;
  folderId?: string | null;
  updatedBy?: string;
}

export interface ReorderDocumentItem {
  id: string;
  order: number;
}

/**
 * DocumentsService is a thin NestJS facade over `@logyx/core`'s `core.documents`
 * plugin commands and queries.
 */
@Injectable()
export class DocumentsService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  private async executeCommand<T>(
    name: string,
    input: unknown,
    actor: ActorContext | null,
  ): Promise<T> {
    try {
      return await this.kernel.executeCommand<T>(name, input, actor);
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  private async executeQuery<T>(
    name: string,
    input: unknown,
    actor: ActorContext | null,
  ): Promise<T> {
    try {
      return await this.kernel.executeQuery<T>(name, input, actor);
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  async document(
    documentWhereUniqueInput: {
      id?: string;
      sid?: number;
      [key: string]: unknown;
    },
    actor: ActorContext | null = null,
  ): Promise<DocumentEntity | null> {
    if (documentWhereUniqueInput.id) {
      return this.executeQuery<DocumentEntity | null>(
        'documents.findOne',
        { id: documentWhereUniqueInput.id },
        actor,
      );
    }
    if (documentWhereUniqueInput.sid !== undefined) {
      return this.executeQuery<DocumentEntity | null>(
        'documents.findBySid',
        { sid: documentWhereUniqueInput.sid },
        actor,
      );
    }
    throw new BadRequestException('Document id or sid is required');
  }

  async documents(
    params: ListDocumentsParams,
    actor: ActorContext | null = null,
  ): Promise<DocumentEntity[]> {
    return this.executeQuery<DocumentEntity[]>(
      'documents.list',
      {
        workspaceId: params.workspaceId,
        projectId: params.projectId,
        skip: params.skip,
        take: params.take,
        includeContent: params.includeContent ?? false,
      },
      actor,
    );
  }

  async createDocument(
    data: CreateDocumentPayload,
    actor: ActorContext | null = null,
  ): Promise<DocumentEntity> {
    return this.executeCommand<DocumentEntity>(
      'documents.create',
      {
        name: data.name ?? 'Untitled',
        rawContent: data.rawContent ?? undefined,
        content: data.content,
        projectId: data.projectId,
        folderId: data.folderId,
      },
      actor,
    );
  }

  async updateDocument(
    params: {
      where: { id: string; [key: string]: unknown };
      data: UpdateDocumentPayload;
    },
    actor: ActorContext | null = null,
  ): Promise<DocumentEntity> {
    const { where, data } = params;
    return this.executeCommand<DocumentEntity>(
      'documents.update',
      {
        id: where.id,
        name: data.name,
        rawContent: data.rawContent,
        content: data.content,
        projectId: data.projectId,
        folderId: data.folderId,
      },
      actor,
    );
  }

  async renameDocument(
    id: string,
    name: string,
    actor: ActorContext | null = null,
  ): Promise<DocumentEntity> {
    return this.executeCommand<DocumentEntity>(
      'documents.rename',
      { id, name },
      actor,
    );
  }

  async moveDocument(
    id: string,
    folderId: string | null,
    actor: ActorContext | null = null,
  ): Promise<DocumentEntity> {
    return this.executeCommand<DocumentEntity>(
      'documents.move',
      { id, folderId },
      actor,
    );
  }

  async reorderDocuments(
    workspaceId: string,
    items: ReorderDocumentItem[],
    actor: ActorContext | null = null,
  ): Promise<DocumentEntity[]> {
    return this.executeCommand<DocumentEntity[]>(
      'documents.reorder',
      { workspaceId, items },
      actor,
    );
  }

  async syncDocumentBlocks(
    docId: string,
    clientVersion: number,
    changes: EditorChange[],
    actor: ActorContext | null = null,
  ): Promise<DocumentEntity> {
    try {
      return await this.kernel.executeCommand<DocumentEntity>(
        'documents.syncBlocks',
        { docId, clientVersion, changes },
        actor,
      );
    } catch (error) {
      if (error instanceof ConflictError) {
        throw new GraphQLError(error.message, {
          extensions: {
            code: 'CONFLICT',
            ...(error.details ? { response: error.details } : {}),
          },
        });
      }
      return mapDomainErrorToNest(error);
    }
  }

  async deleteDocument(
    where: { id?: string; [key: string]: unknown },
    actor: ActorContext | null = null,
  ): Promise<DocumentEntity> {
    if (!where.id) {
      throw new BadRequestException('Document id is required');
    }
    return this.executeCommand<DocumentEntity>(
      'documents.softDelete',
      { id: where.id },
      actor,
    );
  }

  async restoreDocument(
    where: { id?: string; [key: string]: unknown },
    actor: ActorContext | null = null,
  ): Promise<DocumentEntity> {
    if (!where.id) {
      throw new BadRequestException('Document id is required');
    }
    return this.executeCommand<DocumentEntity>(
      'documents.restore',
      { id: where.id },
      actor,
    );
  }

  async deletedDocuments(
    organizationId: string,
    actor: ActorContext | null = null,
  ): Promise<DocumentEntity[]> {
    return this.executeQuery<DocumentEntity[]>(
      'documents.deleted',
      { workspaceId: organizationId },
      actor,
    );
  }

  async purgeExpiredDocuments(): Promise<number> {
    return this.executeCommand<number>(
      'documents.purgeExpired',
      {},
      SYSTEM_ACTOR,
    );
  }

  async purgeExpiredDocumentOperations(): Promise<number> {
    return this.executeCommand<number>(
      'documents.purgeExpiredOps',
      {},
      SYSTEM_ACTOR,
    );
  }

  async syncDocumentLinks(
    sourceId: string,
    projectId: string,
    newTargetIds: string[],
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return this.executeCommand<boolean>(
      'documents.syncLinks',
      { sourceId, projectId, newTargetIds },
      actor,
    );
  }

  /**
   * Compatibility no-op: graph cache is owned and invalidated inside `core.documents`.
   */
  clearDocumentGraphCache(projectId?: string): void {
    void projectId;
  }

  /**
   * Compatibility no-op: public doc cache is owned and invalidated inside `core.documents`.
   */
  clearPublicDocumentCache(shareToken?: string): void {
    void shareToken;
  }

  async getDocumentGraph(
    projectId: string,
    workspaceId: string,
    actor: ActorContext | null = null,
  ): Promise<DocumentGraphEntity> {
    return this.executeQuery<DocumentGraphEntity>(
      'documents.graph',
      { projectId, workspaceId },
      actor,
    );
  }

  async getDocumentBacklinks(
    documentId: string,
    actor: ActorContext | null = null,
  ): Promise<DocumentEntity[]> {
    return this.executeQuery<DocumentEntity[]>(
      'documents.backlinks',
      { documentId },
      actor,
    );
  }

  async getDocumentOutgoingLinks(
    documentId: string,
    actor: ActorContext | null = null,
  ): Promise<DocumentEntity[]> {
    return this.executeQuery<DocumentEntity[]>(
      'documents.outgoingLinks',
      { documentId },
      actor,
    );
  }

  async generateShareLink(
    id: string,
    actor: ActorContext | null = null,
  ): Promise<string> {
    return this.executeCommand<string>(
      'documents.generateShareLink',
      { id },
      actor,
    );
  }

  async revokeShareLink(
    id: string,
    actor: ActorContext | null = null,
  ): Promise<boolean> {
    return this.executeCommand<boolean>(
      'documents.revokeShareLink',
      { id },
      actor,
    );
  }

  async publicDocument(
    shareToken: string,
    actor: ActorContext = createAnonymousActor(),
  ): Promise<DocumentEntity | null> {
    return this.executeQuery<DocumentEntity | null>(
      'documents.publicByToken',
      { shareToken },
      actor,
    );
  }
}
