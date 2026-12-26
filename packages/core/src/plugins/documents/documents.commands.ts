import type { ActorContext } from '../../auth/actor-context.js';
import {
  assertDocumentAccess,
  assertProjectAccess,
  canAuthorOrAdminAct,
  hasMinimumRole,
} from '../../auth/workspace-policy.js';
import type { DocumentEntity } from '../../domain/entities.js';
import {
  NotFoundError,
  UnauthorizedError,
} from '../../errors/domain-errors.js';
import type { PluginSetupContext } from '../../kernel/types.js';
import {
  clearGraphCacheForProject,
  clearPublicCacheForToken,
  decryptDocumentEntity,
  encryptDocumentFields,
  type DocumentCaches,
} from './documents.crypto.js';
import {
  notifyDocumentMembers,
  publishDocumentUpdatedEvent,
} from './documents.notify.js';
import {
  createDocumentInputSchema,
  documentIdInputSchema,
  emptyDocumentInputSchema,
  moveDocumentInputSchema,
  renameDocumentInputSchema,
  reorderDocumentsInputSchema,
  updateDocumentInputSchema,
  type CreateDocumentInput,
  type UpdateDocumentInput,
} from './documents.schemas.js';

export const DOCUMENT_TRASH_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;
export const DOCUMENT_OPS_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000;

async function generateAutoDocumentName(
  ctx: PluginSetupContext,
  projectId: string,
  organizationId: string,
): Promise<string> {
  const existingDocs = await ctx.adapters.repos.documents.list({
    workspaceId: organizationId,
    projectId,
    includeContent: false,
  });
  let maxNum = 0;
  for (const doc of existingDocs) {
    const match = doc.name.match(/^Doc_(\d+)$/);
    if (match?.[1]) {
      const parsed = parseInt(match[1], 10);
      if (parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `Doc_${maxNum + 1}`;
}

function tryParseJsonBlockArray(raw: string): unknown[] | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[')) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function normalizeContentAndMarkdown(
  ctx: PluginSetupContext,
  input: { content?: unknown; rawContent?: string | null },
): Promise<{ content?: unknown; rawContent?: string | null }> {
  let content = input.content;
  let rawContent = input.rawContent;

  if (typeof content === 'string') {
    const parsedBlocks = tryParseJsonBlockArray(content);
    if (parsedBlocks !== null) {
      content = parsedBlocks;
    } else {
      if (!rawContent) {
        rawContent = content;
      }
      content =
        content.length > 0
          ? await ctx.adapters.docFormat.markdownToBlocks(content)
          : [];
    }
  }

  if (typeof rawContent === 'string' && rawContent.length > 0 && content === undefined) {
    content = await ctx.adapters.docFormat.markdownToBlocks(rawContent);
  } else if (content !== undefined && content !== null && rawContent === undefined) {
    rawContent = await ctx.adapters.docFormat.blocksToMarkdown(
      Array.isArray(content) ? content : [],
    );
  }

  if (content !== undefined && content !== null) {
    content = ctx.adapters.docFormat.sanitizeJson(content);
  }
  return { content, rawContent };
}

async function syncMentionsForDocument(
  ctx: PluginSetupContext,
  docId: string,
  projectId: string,
  plainContent: unknown,
): Promise<void> {
  if (!Array.isArray(plainContent)) {
    return;
  }
  const mentionIds = ctx.adapters.docFormat.extractDocumentMentions(plainContent);
  const existingLinks = await ctx.adapters.repos.documents.listLinksBySource(docId);
  const existingSet = new Set(existingLinks.map((link) => link.targetId));
  const nextSet = new Set(mentionIds);

  const toAdd = mentionIds.filter((id) => !existingSet.has(id));
  const toRemove = Array.from(existingSet).filter((id) => !nextSet.has(id));
  if (toAdd.length > 0 || toRemove.length > 0) {
    await ctx.adapters.repos.documents.replaceLinks(docId, projectId, toAdd, toRemove);
  }
}

async function cleanupOrphanedImagesIfAvailable(
  ctx: PluginSetupContext,
  docId: string,
  content: unknown,
  actor: ActorContext,
): Promise<void> {
  if (content === undefined || content === null) {
    return;
  }
  const currentUrls = ctx.adapters.docFormat.extractImageUrls(content);
  try {
    await ctx.executeCommand(
      'uploads.cleanupOrphanedInline',
      { documentId: docId, currentUrls },
      actor,
    );
  } catch (error) {
    if (error instanceof NotFoundError) {
      return;
    }
    throw error;
  }
}

async function handleCreateDocument(
  ctx: PluginSetupContext,
  caches: DocumentCaches,
  input: CreateDocumentInput,
  actor: ActorContext,
): Promise<DocumentEntity> {
  const { project } = await assertProjectAccess(
    ctx.adapters.repos.projects,
    ctx.adapters.repos.memberships,
    input.projectId,
    actor,
    'member',
  );

  const name =
    !input.name || input.name === 'Untitled'
      ? await generateAutoDocumentName(ctx, input.projectId, project.organizationId)
      : input.name;

  const normalized = await normalizeContentAndMarkdown(ctx, input);
  const encrypted = await encryptDocumentFields(
    ctx.adapters.crypto,
    ctx.adapters.repos.projects,
    caches,
    input.projectId,
    {
      name,
      content: normalized.content,
      rawContent: normalized.rawContent ?? null,
      authorId: actor.userId,
      projectId: input.projectId,
      folderId: input.folderId ?? null,
    },
  );

  const rawDoc = await ctx.adapters.repos.documents.create(encrypted);
  const doc = (await decryptDocumentEntity(
    ctx.adapters.crypto,
    ctx.adapters.repos.projects,
    caches,
    rawDoc,
  ))!;

  if (normalized.content) {
    await syncMentionsForDocument(ctx, doc.id, doc.projectId, normalized.content);
  }
  clearGraphCacheForProject(caches, doc.projectId);
  await notifyDocumentMembers(ctx, doc, actor.userId, 'DOC_CREATED', `created ${doc.name}`);
  return doc;
}

async function handleUpdateDocument(
  ctx: PluginSetupContext,
  caches: DocumentCaches,
  input: UpdateDocumentInput,
  actor: ActorContext,
): Promise<DocumentEntity> {
  const { document: existingRaw } = await assertDocumentAccess(
    ctx.adapters.repos.documents,
    ctx.adapters.repos.projects,
    ctx.adapters.repos.memberships,
    input.id,
    actor,
    'member',
  );

  const normalized = await normalizeContentAndMarkdown(ctx, input);
  if (normalized.content !== undefined && existingRaw.deletedAt === null) {
    const existing = await decryptDocumentEntity(
      ctx.adapters.crypto,
      ctx.adapters.repos.projects,
      caches,
      existingRaw,
    );
    if (
      existing &&
      JSON.stringify(normalized.content) === JSON.stringify(existing.content)
    ) {
      return existing;
    }
  }

  const patch: Record<string, unknown> = { updatedBy: actor.userId };
  if (input.name !== undefined) patch.name = input.name;
  if (input.projectId !== undefined) patch.projectId = input.projectId;
  if (input.folderId !== undefined) patch.folderId = input.folderId;
  if (normalized.content !== undefined) patch.content = normalized.content;
  if (normalized.rawContent !== undefined) patch.rawContent = normalized.rawContent;

  const targetProjectId = input.projectId ?? existingRaw.projectId;
  const encrypted = await encryptDocumentFields(
    ctx.adapters.crypto,
    ctx.adapters.repos.projects,
    caches,
    targetProjectId,
    patch,
  );

  const rawUpdated = await ctx.adapters.repos.documents.update(input.id, encrypted);
  const updated = (await decryptDocumentEntity(
    ctx.adapters.crypto,
    ctx.adapters.repos.projects,
    caches,
    rawUpdated,
  ))!;

  if (normalized.content !== undefined) {
    await syncMentionsForDocument(ctx, updated.id, updated.projectId, normalized.content);
    await cleanupOrphanedImagesIfAvailable(ctx, updated.id, normalized.content, actor);
  }

  clearPublicCacheForToken(caches, updated.shareToken);
  clearGraphCacheForProject(caches, updated.projectId);
  await notifyDocumentMembers(ctx, updated, actor.userId, 'DOC_UPDATED', `updated ${updated.name}`);
  await publishDocumentUpdatedEvent(ctx, updated, actor);
  return updated;
}

async function handleSoftDeleteDocument(
  ctx: PluginSetupContext,
  caches: DocumentCaches,
  id: string,
  actor: ActorContext,
): Promise<DocumentEntity> {
  const { document, role } = await assertDocumentAccess(
    ctx.adapters.repos.documents,
    ctx.adapters.repos.projects,
    ctx.adapters.repos.memberships,
    id,
    actor,
    'member',
  );
  if (!canAuthorOrAdminAct(role, actor.userId, document.authorId)) {
    throw new UnauthorizedError(
      'Unauthorized: Only the document author or a workspace admin/owner can delete this document',
    );
  }
  const deleted = await ctx.adapters.repos.documents.softDelete(id, ctx.adapters.clock.now());
  clearPublicCacheForToken(caches, deleted.shareToken);
  clearGraphCacheForProject(caches, deleted.projectId);
  await notifyDocumentMembers(ctx, deleted, actor.userId, 'DOC_UPDATED', `deleted ${deleted.name}`);
  return deleted;
}

async function handleRestoreDocument(
  ctx: PluginSetupContext,
  caches: DocumentCaches,
  id: string,
  actor: ActorContext,
): Promise<DocumentEntity> {
  const { role } = await assertDocumentAccess(
    ctx.adapters.repos.documents,
    ctx.adapters.repos.projects,
    ctx.adapters.repos.memberships,
    id,
    actor,
    'viewer',
    { includeDeleted: true },
  );
  if (!hasMinimumRole(role, 'admin')) {
    throw new UnauthorizedError(
      'Unauthorized: Only workspace owners and admins can restore documents',
    );
  }
  const restored = await ctx.adapters.repos.documents.restore(id);
  clearGraphCacheForProject(caches, restored.projectId);
  await notifyDocumentMembers(ctx, restored, actor.userId, 'DOC_UPDATED', `restored ${restored.name}`);
  return restored;
}

async function handleGenerateShareLink(
  ctx: PluginSetupContext,
  caches: DocumentCaches,
  id: string,
  actor: ActorContext,
): Promise<string> {
  const { document, role } = await assertDocumentAccess(
    ctx.adapters.repos.documents,
    ctx.adapters.repos.projects,
    ctx.adapters.repos.memberships,
    id,
    actor,
    'member',
  );
  if (!canAuthorOrAdminAct(role, actor.userId, document.authorId)) {
    throw new UnauthorizedError(
      'Unauthorized: Only the document author or a workspace admin/owner can share this document',
    );
  }
  const token = document.shareToken ?? ctx.adapters.ids.uuid();
  await ctx.adapters.repos.documents.update(id, {
    isPublic: true,
    shareToken: token,
  });
  clearPublicCacheForToken(caches, token);
  const appUrl = ctx.config.appUrl ?? 'http://localhost:3001';
  return `${appUrl}/share/${token}`;
}

async function handleRevokeShareLink(
  ctx: PluginSetupContext,
  caches: DocumentCaches,
  id: string,
  actor: ActorContext,
): Promise<boolean> {
  const { document, role } = await assertDocumentAccess(
    ctx.adapters.repos.documents,
    ctx.adapters.repos.projects,
    ctx.adapters.repos.memberships,
    id,
    actor,
    'member',
  );
  if (!canAuthorOrAdminAct(role, actor.userId, document.authorId)) {
    throw new UnauthorizedError(
      'Unauthorized: Only the document author or a workspace admin/owner can revoke sharing for this document',
    );
  }
  if (document.shareToken) {
    clearPublicCacheForToken(caches, document.shareToken);
  }
  await ctx.adapters.repos.documents.update(id, {
    isPublic: false,
    shareToken: null,
  });
  return true;
}

export function registerDocumentCommands(
  ctx: PluginSetupContext,
  caches: DocumentCaches,
): void {
  ctx.registerCommand({
    name: 'documents.create',
    inputSchema: createDocumentInputSchema,
    syncEntity: 'document',
    syncOperation: 'upsert',
    handler: (input, actor) => handleCreateDocument(ctx, caches, input, actor),
  });
  ctx.registerCommand({
    name: 'documents.update',
    inputSchema: updateDocumentInputSchema,
    syncEntity: 'document',
    syncOperation: 'upsert',
    handler: (input, actor) => handleUpdateDocument(ctx, caches, input, actor),
  });
  ctx.registerCommand({
    name: 'documents.rename',
    inputSchema: renameDocumentInputSchema,
    syncEntity: 'document',
    syncOperation: 'upsert',
    handler: (input, actor) => handleUpdateDocument(ctx, caches, { id: input.id, name: input.name }, actor),
  });
  ctx.registerCommand({
    name: 'documents.move',
    inputSchema: moveDocumentInputSchema,
    syncEntity: 'document',
    syncOperation: 'upsert',
    handler: (input, actor) => handleUpdateDocument(ctx, caches, { id: input.id, folderId: input.folderId }, actor),
  });
  ctx.registerCommand({
    name: 'documents.reorder',
    inputSchema: reorderDocumentsInputSchema,
    handler: async (input, actor) => {
      const members = await ctx.adapters.repos.memberships.findMember(
        input.workspaceId,
        actor.userId,
      );
      if (!members) {
        throw new UnauthorizedError('Unauthorized: You are not a member of this workspace');
      }
      return [] as DocumentEntity[];
    },
  });
  ctx.registerCommand({
    name: 'documents.softDelete',
    inputSchema: documentIdInputSchema,
    syncEntity: 'document',
    syncOperation: 'delete',
    extractSyncRecord: (input) => ({ entityId: input.id, operation: 'delete', payload: { id: input.id } }),
    handler: (input, actor) => handleSoftDeleteDocument(ctx, caches, input.id, actor),
  });
  ctx.registerCommand({
    name: 'documents.restore',
    inputSchema: documentIdInputSchema,
    syncEntity: 'document',
    syncOperation: 'upsert',
    handler: (input, actor) => handleRestoreDocument(ctx, caches, input.id, actor),
  });
  ctx.registerCommand({
    name: 'documents.purgeExpired',
    inputSchema: emptyDocumentInputSchema,
    handler: () => {
      const cutoff = new Date(ctx.adapters.clock.now().getTime() - DOCUMENT_TRASH_EXPIRY_MS);
      return ctx.adapters.repos.documents.purgeExpired(cutoff);
    },
  });
  ctx.registerCommand({
    name: 'documents.purgeExpiredOps',
    inputSchema: emptyDocumentInputSchema,
    handler: () => {
      const cutoff = new Date(ctx.adapters.clock.now().getTime() - DOCUMENT_OPS_EXPIRY_MS);
      return ctx.adapters.repos.documents.purgeExpiredOperations(cutoff);
    },
  });
  ctx.registerCommand({
    name: 'documents.generateShareLink',
    inputSchema: documentIdInputSchema,
    syncEntity: 'document',
    syncOperation: 'upsert',
    extractSyncRecord: (input, url) => ({ entityId: input.id, operation: 'upsert', payload: { id: input.id, shareUrl: url, isPublic: true } }),
    handler: (input, actor) => handleGenerateShareLink(ctx, caches, input.id, actor),
  });
  ctx.registerCommand({
    name: 'documents.revokeShareLink',
    inputSchema: documentIdInputSchema,
    syncEntity: 'document',
    syncOperation: 'upsert',
    extractSyncRecord: (input) => ({ entityId: input.id, operation: 'upsert', payload: { id: input.id, isPublic: false, shareToken: null } }),
    handler: (input, actor) => handleRevokeShareLink(ctx, caches, input.id, actor),
  });
}
