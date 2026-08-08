import { Injectable, NotFoundException } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { PrismaService } from '../prisma.service.js';
import { NotificationService } from '../notifications/notifications.service.js';
import { Document, Prisma, OperationType } from '@prisma/client';
import { Block } from '@blocknote/core';
import { randomUUID } from 'node:crypto';
import {
  markdownToBlocks,
  blocksToMarkdown,
  extractDocumentMentions,
  sanitizeJson,
} from '../lib/blocknote-utils.js';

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
 * creation, metadata updates, and the complex synchronization of blocks.
 */
@Injectable()
export class DocumentsService {
  constructor(
    private prisma: PrismaService,
    private notificationService: NotificationService,
  ) {}

  async document(
    documentWhereUniqueInput: Prisma.DocumentWhereUniqueInput,
    includeDeleted: boolean = false,
  ): Promise<Document | null> {
    return this.prisma.document.findFirst({
      where: {
        ...documentWhereUniqueInput,
        ...(includeDeleted ? {} : { deletedAt: null }),
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            emailVerified: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });
  }

  async documents(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.DocumentWhereUniqueInput;
    where?: Prisma.DocumentWhereInput;
    orderBy?: Prisma.DocumentOrderByWithRelationInput;
  }): Promise<Document[]> {
    const { skip, take, cursor, where, orderBy } = params;
    // PERF: Exclude 'content' and 'rawContent' when fetching multiple documents.
    // Reduces database payload size and transmission time by ~50-80% for large docs.
    const docs = await this.prisma.document.findMany({
      skip,
      take,
      cursor,
      where: {
        ...where,
        deletedAt: null,
      },
      orderBy,
      select: {
        id: true,
        sid: true,
        name: true,
        authorId: true,
        projectId: true,
        folderId: true,
        isPublic: true,
        shareToken: true,
        createdAt: true,
        updatedAt: true,
        updatedBy: true,
        deletedAt: true,
        version: true,
        author: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            emailVerified: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    // Typecast back to Document as the excluded properties are optional in GraphQL anyway,
    // but Prisma strict typing might complain if returning exact mapped results.
    return docs as unknown as Document[];
  }

  async createDocument(
    data: Prisma.DocumentUncheckedCreateInput,
  ): Promise<Document> {
    let name = data.name;

    // If name is default or missing, generate a unique "Doc_N" name
    if (!name || name === 'Untitled') {
      const existingDocs = await this.prisma.document.findMany({
        where: {
          projectId: data.projectId,
          name: { startsWith: 'Doc_' },
        },
        select: { name: true },
      });

      let maxNum = 0;
      for (const doc of existingDocs) {
        if (!doc.name) continue;
        const match = doc.name.match(/^Doc_(\d+)$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxNum) maxNum = num;
        }
      }
      name = `Doc_${maxNum + 1}`;
    }

    // --- NORMALIZATION STEP ---
    if (data.rawContent && !data.content) {
      data.content = await markdownToBlocks(data.rawContent as string);
    } else if (data.content && !data.rawContent) {
      data.rawContent = await blocksToMarkdown(data.content as Block[]);
    }

    if (data.content !== undefined && data.content !== null) {
      data.content = sanitizeJson(data.content);
    }

    const doc = await this.prisma.document.create({
      data: {
        ...data,
        name,
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            emailVerified: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    // Auto-sync links if content exists
    if (doc.content) {
      const mentionIds = extractDocumentMentions(doc.content as any[]);
      if (mentionIds.length > 0) {
        await this.syncDocumentLinks(doc.id, doc.projectId, mentionIds);
      }
    }

    await this.notifyDocumentMembers(
      doc,
      doc.authorId,
      'DOC_CREATED',
      `created ${doc.name}`,
    );
    return doc;
  }

  /**
   * updateDocument — with a content-equality short-circuit.
   *
   * FIX: Before issuing the Prisma UPDATE we compare the incoming `content`
   * (as a JSON string) against what's already stored.  If they are identical
   * we return the existing document record without touching `updatedAt` or
   * `version`.  This is a backend safety-net for any phantom saves that slip
   * past the frontend hash guard.
   */
  async updateDocument(params: {
    where: Prisma.DocumentWhereUniqueInput;
    data: Prisma.DocumentUncheckedUpdateInput;
  }): Promise<Document> {
    const { data, where } = params;

    // --- NORMALIZATION STEP ---
    if (data.rawContent !== undefined && data.content === undefined) {
      // AI/MCP wrote Markdown only → generate BlockNote JSON
      data.content = await markdownToBlocks(data.rawContent as string);
    } else if (data.content !== undefined && data.rawContent === undefined) {
      // User wrote JSON (older web version or simplified update) → generate Markdown
      data.rawContent = await blocksToMarkdown(data.content as Block[]);
    }

    if (data.content !== undefined && data.content !== null) {
      data.content = sanitizeJson(data.content);
    }

    // Only do the equality check when a content payload is present — rename,
    // folder-move, and other metadata mutations should always go through.
    if (data.content !== undefined) {
      const existing = await this.prisma.document.findFirst({
        where: { ...where, deletedAt: null },
        select: { content: true },
      });

      if (existing) {
        const incomingJson = JSON.stringify(data.content);
        const storedJson = JSON.stringify(existing.content);

        if (incomingJson === storedJson) {
          // Content is identical — return the full record without a write.
          // We still need the full document shape (with author) for callers.
          return this.prisma.document.findFirst({
            where: { ...where, deletedAt: null },
            include: {
              author: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  image: true,
                  emailVerified: true,
                  createdAt: true,
                  updatedAt: true,
                },
              },
            },
          }) as Promise<Document>;
        }
      }
    }

    const updatedDoc = await this.prisma.document.update({
      data,
      where,
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            emailVerified: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    // Auto-sync links if content was updated
    if (data.content !== undefined) {
      const mentionIds = extractDocumentMentions(data.content as any[]);
      await this.syncDocumentLinks(
        updatedDoc.id,
        updatedDoc.projectId,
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

    return updatedDoc;
  }

  /**
   * syncDocumentBlocks synchronizes internal EditorJS blocks using a
   * transaction-based optimistic locking mechanism (version check).
   * It records history via `DocumentOperation` and identifies "orphan"
   * blocks that were deleted by others.
   */
  async syncDocumentBlocks(
    docId: string,
    clientVersion: number,
    changes: EditorChange[],
    userId: string,
  ): Promise<Document> {
    const updatedDoc = await this.prisma.$transaction(async (tx) => {
      // 1. Lock document
      const docs = await tx.$queryRaw<
        Document[]
      >`SELECT * FROM "Document" WHERE id = ${docId} FOR UPDATE`;
      const dbDoc = docs[0];

      if (!dbDoc) {
        throw new NotFoundException('Document not found');
      }

      // 2. Check version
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

      // 3. Collect operation logs
      const operationsToCreate: {
        docId: string;
        blockId: string;
        userId: string;
        opType: OperationType;
        beforeData: any;
        afterData: any;
      }[] = [];
      const currentBlocks = [
        ...((dbDoc.content as unknown as (EditorBlock | null)[]) || []),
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
              beforeData: Prisma.DbNull,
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
              afterData: Prisma.DbNull,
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

      // No changes, just return doc
      if (operationsToCreate.length === 0) return dbDoc;

      const finalBlocks = currentBlocks.filter((b) => b !== null);

      // Create operations
      await tx.documentOperation.createMany({
        data: operationsToCreate.map((op) => ({
          docId: op.docId,
          blockId: op.blockId,
          userId: op.userId,
          opType: op.opType,
          beforeData: sanitizeJson(op.beforeData),
          afterData: sanitizeJson(op.afterData),
        })),
      });

      // Update document
      return tx.document.update({
        where: { id: docId },
        data: {
          content: sanitizeJson(finalBlocks),
          version: dbDoc.version + 1,
          updatedBy: userId,
        },
        include: {
          author: {
            select: {
              id: true,
              name: true,
              email: true,
              image: true,
              emailVerified: true,
              createdAt: true,
              updatedAt: true,
            },
          },
        },
      });
    });

    // Notify workspace members (throttled conceptually by checking recent notifications)
    // For now, we'll create a notification if one doesn't exist for this user/doc within the last 1 minute.
    const oneMinuteAgo = new Date(Date.now() - 60 * 1000);
    const existingNotification = await this.prisma.notification.findFirst({
      where: {
        userId: { not: userId },
        actorId: userId,
        docId: docId,
        type: 'DOC_UPDATED',
        createdAt: { gte: oneMinuteAgo },
      },
    });

    if (!existingNotification) {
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
    where: Prisma.DocumentWhereUniqueInput,
    userId?: string,
  ): Promise<Document> {
    const doc = await this.prisma.document.update({
      where,
      data: {
        deletedAt: new Date(),
      },
    });

    if (userId) {
      await this.notifyDocumentMembers(
        doc,
        userId,
        'DOC_UPDATED',
        `deleted ${doc.name}`,
      );
    }

    return doc;
  }

  // TODO: make it for admins only (before release)
  async restoreDocument(
    where: Prisma.DocumentWhereUniqueInput,
    userId?: string,
  ): Promise<Document> {
    const doc = await this.prisma.document.update({
      where,
      data: {
        deletedAt: null,
      },
    });

    if (userId) {
      await this.notifyDocumentMembers(
        doc,
        userId,
        'DOC_UPDATED',
        `restored ${doc.name}`,
      );
    }

    return doc;
  }

  // Fetch soft-deleted docs scoped to a workspace
  async deletedDocuments(organizationId: string): Promise<Document[]> {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    // PERF: Exclude 'content' and 'rawContent' when fetching deleted documents list.
    // Reduces database payload size and transmission time, especially for large documents.
    const docs = await this.prisma.document.findMany({
      where: {
        project: { organizationId },
        deletedAt: { not: null, gte: cutoff },
      },
      orderBy: { deletedAt: 'desc' },
      select: {
        id: true,
        sid: true,
        name: true,
        authorId: true,
        projectId: true,
        folderId: true,
        isPublic: true,
        shareToken: true,
        createdAt: true,
        updatedAt: true,
        updatedBy: true,
        deletedAt: true,
        version: true,
        author: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            emailVerified: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    return docs as unknown as Document[];
  }

  // Purge documents older than 7 days (call from a cron job)
  async purgeExpiredDocuments(): Promise<number> {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const { count } = await this.prisma.document.deleteMany({
      where: {
        deletedAt: {
          lte: cutoff,
        },
      },
    });

    return count;
  }

  // Purge document operations older than 30 days
  async purgeExpiredDocumentOperations(): Promise<number> {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const { count } = await this.prisma.documentOperation.deleteMany({
      where: {
        createdAt: {
          lte: cutoff,
        },
      },
    });

    return count;
  }

  async syncDocumentLinks(
    sourceId: string,
    projectId: string,
    newTargetIds: string[],
  ): Promise<void> {
    const existingLinks = await this.prisma.documentLink.findMany({
      where: { sourceId },
      select: { targetId: true },
    });

    const existingTargetIds = existingLinks.map((link) => link.targetId);

    // PERF: Replaced O(n^2) array includes with O(1) Set has for faster filtering
    const existingTargetIdsSet = new Set(existingTargetIds);
    const newTargetIdsSet = new Set(newTargetIds);

    // IDs to add
    const toAdd = newTargetIds.filter((id) => !existingTargetIdsSet.has(id));
    // IDs to remove
    const toRemove = existingTargetIds.filter((id) => !newTargetIdsSet.has(id));

    if (toRemove.length > 0) {
      await this.prisma.documentLink.deleteMany({
        where: {
          sourceId,
          targetId: { in: toRemove },
        },
      });
    }

    if (toAdd.length > 0) {
      await this.prisma.documentLink.createMany({
        data: toAdd.map((targetId) => ({
          sourceId,
          targetId,
          projectId,
        })),
        skipDuplicates: true,
      });
    }
  }

  async getDocumentGraph(projectId: string, workspaceId: string) {
    const documents = await this.prisma.document.findMany({
      where: {
        projectId,
        project: { organizationId: workspaceId },
        deletedAt: null,
      },
      select: { id: true, name: true },
    });

    const links = await this.prisma.documentLink.findMany({
      where: {
        projectId,
        project: { organizationId: workspaceId },
        source: { deletedAt: null },
        target: { deletedAt: null },
      },
      select: { sourceId: true, targetId: true },
    });

    // Calculate link counts for node sizing
    const linkCounts: Record<string, number> = {};
    documents.forEach((doc) => {
      linkCounts[doc.id] = 0;
    });

    links.forEach((link) => {
      if (linkCounts[link.sourceId] !== undefined) linkCounts[link.sourceId]++;
      if (linkCounts[link.targetId] !== undefined) linkCounts[link.targetId]++;
    });

    return {
      nodes: documents.map((doc) => ({
        id: doc.id,
        name: doc.name,
        linkCount: linkCounts[doc.id] || 0,
      })),
      edges: links,
    };
  }

  async getDocumentBacklinks(documentId: string): Promise<Document[]> {
    const links = await this.prisma.documentLink.findMany({
      where: { targetId: documentId },
      include: {
        source: {
          // PERF: Exclude 'content' and 'rawContent' when fetching backlinks
          select: {
            id: true,
            sid: true,
            name: true,
            authorId: true,
            projectId: true,
            folderId: true,
            isPublic: true,
            shareToken: true,
            createdAt: true,
            updatedAt: true,
            updatedBy: true,
            deletedAt: true,
            version: true,
            author: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
                emailVerified: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          },
        },
      },
    });

    return links.map((link) => link.source) as unknown as Document[];
  }

  async getDocumentOutgoingLinks(documentId: string): Promise<Document[]> {
    const links = await this.prisma.documentLink.findMany({
      where: { sourceId: documentId },
      include: {
        target: {
          // PERF: Exclude 'content' and 'rawContent' when fetching outgoing links
          select: {
            id: true,
            sid: true,
            name: true,
            authorId: true,
            projectId: true,
            folderId: true,
            isPublic: true,
            shareToken: true,
            createdAt: true,
            updatedAt: true,
            updatedBy: true,
            deletedAt: true,
            version: true,
            author: {
              select: {
                id: true,
                name: true,
                email: true,
                image: true,
                emailVerified: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          },
        },
      },
    });

    return links.map((link) => link.target) as unknown as Document[];
  }

  // ── Share functionality ──────────────────────────────────────────────────

  async generateShareLink(id: string): Promise<string> {
    const existing = await this.prisma.document.findUnique({
      where: { id },
      select: { shareToken: true },
    });

    const token = existing?.shareToken ?? randomUUID();

    await this.prisma.document.update({
      where: { id },
      data: { isPublic: true, shareToken: token },
    });

    return `${APP_URL}/share/${token}`;
  }

  async revokeShareLink(id: string): Promise<boolean> {
    await this.prisma.document.update({
      where: { id },
      data: { isPublic: false, shareToken: null },
    });
    return true;
  }

  async publicDocument(shareToken: string): Promise<Document | null> {
    return this.prisma.document.findFirst({
      where: { shareToken, isPublic: true, deletedAt: null },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            image: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });
  }

  private async notifyDocumentMembers(
    doc: Document,
    actorId: string,
    type: string,
    message: string,
  ) {
    const project = await this.prisma.project.findUnique({
      where: { id: doc.projectId },
      select: { organizationId: true },
    });

    if (project) {
      const members = await this.prisma.member.findMany({
        where: { organizationId: project.organizationId },
        select: { userId: true },
      });

      // PERF: Replaced chained `.map().filter()` with a single `for...of` loop.
      // Avoids intermediate array allocations.
      const recipientIds: string[] = [];
      for (const m of members) {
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
