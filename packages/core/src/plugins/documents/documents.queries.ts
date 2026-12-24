import {
  assertDocumentAccess,
  assertWorkspaceRole,
} from '../../auth/workspace-policy.js';
import { assembleKnowledgeGraph } from '../../domain/knowledge-graph.js';
import { NotFoundError, UnauthorizedError } from '../../errors/domain-errors.js';
import type { PluginSetupContext } from '../../kernel/types.js';
import { DOCUMENT_TRASH_EXPIRY_MS } from './documents.commands.js';
import {
  decryptDocumentEntity,
  type DocumentCaches,
} from './documents.crypto.js';
import {
  deletedDocumentsInputSchema,
  documentGraphInputSchema,
  documentIdInputSchema,
  documentSidInputSchema,
  listDocumentsInputSchema,
  publicByTokenInputSchema,
} from './documents.schemas.js';

const GRAPH_CACHE_TTL_MS = 30_000;
const PUBLIC_DOC_CACHE_TTL_MS = 60_000;

export function registerDocumentQueries(
  ctx: PluginSetupContext,
  caches: DocumentCaches,
): void {
  ctx.registerQuery({
    name: 'documents.findOne',
    inputSchema: documentIdInputSchema,
    handler: async (input, actor) => {
      if (!actor) {
        throw new UnauthorizedError('Unauthorized');
      }
      await assertDocumentAccess(
        ctx.adapters.repos.documents,
        ctx.adapters.repos.projects,
        ctx.adapters.repos.memberships,
        input.id,
        actor,
        'viewer',
      );
      const doc = await ctx.adapters.repos.documents.findById(input.id, {
        includeDeleted: false,
      });
      if (!doc) {
        throw new NotFoundError('Document not found');
      }
      return decryptDocumentEntity(
        ctx.adapters.crypto,
        ctx.adapters.repos.projects,
        caches,
        doc,
      );
    },
  });

  ctx.registerQuery({
    name: 'documents.findBySid',
    inputSchema: documentSidInputSchema,
    handler: async (input, actor) => {
      if (!actor) {
        throw new UnauthorizedError('Unauthorized');
      }
      const doc = await ctx.adapters.repos.documents.findBySid(input.sid, {
        includeDeleted: false,
      });
      if (!doc) {
        throw new NotFoundError('Document not found');
      }
      await assertDocumentAccess(
        ctx.adapters.repos.documents,
        ctx.adapters.repos.projects,
        ctx.adapters.repos.memberships,
        doc.id,
        actor,
        'viewer',
      );
      return decryptDocumentEntity(
        ctx.adapters.crypto,
        ctx.adapters.repos.projects,
        caches,
        doc,
      );
    },
  });

  ctx.registerQuery({
    name: 'documents.list',
    inputSchema: listDocumentsInputSchema,
    handler: async (input, actor) => {
      if (!actor) {
        throw new UnauthorizedError('Unauthorized');
      }
      await assertWorkspaceRole(
        ctx.adapters.repos.memberships,
        input.workspaceId,
        actor,
        'viewer',
      );
      const rows = await ctx.adapters.repos.documents.list({
        workspaceId: input.workspaceId,
        projectId: input.projectId,
        skip: input.skip,
        take: input.take,
        includeContent: input.includeContent ?? false,
      });
      if (!input.includeContent) {
        return rows;
      }
      return Promise.all(
        rows.map((row) =>
          decryptDocumentEntity(
            ctx.adapters.crypto,
            ctx.adapters.repos.projects,
            caches,
            row,
          ),
        ),
      );
    },
  });

  ctx.registerQuery({
    name: 'documents.deleted',
    inputSchema: deletedDocumentsInputSchema,
    handler: async (input, actor) => {
      if (!actor) {
        throw new UnauthorizedError('Unauthorized');
      }
      await assertWorkspaceRole(
        ctx.adapters.repos.memberships,
        input.workspaceId,
        actor,
        'admin',
      );
      const since = new Date(
        ctx.adapters.clock.now().getTime() - DOCUMENT_TRASH_EXPIRY_MS,
      );
      return ctx.adapters.repos.documents.listDeletedByWorkspace(
        input.workspaceId,
        since,
      );
    },
  });

  ctx.registerQuery({
    name: 'documents.graph',
    inputSchema: documentGraphInputSchema,
    handler: async (input, actor) => {
      if (!actor) {
        throw new UnauthorizedError('Unauthorized');
      }
      await assertWorkspaceRole(
        ctx.adapters.repos.memberships,
        input.workspaceId,
        actor,
        'viewer',
      );
      const cacheKey = `${input.projectId}:${input.workspaceId}`;
      const now = ctx.adapters.clock.now().getTime();
      const cached = caches.graphCache.get(cacheKey);
      if (cached && cached.expiresAt > now) {
        return cached.data;
      }

      const snapshot = await ctx.adapters.repos.projectGraph.loadSnapshot(
        input.projectId,
        input.workspaceId,
      );
      const decryptedElements = await Promise.all(
        snapshot.boardElements.map(async (el) => ({
          ...el,
          data: await ctx.adapters.crypto.decryptJson(
            'org',
            input.workspaceId,
            'BoardElement.data',
            el.data,
          ),
        })),
      );
      const graph = assembleKnowledgeGraph({
        ...snapshot,
        boardElements: decryptedElements,
      });

      caches.graphCache.set(cacheKey, {
        data: graph,
        expiresAt: now + GRAPH_CACHE_TTL_MS,
      });
      return graph;
    },
  });

  ctx.registerQuery({
    name: 'documents.publicByToken',
    inputSchema: publicByTokenInputSchema,
    allowAnonymous: true,
    handler: async (input) => {
      const now = ctx.adapters.clock.now().getTime();
      const cached = caches.publicDocCache.get(input.shareToken);
      if (cached && cached.expiresAt > now) {
        return cached.data;
      }

      const row = await ctx.adapters.repos.documents.findByShareToken(
        input.shareToken,
      );
      const decrypted = await decryptDocumentEntity(
        ctx.adapters.crypto,
        ctx.adapters.repos.projects,
        caches,
        row,
      );
      if (decrypted) {
        caches.publicDocCache.set(input.shareToken, {
          data: decrypted,
          expiresAt: now + PUBLIC_DOC_CACHE_TTL_MS,
        });
      }
      return decrypted;
    },
  });
}
