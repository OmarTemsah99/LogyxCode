import {
  assertDocumentAccess,
  assertProjectAccess,
  assertWorkspaceRole,
} from '../../auth/workspace-policy.js';
import { ForbiddenError } from '../../errors/domain-errors.js';
import type { PluginSetupContext } from '../../kernel/types.js';
import {
  deletedUploadsInputSchema,
  documentAttachmentsInputSchema,
  projectAttachmentsInputSchema,
} from './uploads.schemas.js';

export function registerUploadQueries(ctx: PluginSetupContext): void {
  ctx.registerQuery({
    name: 'uploads.deleted',
    inputSchema: deletedUploadsInputSchema,
    handler: async (input, actor) => {
      if (!actor) {
        throw new ForbiddenError('Authentication required');
      }
      await assertWorkspaceRole(
        ctx.adapters.repos.memberships,
        input.workspaceId,
        actor,
        'admin',
      );
      return ctx.adapters.repos.uploads.listDeletedByWorkspace(input.workspaceId);
    },
  });

  ctx.registerQuery({
    name: 'uploads.documentAttachments',
    inputSchema: documentAttachmentsInputSchema,
    handler: async (input, actor) => {
      if (!actor) {
        throw new ForbiddenError('Authentication required');
      }
      try {
        await assertDocumentAccess(
          ctx.adapters.repos.documents,
          ctx.adapters.repos.projects,
          ctx.adapters.repos.memberships,
          input.documentId,
          actor,
          'viewer',
        );
      } catch {
        throw new ForbiddenError('Unauthorized access to document');
      }
      return ctx.adapters.repos.uploads.listByDocument(input.documentId);
    },
  });

  ctx.registerQuery({
    name: 'uploads.projectAttachments',
    inputSchema: projectAttachmentsInputSchema,
    handler: async (input, actor) => {
      if (!actor) {
        throw new ForbiddenError('Authentication required');
      }
      try {
        await assertProjectAccess(
          ctx.adapters.repos.projects,
          ctx.adapters.repos.memberships,
          input.projectId,
          actor,
          'viewer',
        );
      } catch {
        throw new ForbiddenError('Unauthorized access to project');
      }
      return ctx.adapters.repos.uploads.listByProject(input.projectId);
    },
  });
}
