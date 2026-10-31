import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { Prisma8Service } from '../prisma8.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { TenantCryptoService } from '../common/crypto/tenant-crypto.service.js';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/family-contract/types';
import { Block } from '@blocknote/core';
import { randomUUID } from 'node:crypto';
import {
  markdownToBlocks,
  blocksToMarkdown,
  extractDocumentMentions,
  sanitizeJson,
} from '../lib/blocknote-utils.js';
import {
  decryptDocumentRow,
  encryptDocumentWritePayload,
} from './document-crypto.helper.js';
import { buildUnifiedKnowledgeGraph } from './knowledge-graph-builder.js';
import type { DocumentGraph } from './entities/document-graph.entity.js';

export type DocumentRecord = Scalars<Models.public_Document>;
export type OperationType = 'update' | 'insert' | 'delete';

const APP_URL = process.env.APP_URL ?? 'http://localhost:3001';

export interface EditorBlock {
  id: string;
  [key: string]: any;
}

export interface EditorChange extends EditorBlock {
  _deleted?: boolean;
}

/**
 * DocumentsService manages the lifecycle of documents, including
 * creation, metadata updates, and the synchronization of blocks.
 */
@Injectable()
export class DocumentsService {
  constructor(
    private prisma8: Prisma8Service,
    private notificationService: NotificationService,
    @Optional() private tenantCrypto?: TenantCryptoService,
  ) {}

  async document(
    documentWhereUniqueInput: { id?: string; sid?: number; [key: string]: any },
    includeDeleted: boolean = false,
  ): Promise<any | null> {
    let query: any = this.prisma8.orm.public.Document;
    if (documentWhereUniqueInput.id) {
      query = query.where((d: any) => d.id.eq(documentWhereUniqueInput.id!));
    } else if (documentWhereUniqueInput.sid !== undefined) {
      query = query.where((d: any) => d.sid.eq(documentWhereUniqueInput.sid!));
    } else {
      query = query.where(documentWhereUniqueInput);
    }
    if (!includeDeleted) {
      query = query.where((d: any) => d.deletedAt.isNull());
    }
    const row = await (query as any).include('author').first();
    return decryptDocumentRow(this.prisma8, this.tenantCrypto, row);
  }

  async documents(params: {
    skip?: number;
    take?: number;
    cursor?: { id?: string };
    where?: unknown;
    orderBy?: unknown;
    select?: string[];
    includeContent?: boolean;
  }): Promise<Array<Record<string, unknown>>> {
    const { skip, take, where, orderBy, select, includeContent = false } = params;
    type DocumentQueryChain = {
      where: (filter: unknown) => DocumentQueryChain;
      offset: (n: number) => DocumentQueryChain;
      limit: (n: number) => DocumentQueryChain;
      orderBy: (order: unknown) => DocumentQueryChain;
      select?: (...cols: string[]) => DocumentQueryChain;
      include: (rel: 'author') => {
        all: () => Promise<Array<Record<string, unknown>>>;
      };
    };
    let query = this.prisma8.orm.public
      .Document as unknown as DocumentQueryChain;
    if (where) {
      query = query.where(where);
    }
    query = query.where(
      (d: { deletedAt: { isNull: () => unknown } }) => d.deletedAt.isNull(),
    );
    if (skip !== undefined) query = query.offset(skip);
    if (take !== undefined) query = query.limit(take);
    if (orderBy) query = query.orderBy(orderBy);

    // F-BE-1: Document Listing Column Projection
    // When includeContent is false (default for listings / myDocuments), select only necessary metadata fields
    // and skip reading and AES-GCM decrypting `content` (JSONB) and `rawContent` (markdown).
    if (select && Array.isArray(select) && typeof query.select === 'function') {
      query = query.select(...select);
      const rows = (await query.include('author').all()) || [];
      return rows;
    } else if (!includeContent) {
      const metadataFields = [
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
      ];
      if (typeof query.select === 'function') {
        query = query.select(...metadataFields);
      }
      const rows = (await query.include('author').all()) || [];
      return rows;
    }

    const rows = (await query.include('author').all()) || [];
    return Promise.all(
      rows.map((r) => decryptDocumentRow(this.prisma8, this.tenantCrypto, r)),
    );
  }

  async createDocument(data: any): Promise<any> {
    let name = data.name;

    if (!name || name === 'Untitled') {
      let existingDocs: any[] = [];
      try {
        existingDocs = await this.prisma8.orm.public.Document
          .where({ projectId: data.projectId })
          .all();
      } catch {
        existingDocs = [];
      }

      let maxNum = 0;
      for (const doc of existingDocs || []) {
        if (!doc?.name) continue;
        const match = (doc.name as string).match(/^Doc_(\d+)$/);
        if (match && match[1]) {
          const num = parseInt(match[1], 10);
          if (num > maxNum) maxNum = num;
        }
      }
      name = `Doc_${maxNum + 1}`;
    }

    if (data.rawContent && !data.content) {
      data.content = await markdownToBlocks(data.rawContent as string);
    } else if (data.content && !data.rawContent) {
      data.rawContent = await blocksToMarkdown(data.content as Block[]);
    }

    if (data.content !== undefined && data.content !== null) {
      data.content = sanitizeJson(data.content);
    }

    const plainContent = data.content;
    const encryptedData = await encryptDocumentWritePayload(
      this.prisma8,
      this.tenantCrypto,
      data.projectId as string | undefined,
      data as Record<string, unknown>,
    );

    const rawDoc = await (this.prisma8.orm.public.Document as any).create({
      ...encryptedData,
      name,
    });
    const doc = await decryptDocumentRow(this.prisma8, this.tenantCrypto, rawDoc);

    if (plainContent) {
      const mentionIds = extractDocumentMentions(plainContent as any[]);
      if (mentionIds.length > 0) {
        await this.syncDocumentLinks(
          doc.id as string,
          doc.projectId as string,
          mentionIds,
        );
      }
    }

    await this.notifyDocumentMembers(
      doc,
      doc.authorId as string,
      'DOC_CREATED',
      `created ${doc.name}`,
    );
    return doc;
  }

  async updateDocument(params: {
    where: { id: string; [key: string]: any };
    data: any;
  }): Promise<any> {
    const { data, where } = params;

    if (data.rawContent !== undefined && data.content === undefined) {
      data.content = await markdownToBlocks(data.rawContent as string);
    } else if (data.content !== undefined && data.rawContent === undefined) {
      data.rawContent = await blocksToMarkdown(data.content as Block[]);
    }

    if (data.content !== undefined && data.content !== null) {
      data.content = sanitizeJson(data.content);
    }

    const plainContent = data.content;
    let projectIdForEnc: string | undefined = data.projectId;

    if (data.content !== undefined) {
      let existingQuery: any = this.prisma8.orm.public.Document;
      if (where.id) {
        existingQuery = existingQuery.where((d: any) => d.id.eq(where.id));
      } else {
        existingQuery = existingQuery.where(where);
      }
      const rawExisting = await existingQuery.where((d: any) => d.deletedAt.isNull()).first();
      const existing = await decryptDocumentRow(
        this.prisma8,
        this.tenantCrypto,
        rawExisting,
      );
      if (existing?.projectId) {
        projectIdForEnc = existing.projectId;
      }

      if (existing) {
        const incomingJson = JSON.stringify(data.content);
        const storedJson = JSON.stringify(existing.content);

        if (incomingJson === storedJson) {
          let fullQuery: any = this.prisma8.orm.public.Document;
          if (where.id) {
            fullQuery = fullQuery.where((d: any) => d.id.eq(where.id));
          } else {
            fullQuery = fullQuery.where(where);
          }
          const unchanged = await (fullQuery as any)
            .where((d: any) => d.deletedAt.isNull())
            .include('author')
            .first();
          return decryptDocumentRow(this.prisma8, this.tenantCrypto, unchanged);
        }
      }
    }

    const encryptedPatch = await encryptDocumentWritePayload(
      this.prisma8,
      this.tenantCrypto,
      projectIdForEnc,
      data as Record<string, unknown>,
    );

    let updateQuery: any = this.prisma8.orm.public.Document;
    if (where.id) {
      updateQuery = updateQuery.where((d: any) => d.id.eq(where.id));
    } else {
      updateQuery = updateQuery.where(where);
    }
    const rawUpdatedDoc = await updateQuery.update(encryptedPatch);
    const updatedDoc = await decryptDocumentRow(
      this.prisma8,
      this.tenantCrypto,
      rawUpdatedDoc,
    );

    if (plainContent !== undefined && updatedDoc) {
      const mentionIds = extractDocumentMentions(plainContent as any[]);
      await this.syncDocumentLinks(
        updatedDoc.id as string,
        updatedDoc.projectId as string,
        mentionIds,
      );
    }

    const actorId = (data.updatedBy as string) || (data.authorId as string);
    if (actorId && updatedDoc) {
      await this.notifyDocumentMembers(
        updatedDoc,
        actorId,
        'DOC_UPDATED',
        `updated ${updatedDoc.name}`,
      );
    }

    if (updatedDoc) {
      const shareToken: unknown = updatedDoc.shareToken;
      const projectId: unknown = updatedDoc.projectId;
      if (typeof shareToken === 'string') {
        this.clearPublicDocumentCache(shareToken);
      }
      if (typeof projectId === 'string') {
        this.clearDocumentGraphCache(projectId);
      }
    }

    return updatedDoc;
  }

  async syncDocumentBlocks(
    docId: string,
    clientVersion: number,
    changes: EditorChange[],
    userId: string,
  ): Promise<any> {
    const updatedDoc = await (this.prisma8 as any).transaction(async (tx: any) => {
      let query: any = tx.orm?.public?.Document
        ? tx.orm.public.Document.where({ id: docId })
        : tx.document;
      let dbDoc: any;

      if (tx.orm?.public?.Document) {
        if (typeof query.forUpdate === 'function') {
          query = query.forUpdate();
        }
        dbDoc = await query.first();
      } else if (tx.$queryRaw) {
        const docs = await tx.$queryRaw`SELECT * FROM "Document" WHERE id = ${docId} FOR UPDATE`;
        dbDoc = docs?.[0];
      }

      if (!dbDoc) {
        throw new NotFoundException('Document not found');
      }

      if (clientVersion !== dbDoc.version) {
        throw new GraphQLError('Conflict Exception', {
          extensions: {
            code: 'CONFLICT',
            response: {
              currentDoc: dbDoc,
              version: dbDoc.version,
            },
          },
        });
      }

      const operationsToCreate: {
        docId: string;
        blockId: string;
        userId: string;
        opType: OperationType;
        beforeData: any;
        afterData: any;
      }[] = [];
      const decryptedDbDoc = await decryptDocumentRow(
        this.prisma8,
        this.tenantCrypto,
        dbDoc,
      );
      const currentBlocks = [
        ...((decryptedDbDoc.content as unknown as (EditorBlock | null)[]) || []),
      ];

      const blockIndexMap = new Map<string, number>();
      for (let i = 0; i < currentBlocks.length; i++) {
        const block = currentBlocks[i];
        if (block) {
          blockIndexMap.set(block.id, i);
        }
      }

      for (const change of changes) {
        const id = change.id;
        const idx = blockIndexMap.get(id);

        if (idx === undefined) {
          if (!change._deleted) {
            currentBlocks.push(change);
            blockIndexMap.set(id, currentBlocks.length - 1);
            operationsToCreate.push({
              docId,
              blockId: id,
              userId,
              opType: 'insert',
              beforeData: null,
              afterData: change,
            });
          }
        } else {
          const beforeData = currentBlocks[idx];
          if (change._deleted) {
            currentBlocks[idx] = null;
            blockIndexMap.delete(id);
            operationsToCreate.push({
              docId,
              blockId: id,
              userId,
              opType: 'delete',
              beforeData,
              afterData: null,
            });
          } else {
            currentBlocks[idx] = change;
            operationsToCreate.push({
              docId,
              blockId: id,
              userId,
              opType: 'update',
              beforeData,
              afterData: change,
            });
          }
        }
      }

      if (operationsToCreate.length === 0) return dbDoc;

      const finalBlocks = currentBlocks.filter((b) => b !== null);
      const mappedOps = operationsToCreate.map((op) => ({
        docId: op.docId,
        blockId: op.blockId,
        userId: op.userId,
        opType: op.opType,
        beforeData: sanitizeJson(op.beforeData),
        afterData: sanitizeJson(op.afterData),
      }));

      if (tx.orm?.public?.DocumentOperation) {
        if (typeof tx.orm.public.DocumentOperation.createAll === 'function') {
          await tx.orm.public.DocumentOperation.createAll(mappedOps);
        } else {
          for (const op of mappedOps) {
            await tx.orm.public.DocumentOperation.create(op);
          }
        }
      } else if (tx.documentOperation?.createMany) {
        await tx.documentOperation.createMany({ data: mappedOps });
      }

      const rawUpdateData = {
        content: sanitizeJson(finalBlocks),
        version: dbDoc.version + 1,
        updatedBy: userId,
      };
      const updateData = await encryptDocumentWritePayload(
        this.prisma8,
        this.tenantCrypto,
        dbDoc.projectId as string | undefined,
        rawUpdateData,
      );

      if (tx.orm?.public?.Document) {
        const res = await tx.orm.public.Document.where({ id: docId }).update(updateData);
        return decryptDocumentRow(this.prisma8, this.tenantCrypto, res);
      }
      const res = await tx.document.update({
        where: { id: docId },
        data: updateData,
      });
      return decryptDocumentRow(this.prisma8, this.tenantCrypto, res);
    });

    let existingNotification: any = null;
    try {
      existingNotification = await (this.prisma8.orm.public.Notification as any)
        .where({
          actorId: userId,
          docId: docId,
          _type: 'DOC_UPDATED',
        })
        .first();
    } catch {
      existingNotification = null;
    }

    if (!existingNotification && updatedDoc) {
      await this.notifyDocumentMembers(
        updatedDoc,
        userId,
        'DOC_UPDATED',
        `updated ${updatedDoc.name}`,
      );
    }

    return updatedDoc;
  }

  async deleteDocument(
    where: { id?: string; [key: string]: any },
    userId?: string,
  ): Promise<any> {
    let query: any = this.prisma8.orm.public.Document;
    if (where.id) {
      query = query.where((d: any) => d.id.eq(where.id!));
    } else {
      query = query.where(where);
    }
    const doc = await query.update({
      deletedAt: new Date(),
    });

    if (userId && doc) {
      await this.notifyDocumentMembers(
        doc,
        userId,
        'DOC_UPDATED',
        `deleted ${doc.name}`,
      );
    }

    if (doc) {
      const shareToken: unknown = doc.shareToken;
      const projectId: unknown = doc.projectId;
      if (typeof shareToken === 'string') {
        this.clearPublicDocumentCache(shareToken);
      }
      if (typeof projectId === 'string') {
        this.clearDocumentGraphCache(projectId);
      }
    }

    return doc;
  }

  async restoreDocument(
    where: { id?: string; [key: string]: any },
    userId?: string,
  ): Promise<any> {
    let query: any = this.prisma8.orm.public.Document;
    if (where.id) {
      query = query.where((d: any) => d.id.eq(where.id!));
    } else {
      query = query.where(where);
    }
    const doc = await query.update({
      deletedAt: null,
    });

    if (userId && doc) {
      await this.notifyDocumentMembers(
        doc,
        userId,
        'DOC_UPDATED',
        `restored ${doc.name}`,
      );
    }

    return doc;
  }

  async deletedDocuments(organizationId: string): Promise<any[]> {
    void organizationId;
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    return ((this.prisma8.orm.public.Document
      .where((d: any) => d.deletedAt.isNotNull())
      .where((d: any) => d.deletedAt.gte(cutoff))) as any)
      .include('author')
      .all();
  }

  async purgeExpiredDocuments(): Promise<number> {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const result: any = await this.prisma8.orm.public.Document
      .where((d: any) => d.deletedAt.lte(cutoff))
      .deleteAll();
    return result?.count ?? (Array.isArray(result) ? result.length : (typeof result === 'number' ? result : 0));
  }

  async purgeExpiredDocumentOperations(): Promise<number> {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const result: any = await this.prisma8.orm.public.DocumentOperation
      .where((op: any) => op.createdAt.lte(cutoff))
      .deleteAll();
    return result?.count ?? (Array.isArray(result) ? result.length : (typeof result === 'number' ? result : 0));
  }

  async syncDocumentLinks(
    sourceId: string,
    projectId: string,
    newTargetIds: string[],
  ): Promise<void> {
    const existingLinks = await this.prisma8.orm.public.DocumentLink
      .where({ sourceId })
      .all();

    const existingTargetIds: string[] = (existingLinks || []).map((link: any) => link.targetId as string);
    const existingTargetIdsSet = new Set(existingTargetIds);
    const newTargetIdsSet = new Set(newTargetIds);

    const toAdd = newTargetIds.filter((id) => !existingTargetIdsSet.has(id));
    const toRemove = existingTargetIds.filter((id) => !newTargetIdsSet.has(id));

    if (toRemove.length > 0) {
      await (this.prisma8.orm.public.DocumentLink as any)
        .where({
          sourceId,
          targetId: { in: toRemove },
        })
        .deleteAll();
    }

    if (toAdd.length > 0) {
      await (this.prisma8.orm.public.DocumentLink as any).createAll(
        toAdd.map((targetId) => ({
          sourceId,
          targetId,
          projectId,
        })),
      );
    }
  }

  private documentGraphCache = new Map<
    string,
    { data: DocumentGraph; expiresAt: number }
  >();

  private publicDocCache = new Map<
    string,
    { data: Record<string, unknown>; expiresAt: number }
  >();

  clearDocumentGraphCache(projectId?: string) {
    if (!projectId) {
      this.documentGraphCache.clear();
      return;
    }
    for (const key of this.documentGraphCache.keys()) {
      if (key.startsWith(`${projectId}:`)) {
        this.documentGraphCache.delete(key);
      }
    }
  }

  clearPublicDocumentCache(shareToken?: string) {
    if (shareToken) {
      this.publicDocCache.delete(shareToken);
    } else {
      this.publicDocCache.clear();
    }
  }

  async getDocumentGraph(projectId: string, workspaceId: string) {
    const cacheKey = `${projectId}:${workspaceId}`;
    const cached = this.documentGraphCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const data = await buildUnifiedKnowledgeGraph(
      this.prisma8,
      projectId,
      workspaceId,
      this.tenantCrypto,
    );

    this.documentGraphCache.set(cacheKey, {
      data,
      expiresAt: Date.now() + 30_000, // 30s TTL
    });

    return data;
  }

  async getDocumentBacklinks(documentId: string): Promise<any[]> {
    const links = await (this.prisma8.orm.public.DocumentLink as any)
      .where({ targetId: documentId })
      .include('source')
      .all();

    return (links || []).map((link: any) => link.source);
  }

  async getDocumentOutgoingLinks(documentId: string): Promise<any[]> {
    const links = await (this.prisma8.orm.public.DocumentLink as any)
      .where({ sourceId: documentId })
      .include('target')
      .all();

    return (links || []).map((link: any) => link.target);
  }

  async generateShareLink(id: string): Promise<string> {
    const existing = await this.prisma8.orm.public.Document
      .where({ id })
      .first();

    const token = existing?.shareToken ?? randomUUID();

    await this.prisma8.orm.public.Document
      .where({ id })
      .update({ isPublic: true, shareToken: token });

    return `${APP_URL}/share/${token}`;
  }

  async revokeShareLink(id: string): Promise<boolean> {
    const doc = await this.prisma8.orm.public.Document.where({ id }).first();
    if (doc?.shareToken) {
      this.clearPublicDocumentCache(doc.shareToken);
    }
    await this.prisma8.orm.public.Document
      .where({ id })
      .update({ isPublic: false, shareToken: null });
    return true;
  }

  async publicDocument(shareToken: string): Promise<any | null> {
    const cached = this.publicDocCache.get(shareToken);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const row = await (this.prisma8.orm.public.Document as any)
      .where({ shareToken, isPublic: true, deletedAt: null })
      .include('author')
      .first();
    const decrypted = await decryptDocumentRow(this.prisma8, this.tenantCrypto, row);

    if (decrypted) {
      this.publicDocCache.set(shareToken, {
        data: decrypted,
        expiresAt: Date.now() + 60_000, // 60s TTL
      });
    }

    return decrypted;
  }

  private async notifyDocumentMembers(
    doc: any,
    actorId: string,
    type: string,
    message: string,
  ) {
    let project: any = null;
    if (doc?.projectId) {
      project = await this.prisma8.orm.public.Project
        .where({ id: doc.projectId })
        .first();
    } else {
      project = await this.prisma8.orm.public.Project.first();
    }

    if (project) {
      const members = await this.prisma8.orm.public.Member
        .where({ organizationId: project.organizationId })
        .all();

      const recipientIds: string[] = [];
      for (const m of (members || [])) {
        if (m.userId !== actorId) {
          recipientIds.push(m.userId);
        }
      }

      await this.notificationService.createNotifications(
        {
          actorId,
          type,
          projectId: doc.projectId,
          docId: doc.id,
          docName: doc.name,
          action: 'updated',
          message,
        },
        recipientIds,
      );
    }
  }
}
