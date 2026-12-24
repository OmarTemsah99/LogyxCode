import { assertDocumentAccess } from '../../auth/workspace-policy.js';
import {
  UnauthorizedError,
  ValidationError,
} from '../../errors/domain-errors.js';
import type { PluginSetupContext } from '../../kernel/types.js';
import {
  clearGraphCacheForProject,
  type DocumentCaches,
} from './documents.crypto.js';
import {
  documentRefInputSchema,
  syncDocumentLinksInputSchema,
} from './documents.schemas.js';

export function registerDocumentLinkHandlers(
  ctx: PluginSetupContext,
  caches: DocumentCaches,
): void {
  ctx.registerCommand({
    name: 'documents.syncLinks',
    inputSchema: syncDocumentLinksInputSchema,
    syncEntity: 'documentLink',
    syncOperation: 'upsert',
    extractSyncRecord: (input) => ({
      entityId: input.sourceId,
      operation: 'upsert',
      payload: {
        sourceId: input.sourceId,
        projectId: input.projectId,
        targetIds: input.newTargetIds,
      },
    }),
    handler: async (input, actor) => {
      const { document } = await assertDocumentAccess(
        ctx.adapters.repos.documents,
        ctx.adapters.repos.projects,
        ctx.adapters.repos.memberships,
        input.sourceId,
        actor,
        'member',
      );
      if (document.projectId !== input.projectId) {
        throw new ValidationError('Project mismatch');
      }

      if (input.newTargetIds.length > 0) {
        await Promise.all(
          input.newTargetIds.map((targetId) =>
            assertDocumentAccess(
              ctx.adapters.repos.documents,
              ctx.adapters.repos.projects,
              ctx.adapters.repos.memberships,
              targetId,
              actor,
              'viewer',
            ),
          ),
        );
      }

      const existingLinks = await ctx.adapters.repos.documents.listLinksBySource(
        input.sourceId,
      );
      const existingSet = new Set(existingLinks.map((link) => link.targetId));
      const nextSet = new Set(input.newTargetIds);
      const toAdd = input.newTargetIds.filter((id) => !existingSet.has(id));
      const toRemove = Array.from(existingSet).filter((id) => !nextSet.has(id));

      if (toAdd.length > 0 || toRemove.length > 0) {
        await ctx.adapters.repos.documents.replaceLinks(
          input.sourceId,
          input.projectId,
          toAdd,
          toRemove,
        );
      }
      clearGraphCacheForProject(caches, input.projectId);
      return true;
    },
  });

  ctx.registerQuery({
    name: 'documents.backlinks',
    inputSchema: documentRefInputSchema,
    handler: async (input, actor) => {
      if (!actor) {
        throw new UnauthorizedError('Unauthorized');
      }
      await assertDocumentAccess(
        ctx.adapters.repos.documents,
        ctx.adapters.repos.projects,
        ctx.adapters.repos.memberships,
        input.documentId,
        actor,
        'viewer',
      );
      return ctx.adapters.repos.documents.listBacklinkDocuments(input.documentId);
    },
  });

  ctx.registerQuery({
    name: 'documents.outgoingLinks',
    inputSchema: documentRefInputSchema,
    handler: async (input, actor) => {
      if (!actor) {
        throw new UnauthorizedError('Unauthorized');
      }
      await assertDocumentAccess(
        ctx.adapters.repos.documents,
        ctx.adapters.repos.projects,
        ctx.adapters.repos.memberships,
        input.documentId,
        actor,
        'viewer',
      );
      return ctx.adapters.repos.documents.listOutgoingLinkDocuments(
        input.documentId,
      );
    },
  });
}
