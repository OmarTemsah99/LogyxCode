import type { ActorContext } from '../../auth/actor-context.js';
import { assertDocumentAccess } from '../../auth/workspace-policy.js';
import type { DocumentEntity } from '../../domain/entities.js';
import { ConflictError, NotFoundError } from '../../errors/domain-errors.js';
import type { PluginSetupContext } from '../../kernel/types.js';
import type { CreateDocumentOperationInput } from '../../ports/document.repository.js';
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
  syncDocumentBlocksInputSchema,
  type EditorChange,
  type SyncDocumentBlocksInput,
} from './documents.schemas.js';

interface AppliedChangesResult {
  finalBlocks: unknown[];
  operations: CreateDocumentOperationInput[];
}

function applyBlockChanges(
  docId: string,
  userId: string,
  existingContent: unknown,
  changes: EditorChange[],
): AppliedChangesResult {
  const baseBlocks = Array.isArray(existingContent)
    ? [...existingContent]
    : [];
  const currentBlocks: Array<Record<string, unknown> | null> = baseBlocks.map(
    (block) =>
      block && typeof block === 'object'
        ? (block as Record<string, unknown>)
        : null,
  );

  const indexMap = new Map<string, number>();
  for (let i = 0; i < currentBlocks.length; i++) {
    const block = currentBlocks[i];
    if (block && typeof block.id === 'string') {
      indexMap.set(block.id, i);
    }
  }

  const operations: CreateDocumentOperationInput[] = [];
  for (const change of changes) {
    const idx = indexMap.get(change.id);
    if (idx === undefined) {
      if (!change._deleted) {
        currentBlocks.push(change);
        indexMap.set(change.id, currentBlocks.length - 1);
        operations.push({
          docId,
          blockId: change.id,
          userId,
          opType: 'insert',
          beforeData: null,
          afterData: change,
        });
      }
      continue;
    }

    const beforeData = currentBlocks[idx] ?? null;
    if (change._deleted) {
      currentBlocks[idx] = null;
      indexMap.delete(change.id);
      operations.push({
        docId,
        blockId: change.id,
        userId,
        opType: 'delete',
        beforeData,
        afterData: null,
      });
    } else {
      currentBlocks[idx] = change;
      operations.push({
        docId,
        blockId: change.id,
        userId,
        opType: 'update',
        beforeData,
        afterData: change,
      });
    }
  }

  const finalBlocks = currentBlocks.filter(
    (block): block is Record<string, unknown> => block !== null,
  );
  return { finalBlocks, operations };
}

async function handleSyncBlocks(
  ctx: PluginSetupContext,
  caches: DocumentCaches,
  input: SyncDocumentBlocksInput,
  actor: ActorContext,
): Promise<DocumentEntity> {
  await assertDocumentAccess(
    ctx.adapters.repos.documents,
    ctx.adapters.repos.projects,
    ctx.adapters.repos.memberships,
    input.docId,
    actor,
    'member',
  );

  const updatedDoc = await ctx.adapters.unitOfWork.run(async (tx) => {
    const dbDoc = await tx.documents.findById(input.docId, {
      includeDeleted: true,
      forUpdate: true,
    });
    if (!dbDoc) {
      throw new NotFoundError('Document not found');
    }

    const decryptedDbDoc = (await decryptDocumentEntity(
      ctx.adapters.crypto,
      tx.projects,
      caches,
      dbDoc,
    ))!;

    if (input.clientVersion !== dbDoc.version) {
      throw new ConflictError('Conflict Exception', {
        currentDoc: decryptedDbDoc,
        version: dbDoc.version,
      });
    }

    const applied = applyBlockChanges(
      input.docId,
      actor.userId,
      decryptedDbDoc.content,
      input.changes,
    );
    if (applied.operations.length === 0) {
      return decryptedDbDoc;
    }

    const sanitizedOps = applied.operations.map((op) => ({
      ...op,
      beforeData: ctx.adapters.docFormat.sanitizeJson(op.beforeData),
      afterData: ctx.adapters.docFormat.sanitizeJson(op.afterData),
    }));
    await tx.documents.createOperations(sanitizedOps);

    const encryptedPatch = await encryptDocumentFields(
      ctx.adapters.crypto,
      tx.projects,
      caches,
      dbDoc.projectId,
      {
        content: ctx.adapters.docFormat.sanitizeJson(applied.finalBlocks),
        version: dbDoc.version + 1,
        updatedBy: actor.userId,
      },
    );

    const updatedRaw = await tx.documents.update(input.docId, encryptedPatch);
    return (await decryptDocumentEntity(
      ctx.adapters.crypto,
      tx.projects,
      caches,
      updatedRaw,
    ))!;
  });

  const alreadyNotified = await ctx.adapters.notifications.hasNotification({
    actorId: actor.userId,
    docId: input.docId,
    type: 'DOC_UPDATED',
  });
  if (!alreadyNotified) {
    await notifyDocumentMembers(
      ctx,
      updatedDoc,
      actor.userId,
      'DOC_UPDATED',
      `updated ${updatedDoc.name}`,
    );
  }

  clearPublicCacheForToken(caches, updatedDoc.shareToken);
  clearGraphCacheForProject(caches, updatedDoc.projectId);
  await publishDocumentUpdatedEvent(ctx, updatedDoc, actor);
  return updatedDoc;
}

export function registerDocumentSyncBlocksCommand(
  ctx: PluginSetupContext,
  caches: DocumentCaches,
): void {
  ctx.registerCommand({
    name: 'documents.syncBlocks',
    inputSchema: syncDocumentBlocksInputSchema,
    syncEntity: 'document',
    syncOperation: 'upsert',
    handler: (input, actor) => handleSyncBlocks(ctx, caches, input, actor),
  });
}
