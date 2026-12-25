import type {
  ActorContext,
  BookmarkEntity,
  DocumentEntity,
  DocumentGraphEntity,
} from '@logyx/core';
import { GraphQLError } from 'graphql';
import {
  runKernelCommand,
  runKernelQuery,
  toActorForWorkspace,
  type LocalGraphQLContext,
  type ResolverModule,
} from '../context.js';

interface CreateDocumentInputShape {
  readonly name: string;
  readonly projectId: string;
  readonly folderId?: string | null;
  readonly content?: unknown;
  readonly rawContent?: string | null;
}

interface UpdateDocumentInputShape {
  readonly id: string;
  readonly name?: string;
  readonly content?: unknown;
  readonly rawContent?: string | null;
  readonly projectId?: string;
  readonly folderId?: string | null;
}

interface RenameDocumentInputShape {
  readonly id: string;
  readonly name: string;
}

interface ReorderDocumentInputShape {
  readonly id: string;
  readonly order: number;
}

interface SyncDocumentBlocksInputShape {
  readonly docId: string;
  readonly clientVersion: number;
  readonly changes: unknown[];
}

const ANONYMOUS_LOCAL_ACTOR: ActorContext = {
  userId: 'anonymous',
  name: 'Anonymous',
  email: null,
  emailVerified: false,
  activeOrganizationId: null,
  mode: 'local',
  readOnly: true,
};

async function assertUnlockedForEdit(
  context: LocalGraphQLContext,
  docId: string,
): Promise<void> {
  const lockOwner = context.presenceState.getLockOwner(docId);
  if (lockOwner && lockOwner !== context.actor.userId) {
    await runKernelQuery<DocumentEntity | null>(context, 'documents.findOne', {
      id: docId,
    });
    throw new GraphQLError('Document is locked by another user', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
}

export const documentsBookmarksResolvers: ResolverModule = {
  Query: {
    myDocuments: (_parent, args, context): Promise<DocumentEntity[]> => {
      const workspaceId = String(args.workspaceId);
      const projectId = args.projectId ? String(args.projectId) : undefined;
      return runKernelQuery<DocumentEntity[]>(
        context,
        'documents.list',
        { workspaceId, projectId, includeContent: false },
        toActorForWorkspace(context, workspaceId),
      );
    },
    document: (_parent, args, context): Promise<DocumentEntity | null> =>
      runKernelQuery<DocumentEntity | null>(context, 'documents.findOne', {
        id: String(args.id),
      }),
    documentBySid: (_parent, args, context): Promise<DocumentEntity | null> =>
      runKernelQuery<DocumentEntity | null>(context, 'documents.findBySid', {
        sid: Number(args.sid),
      }),
    deletedDocuments: (_parent, args, context): Promise<DocumentEntity[]> => {
      const workspaceId = String(args.workspaceId);
      return runKernelQuery<DocumentEntity[]>(
        context,
        'documents.deleted',
        { workspaceId },
        toActorForWorkspace(context, workspaceId),
      );
    },
    documentGraph: (_parent, args, context): Promise<DocumentGraphEntity> => {
      const workspaceId = String(args.workspaceId);
      return runKernelQuery<DocumentGraphEntity>(
        context,
        'documents.graph',
        { workspaceId, projectId: String(args.projectId) },
        toActorForWorkspace(context, workspaceId),
      );
    },
    documentBacklinks: (_parent, args, context): Promise<DocumentEntity[]> =>
      runKernelQuery<DocumentEntity[]>(context, 'documents.backlinks', {
        documentId: String(args.documentId),
      }),
    documentOutgoingLinks: (
      _parent,
      args,
      context,
    ): Promise<DocumentEntity[]> =>
      runKernelQuery<DocumentEntity[]>(context, 'documents.outgoingLinks', {
        documentId: String(args.documentId),
      }),
    publicDocument: (
      _parent,
      args,
      context,
    ): Promise<DocumentEntity | null> =>
      runKernelQuery<DocumentEntity | null>(
        context,
        'documents.publicByToken',
        { shareToken: String(args.shareToken) },
        ANONYMOUS_LOCAL_ACTOR,
      ),
    myBookmarks: (_parent, args, context): Promise<BookmarkEntity[]> => {
      const projectId = args.projectId ? String(args.projectId) : undefined;
      return runKernelQuery<BookmarkEntity[]>(context, 'bookmarks.listMine', {
        ...(projectId ? { projectId } : {}),
      });
    },
  },
  Mutation: {
    createDocument: (_parent, args, context): Promise<DocumentEntity> => {
      const input = args.createDocumentInput as CreateDocumentInputShape;
      return runKernelCommand<DocumentEntity>(context, 'documents.create', {
        name: input.name,
        projectId: input.projectId,
        ...(input.folderId !== undefined ? { folderId: input.folderId } : {}),
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.rawContent !== undefined
          ? { rawContent: input.rawContent ?? undefined }
          : {}),
      });
    },
    renameDocument: (_parent, args, context): Promise<DocumentEntity> => {
      const input = args.renameDocumentInput as RenameDocumentInputShape;
      return runKernelCommand<DocumentEntity>(context, 'documents.rename', {
        id: input.id,
        name: input.name,
      });
    },
    updateDocument: async (
      _parent,
      args,
      context,
    ): Promise<DocumentEntity> => {
      const input = args.updateDocumentInput as UpdateDocumentInputShape;
      if (input.content !== undefined || input.rawContent !== undefined) {
        await assertUnlockedForEdit(context, input.id);
      }
      return runKernelCommand<DocumentEntity>(context, 'documents.update', {
        id: input.id,
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.rawContent !== undefined
          ? { rawContent: input.rawContent }
          : {}),
        ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
        ...(input.folderId !== undefined ? { folderId: input.folderId } : {}),
      });
    },
    removeDocument: (_parent, args, context): Promise<DocumentEntity> =>
      runKernelCommand<DocumentEntity>(context, 'documents.softDelete', {
        id: String(args.id),
      }),
    moveDocument: (_parent, args, context): Promise<DocumentEntity> =>
      runKernelCommand<DocumentEntity>(context, 'documents.move', {
        id: String(args.id),
        folderId: (args.folderId as string | null | undefined) ?? null,
      }),
    reorderDocuments: (_parent, args, context): Promise<DocumentEntity[]> => {
      const workspaceId = String(args.workspaceId);
      const items = args.input as ReorderDocumentInputShape[];
      return runKernelCommand<DocumentEntity[]>(
        context,
        'documents.reorder',
        { workspaceId, items },
        toActorForWorkspace(context, workspaceId),
      );
    },
    restoreDocument: (_parent, args, context): Promise<DocumentEntity> =>
      runKernelCommand<DocumentEntity>(context, 'documents.restore', {
        id: String(args.id),
      }),
    syncDocumentLinks: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'documents.syncLinks', {
        sourceId: String(args.sourceId),
        projectId: String(args.projectId),
        newTargetIds: (args.newTargetIds as string[]) ?? [],
      }),
    syncDocumentBlocks: async (
      _parent,
      args,
      context,
    ): Promise<DocumentEntity> => {
      const input = args.input as SyncDocumentBlocksInputShape;
      await assertUnlockedForEdit(context, input.docId);
      return runKernelCommand<DocumentEntity>(context, 'documents.syncBlocks', {
        docId: input.docId,
        clientVersion: input.clientVersion,
        changes: input.changes,
      });
    },
    generateShareLink: (_parent, args, context): Promise<string> =>
      runKernelCommand<string>(context, 'documents.generateShareLink', {
        id: String(args.id),
      }),
    revokeShareLink: (_parent, args, context): Promise<boolean> =>
      runKernelCommand<boolean>(context, 'documents.revokeShareLink', {
        id: String(args.id),
      }),
    toggleBookmark: async (_parent, args, context): Promise<boolean> => {
      const result = await runKernelCommand<{ bookmarked: boolean }>(
        context,
        'bookmarks.toggle',
        { documentId: String(args.documentId) },
      );
      return result.bookmarked;
    },
  },
  Types: {
    Document: {
      author: async (parent, _args, context): Promise<unknown> => {
        const doc = parent as DocumentEntity;
        if (doc.author) {
          return doc.author;
        }
        return context.runtime.persistence.repositories.users.findById(
          doc.authorId,
        );
      },
      content: (parent): unknown => {
        const doc = parent as DocumentEntity;
        return doc.content ?? null;
      },
    },
    Bookmark: {
      document: async (parent, _args, context): Promise<unknown> => {
        const bookmark = parent as BookmarkEntity;
        if (bookmark.document) {
          return bookmark.document;
        }
        return context.runtime.persistence.repositories.documents.findById(
          bookmark.documentId,
          { includeDeleted: true },
        );
      },
    },
  },
};
