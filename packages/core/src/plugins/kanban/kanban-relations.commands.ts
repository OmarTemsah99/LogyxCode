import type { z } from 'zod';
import { canAuthorOrAdminAct } from '../../auth/workspace-policy.js';
import type { TicketCommentWithAuthor } from '../../domain/entities.js';
import { UnauthorizedError } from '../../errors/domain-errors.js';
import type { PluginSetupContext } from '../../kernel/types.js';
import {
  assertCanAccessComment,
  assertCanAccessDocument,
  assertCanAccessFokera,
  assertCanAccessTicket,
  assertCanAccessUpload,
  publishTicketUpdate,
} from './kanban.helpers.js';
import {
  addCommentInputSchema,
  attachmentInputSchema,
  documentLinkInputSchema,
  fokeraLinkInputSchema,
  idOnlySchema,
  toggleWatcherInputSchema,
} from './kanban.schemas.js';

export function registerKanbanRelationCommands(ctx: PluginSetupContext): void {
  const { repos } = ctx.adapters;

  ctx.registerCommand<
    z.infer<typeof addCommentInputSchema>,
    TicketCommentWithAuthor
  >({
    name: 'kanban.addComment',
    inputSchema: addCommentInputSchema,
    syncEntity: 'ticketComment',
    syncOperation: 'upsert',
    handler: async (input, actor) => {
      await assertCanAccessTicket(repos, input.ticketId, actor, 'member');
      const comment = await repos.ticketCollaboration.addComment({
        ticketId: input.ticketId,
        authorId: actor.userId,
        content: input.content,
      });
      await publishTicketUpdate(
        ctx,
        input.ticketId,
        actor.userId,
        'COMMENT_ADDED',
      );
      return comment;
    },
  });

  ctx.registerCommand<z.infer<typeof idOnlySchema>, boolean>({
    name: 'kanban.deleteComment',
    inputSchema: idOnlySchema,
    syncEntity: 'ticketComment',
    syncOperation: 'delete',
    extractSyncRecord: (input) => ({
      entityId: input.id,
      operation: 'delete',
      payload: { id: input.id },
    }),
    handler: async (input, actor) => {
      const { comment, member } = await assertCanAccessComment(
        repos,
        input.id,
        actor,
        'member',
      );
      if (
        member.role &&
        comment.authorId &&
        !canAuthorOrAdminAct(member.role, actor.userId, comment.authorId)
      ) {
        throw new UnauthorizedError(
          'Unauthorized: Only the comment author or a workspace admin/owner can delete this comment',
        );
      }
      await repos.ticketCollaboration.deleteComment(input.id);
      return true;
    },
  });

  ctx.registerCommand<z.infer<typeof documentLinkInputSchema>, boolean>({
    name: 'kanban.linkDocument',
    inputSchema: documentLinkInputSchema,
    syncEntity: 'ticketDocumentLink',
    syncOperation: 'upsert',
    extractSyncRecord: (input) => ({
      entityId: `${input.ticketId}:${input.documentId}`,
      operation: 'upsert',
      payload: { ...input },
    }),
    handler: async (input, actor) => {
      await assertCanAccessTicket(repos, input.ticketId, actor, 'member');
      await assertCanAccessDocument(repos, input.documentId, actor);
      await repos.ticketLinks.linkDocument(input.ticketId, input.documentId);
      await publishTicketUpdate(
        ctx,
        input.ticketId,
        actor.userId,
        'DOCUMENT_LINKED',
      );
      return true;
    },
  });

  ctx.registerCommand<z.infer<typeof documentLinkInputSchema>, boolean>({
    name: 'kanban.unlinkDocument',
    inputSchema: documentLinkInputSchema,
    syncEntity: 'ticketDocumentLink',
    syncOperation: 'delete',
    extractSyncRecord: (input) => ({
      entityId: `${input.ticketId}:${input.documentId}`,
      operation: 'delete',
      payload: { ...input },
    }),
    handler: async (input, actor) => {
      await assertCanAccessTicket(repos, input.ticketId, actor, 'member');
      await assertCanAccessDocument(repos, input.documentId, actor);
      await repos.ticketLinks.unlinkDocument(input.ticketId, input.documentId);
      await publishTicketUpdate(
        ctx,
        input.ticketId,
        actor.userId,
        'DOCUMENT_UNLINKED',
      );
      return true;
    },
  });

  ctx.registerCommand<z.infer<typeof fokeraLinkInputSchema>, boolean>({
    name: 'kanban.linkFokera',
    inputSchema: fokeraLinkInputSchema,
    syncEntity: 'ticketFokeraLink',
    syncOperation: 'upsert',
    extractSyncRecord: (input) => ({
      entityId: `${input.ticketId}:${input.fokeraId}`,
      operation: 'upsert',
      payload: { ...input },
    }),
    handler: async (input, actor) => {
      await assertCanAccessTicket(repos, input.ticketId, actor, 'member');
      await assertCanAccessFokera(repos, input.fokeraId, actor);
      await repos.ticketLinks.linkFokera(input.ticketId, input.fokeraId);
      await publishTicketUpdate(
        ctx,
        input.ticketId,
        actor.userId,
        'FOKERA_LINKED',
      );
      return true;
    },
  });

  ctx.registerCommand<z.infer<typeof fokeraLinkInputSchema>, boolean>({
    name: 'kanban.unlinkFokera',
    inputSchema: fokeraLinkInputSchema,
    syncEntity: 'ticketFokeraLink',
    syncOperation: 'delete',
    extractSyncRecord: (input) => ({
      entityId: `${input.ticketId}:${input.fokeraId}`,
      operation: 'delete',
      payload: { ...input },
    }),
    handler: async (input, actor) => {
      await assertCanAccessTicket(repos, input.ticketId, actor, 'member');
      await assertCanAccessFokera(repos, input.fokeraId, actor);
      await repos.ticketLinks.unlinkFokera(input.ticketId, input.fokeraId);
      await publishTicketUpdate(
        ctx,
        input.ticketId,
        actor.userId,
        'FOKERA_UNLINKED',
      );
      return true;
    },
  });

  ctx.registerCommand<z.infer<typeof attachmentInputSchema>, boolean>({
    name: 'kanban.addAttachment',
    inputSchema: attachmentInputSchema,
    syncEntity: 'ticketAttachment',
    syncOperation: 'upsert',
    extractSyncRecord: (input) => ({
      entityId: `${input.ticketId}:${input.uploadId}`,
      operation: 'upsert',
      payload: { ...input },
    }),
    handler: async (input, actor) => {
      await assertCanAccessTicket(repos, input.ticketId, actor, 'member');
      await assertCanAccessUpload(repos, input.uploadId, actor);
      await repos.ticketLinks.addAttachment(input.ticketId, input.uploadId);
      await publishTicketUpdate(
        ctx,
        input.ticketId,
        actor.userId,
        'ATTACHMENT_ADDED',
      );
      return true;
    },
  });

  ctx.registerCommand<z.infer<typeof attachmentInputSchema>, boolean>({
    name: 'kanban.removeAttachment',
    inputSchema: attachmentInputSchema,
    syncEntity: 'ticketAttachment',
    syncOperation: 'delete',
    extractSyncRecord: (input) => ({
      entityId: `${input.ticketId}:${input.uploadId}`,
      operation: 'delete',
      payload: { ...input },
    }),
    handler: async (input, actor) => {
      await assertCanAccessTicket(repos, input.ticketId, actor, 'member');
      await assertCanAccessUpload(repos, input.uploadId, actor);
      await repos.ticketLinks.removeAttachment(input.ticketId, input.uploadId);
      await ctx.executeCommand(
        'uploads.hardDelete',
        { id: input.uploadId },
        actor,
      );
      await publishTicketUpdate(
        ctx,
        input.ticketId,
        actor.userId,
        'ATTACHMENT_REMOVED',
      );
      return true;
    },
  });

  ctx.registerCommand<z.infer<typeof toggleWatcherInputSchema>, boolean>({
    name: 'kanban.toggleWatcher',
    inputSchema: toggleWatcherInputSchema,
    syncEntity: 'ticketWatcher',
    extractSyncRecord: (input, added) => ({
      entityId: `${input.ticketId}:${input.userId}`,
      operation: added ? 'upsert' : 'delete',
      payload: { ticketId: input.ticketId, userId: input.userId, watching: added },
    }),
    handler: async (input, actor) => {
      await assertCanAccessTicket(repos, input.ticketId, actor, 'member');
      const { added } = await repos.ticketCollaboration.toggleWatcher(
        input.ticketId,
        input.userId,
      );
      if (added) {
        await publishTicketUpdate(
          ctx,
          input.ticketId,
          input.userId,
          'WATCHER_ADDED',
        );
      }
      return added;
    },
  });
}
