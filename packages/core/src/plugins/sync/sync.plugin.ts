import type { ActorContext } from '../../auth/actor-context.js';
import { assertWorkspaceRole } from '../../auth/workspace-policy.js';
import {
  UploadContext,
  type BoardElementEntity,
  type SyncChangeEntity,
  type SyncPullResult,
  type SyncPushItemResult,
  type SyncPushResult,
  type SyncStatusResult,
  type WorkspaceClaimResult,
  type WorkspaceClaimSnapshot,
} from '../../domain/entities.js';
import type { LogyxPlugin, PluginSetupContext } from '../../kernel/types.js';
import { BOARD_ELEMENT_CRYPTO_FIELD } from '../thoughts-board/board-helpers.js';
import { UPLOAD_BUCKET_MAP } from '../uploads/uploads.constants.js';
import {
  applySyncChangeToRepositories,
  createSyncApplyContext,
} from './sync-applier.js';
import { handleClaimWorkspace } from './sync-claim.js';
import { resolveSyncMutation } from './sync-conflict.js';
import {
  syncClaimWorkspaceInputSchema,
  syncExportWorkspaceSnapshotInputSchema,
  syncPullInputSchema,
  syncPushInputSchema,
  syncStatusInputSchema,
  type SyncPullInput,
  type SyncPushInput,
} from './sync.schemas.js';

function toRecord<T extends object>(entity: T): Record<string, unknown> {
  return { ...entity } as Record<string, unknown>;
}

async function handleSyncPush(
  ctx: PluginSetupContext,
  input: SyncPushInput,
  actor: ActorContext,
): Promise<SyncPushResult> {
  await assertWorkspaceRole(
    ctx.adapters.repos.memberships,
    input.workspaceId,
    actor,
    'member',
  );

  const now = ctx.adapters.clock.now();
  let appendedCount = 0;
  const boardBroadcasts: Array<{
    readonly boardId: string;
    readonly seq: number;
    readonly elements: BoardElementEntity[];
  }> = [];

  const pushResult = await ctx.adapters.unitOfWork.run(async (tx) => {
    const results: SyncPushItemResult[] = [];
    const applyCache = createSyncApplyContext();
    let nextSeq = await tx.sync.getLatestSeq(input.workspaceId);

    const seenDuplicates = tx.sync.findChangesByMutationIds
      ? await tx.sync.findChangesByMutationIds(
          input.workspaceId,
          input.mutations.map((m) => m.mutationId),
        )
      : null;
    const prefetchedLatest = tx.sync.findLatestChangesForEntities
      ? await tx.sync.findLatestChangesForEntities(
          input.workspaceId,
          input.mutations.map((m) => ({
            entityType: m.entityType,
            entityId: m.entityId,
          })),
        )
      : null;
    const latestByEntity = new Map<string, SyncChangeEntity | null>();
    if (prefetchedLatest) {
      for (const m of input.mutations) {
        const key = `${m.entityType}:${m.entityId}`;
        if (!latestByEntity.has(key)) {
          latestByEntity.set(key, prefetchedLatest.get(key) ?? null);
        }
      }
    }

    for (const mutation of input.mutations) {
      const entityLookupKey = `${mutation.entityType}:${mutation.entityId}`;
      const duplicate = seenDuplicates
        ? (seenDuplicates.get(mutation.mutationId) ?? null)
        : await tx.sync.findChangeByMutationId(
            input.workspaceId,
            mutation.mutationId,
          );
      if (duplicate) {
        results.push({
          mutationId: mutation.mutationId,
          entityType: duplicate.entityType,
          entityId: duplicate.entityId,
          status: 'deduplicated',
          resolution: 'deduplicated',
          seq: duplicate.seq,
          serverVersion: duplicate.serverVersion,
          resolvedPayload: duplicate.payload,
        });
        continue;
      }

      const latest = latestByEntity.has(entityLookupKey)
        ? (latestByEntity.get(entityLookupKey) ?? null)
        : await tx.sync.findLatestChangeForEntity(
            input.workspaceId,
            mutation.entityType,
            mutation.entityId,
          );
      const resolved = resolveSyncMutation(mutation, latest, input.deviceId);

      if (!resolved.shouldApply && latest) {
        results.push({
          mutationId: mutation.mutationId,
          entityType: mutation.entityType,
          entityId: mutation.entityId,
          status: 'conflict_resolved',
          resolution: resolved.resolution,
          seq: latest.seq,
          serverVersion: resolved.serverVersion,
          resolvedPayload: resolved.resolvedPayload,
        });
        continue;
      }

      let effectivePayload = resolved.resolvedPayload;
      if (
        mutation.entityType === 'upload' &&
        resolved.effectiveOperation === 'upsert' &&
        typeof effectivePayload.key === 'string' &&
        effectivePayload.key.length > 0 &&
        (typeof effectivePayload.url !== 'string' ||
          effectivePayload.url.length === 0 ||
          effectivePayload.url.startsWith('logyx-blob://'))
      ) {
        const rawCtx = effectivePayload.context;
        const uploadCtx: UploadContext =
          rawCtx === UploadContext.EDITOR_INLINE ||
          rawCtx === UploadContext.DOCUMENT_ATTACHMENT ||
          rawCtx === UploadContext.USER_AVATAR ||
          rawCtx === UploadContext.TICKET_ATTACHMENT ||
          rawCtx === UploadContext.BOARD_IMAGE
            ? rawCtx
            : UploadContext.DOCUMENT_ATTACHMENT;
        const bucket = UPLOAD_BUCKET_MAP[uploadCtx] ?? 'attachments';
        const resolvedUrl = ctx.adapters.blobs.getPublicUrl(
          bucket,
          effectivePayload.key,
        );
        effectivePayload = { ...effectivePayload, url: resolvedUrl };
      }

      await applySyncChangeToRepositories(
        tx,
        input.workspaceId,
        actor.userId,
        {
          entityType: mutation.entityType,
          entityId: mutation.entityId,
          operation: resolved.effectiveOperation,
          payload: effectivePayload,
        },
        { enforceActorId: true, crypto: ctx.adapters.crypto, cache: applyCache },
      );

      nextSeq += 1;
      const appended = await tx.sync.appendChange({
        workspaceId: input.workspaceId,
        entityType: mutation.entityType,
        entityId: mutation.entityId,
        operation: resolved.effectiveOperation,
        payload: effectivePayload,
        mutationId: mutation.mutationId,
        deviceId: input.deviceId,
        actorId: actor.userId,
        baseVersion: mutation.baseVersion ?? null,
        serverVersion: resolved.serverVersion,
        createdAt: now,
        seq: nextSeq,
        skipDuplicateCheck: true,
      });
      seenDuplicates?.set(mutation.mutationId, appended);
      latestByEntity.set(entityLookupKey, appended);
      appendedCount += 1;
      results.push({
        mutationId: mutation.mutationId,
        entityType: mutation.entityType,
        entityId: mutation.entityId,
        status: resolved.status,
        resolution: resolved.resolution,
        seq: appended.seq,
        serverVersion: appended.serverVersion,
        resolvedPayload: appended.payload,
      });
    }

    for (const [boardId, elements] of applyCache.appliedBoardElements.entries()) {
      if (elements.length === 0) continue;
      const board = applyCache.boardsById.get(boardId) ?? (await tx.thoughtsBoards.findById(boardId));
      const maxElementSeq = elements.reduce(
        (max, el) => Math.max(max, Number(el.seq ?? 0)),
        0,
      );
      const nextBoardSeq = Math.max(Number(board?.seq ?? 0) + 1, maxElementSeq);
      await tx.thoughtsBoards.update(boardId, { seq: nextBoardSeq });
      boardBroadcasts.push({ boardId, seq: nextBoardSeq, elements });
    }

    const cursorSeq = nextSeq;
    const existingCursor = await tx.sync.getCursor(
      input.workspaceId,
      input.deviceId,
    );
    await tx.sync.upsertCursor({
      workspaceId: input.workspaceId,
      deviceId: input.deviceId,
      userId: actor.userId,
      lastSeq: existingCursor?.lastSeq ?? 0,
      lastPulledAt: existingCursor?.lastPulledAt ?? now,
      lastPushedAt: now,
    });

    return {
      workspaceId: input.workspaceId,
      deviceId: input.deviceId,
      cursorSeq,
      results,
    };
  });

  if (appendedCount > 0) {
    await ctx.adapters.events.publish('syncChangesAvailable', {
      workspaceId: input.workspaceId,
      deviceId: input.deviceId,
      cursorSeq: pushResult.cursorSeq,
      count: appendedCount,
    });
  }
  for (const broadcast of boardBroadcasts) {
    await ctx.adapters.events.publish('boardRoom:invalidate', {
      boardId: broadcast.boardId,
    });
    const opsPayload = {
      boardOps: {
        boardId: broadcast.boardId,
        seq: broadcast.seq,
        actorId: actor.userId,
        clientId: input.deviceId,
        elements: broadcast.elements,
      },
    };
    await Promise.all([
      ctx.adapters.events.publish(`boardOps:${broadcast.boardId}`, opsPayload),
      ctx.adapters.events.publish('boardOps', opsPayload),
    ]);
  }

  return pushResult;
}

async function handleSyncPull(
  ctx: PluginSetupContext,
  input: SyncPullInput,
  actor: ActorContext,
): Promise<SyncPullResult> {
  await assertWorkspaceRole(
    ctx.adapters.repos.memberships,
    input.workspaceId,
    actor,
    'viewer',
  );

  const fetched = await ctx.adapters.repos.sync.listChangesSince(
    input.workspaceId,
    input.sinceSeq,
    input.limit + 1,
  );
  const hasMore = fetched.length > input.limit;
  const changes = hasMore ? fetched.slice(0, input.limit) : fetched;
  const lastChange = changes[changes.length - 1];
  const nextSeq = lastChange ? lastChange.seq : input.sinceSeq;

  const existingCursor = await ctx.adapters.repos.sync.getCursor(
    input.workspaceId,
    input.deviceId,
  );
  await ctx.adapters.repos.sync.upsertCursor({
    workspaceId: input.workspaceId,
    deviceId: input.deviceId,
    userId: actor.userId,
    lastSeq: Math.max(existingCursor?.lastSeq ?? 0, nextSeq),
    lastPulledAt: ctx.adapters.clock.now(),
    lastPushedAt: existingCursor?.lastPushedAt ?? null,
  });

  return {
    workspaceId: input.workspaceId,
    deviceId: input.deviceId,
    changes,
    nextSeq,
    hasMore,
  };
}

async function handleExportWorkspaceSnapshot(
  ctx: PluginSetupContext,
  workspaceId: string,
  actor: ActorContext,
): Promise<WorkspaceClaimSnapshot> {
  const { repos } = ctx.adapters;
  await assertWorkspaceRole(repos.memberships, workspaceId, actor, 'viewer');

  const projects = await repos.projects.list({
    organizationId: workspaceId,
    includeDeleted: false,
  });
  const projectIdSet = new Set(projects.map((p) => p.id));

  const folders: Array<Record<string, unknown>> = [];
  const documents: Array<Record<string, unknown>> = [];
  const uploadsById = new Map<string, Record<string, unknown>>();
  const thoughtsBoards: Array<Record<string, unknown>> = [];
  const thoughtBubbles: Array<Record<string, unknown>> = [];
  const fokeras: Array<Record<string, unknown>> = [];
  const boardElements: Array<Record<string, unknown>> = [];
  const kanbanColumns: Array<Record<string, unknown>> = [];
  const kanbanTickets: Array<Record<string, unknown>> = [];
  const ticketAttachments: Array<Record<string, unknown>> = [];

  for (const project of projects) {
    const [pFolders, pDocs, pUploads, pBoard, pCols, pTickets] = await Promise.all([
      repos.folders.list({ projectId: project.id, includeDeleted: false }),
      repos.documents.list({
        workspaceId,
        projectId: project.id,
        includeContent: true,
      }),
      repos.uploads.listByProject(project.id),
      repos.thoughtsBoards.findByProjectId(project.id),
      repos.kanbanColumns.listByProject(project.id),
      repos.kanbanTickets.listByProject(project.id, {
        includeDescription: true,
        includeCounts: true,
      }),
    ]);

    for (const upload of pUploads) {
      uploadsById.set(upload.id, toRecord(upload));
    }

    folders.push(...pFolders.map(toRecord));
    const decryptedDocs = await Promise.all(
      pDocs.map(async (doc) => {
        const docUploads = await repos.uploads.listByDocument(doc.id);
        for (const upload of docUploads) {
          if (!uploadsById.has(upload.id)) {
            uploadsById.set(upload.id, toRecord(upload));
          }
        }
        const content =
          doc.content !== undefined && doc.content !== null
            ? await ctx.adapters.crypto.decryptJson(
                'org',
                workspaceId,
                'Document.content',
                doc.content,
              )
            : doc.content;
        const rawContent =
          typeof doc.rawContent === 'string' && doc.rawContent.length > 0
            ? await ctx.adapters.crypto.decryptText(
                'org',
                workspaceId,
                'Document.rawContent',
                doc.rawContent,
              )
            : doc.rawContent;
        return toRecord({ ...doc, content, rawContent });
      }),
    );
    documents.push(...decryptedDocs);
    kanbanColumns.push(...pCols.map(toRecord));
    kanbanTickets.push(...pTickets.map(toRecord));

    for (const ticket of pTickets) {
      if ((ticket._count?.attachments ?? 0) > 0) {
        const hydrated = await repos.kanbanTickets.findByIdHydrated(ticket.id);
        if (hydrated) {
          for (const att of hydrated.attachments) {
            ticketAttachments.push({
              id: att.id,
              ticketId: att.ticketId,
              uploadId: att.uploadId,
            });
            if (att.upload && !uploadsById.has(att.upload.id)) {
              uploadsById.set(att.upload.id, toRecord(att.upload));
            }
          }
        }
      }
    }

    if (pBoard) {
      thoughtsBoards.push(toRecord(pBoard));
      const [bBubbles, bFokeras, bElements] = await Promise.all([
        repos.thoughtBubbles.listByBoard(pBoard.id),
        repos.fokeras.listByBoard(pBoard.id),
        repos.boardElements.listByBoard(pBoard.id),
      ]);
      thoughtBubbles.push(...bBubbles.map(toRecord));
      fokeras.push(...bFokeras.map(toRecord));
      const decryptedElements = await Promise.all(
        bElements.map(async (el) => {
          const rawData = await ctx.adapters.crypto.decryptJson<
            Record<string, unknown>
          >('org', workspaceId, BOARD_ELEMENT_CRYPTO_FIELD, el.data);
          return toRecord({
            ...el,
            data: rawData && typeof rawData === 'object' ? rawData : {},
          });
        }),
      );
      boardElements.push(...decryptedElements);
    }
  }

  const [allBookmarks, pluginRecords] = await Promise.all([
    repos.bookmarks.listByUser(actor.userId),
    repos.pluginRecords.listByWorkspace(workspaceId, { includeDeleted: false }),
  ]);
  const bookmarks = allBookmarks
    .filter((b) => projectIdSet.has(b.projectId))
    .map(toRecord);

  return {
    projects: projects.map(toRecord),
    folders,
    documents,
    uploads: Array.from(uploadsById.values()),
    bookmarks,
    thoughtsBoards,
    thoughtBubbles,
    fokeras,
    boardElements,
    kanbanColumns,
    kanbanTickets,
    ticketAttachments,
    pluginRecords: pluginRecords
      .filter((record) => record.pluginId !== 'desktop.runtime')
      .map(toRecord),
  };
}

export function createSyncPlugin(): LogyxPlugin {
  return {
    id: 'core.sync',
    name: 'Logyx Sync',
    version: '0.1.0',
    permissions: [
      'persistence:sync',
      'persistence:projects',
      'persistence:folders',
      'persistence:documents',
      'persistence:uploads',
      'persistence:bookmarks',
      'persistence:thoughts-boards',
      'persistence:thought-bubbles',
      'persistence:fokeras',
      'persistence:board-elements',
      'persistence:kanban',
      'persistence:organizations',
      'persistence:users',
      'persistence:uow',
      'blobs',
      'crypto',
      'events',
      'outbox',
    ],
    setup(ctx: PluginSetupContext): void {
      ctx.registerCommand<SyncPushInput, SyncPushResult>({
        name: 'sync.push',
        inputSchema: syncPushInputSchema,
        handler: (input, actor) => handleSyncPush(ctx, input, actor),
      });

      ctx.registerCommand<
        Parameters<typeof handleClaimWorkspace>[1],
        WorkspaceClaimResult
      >({
        name: 'sync.claimWorkspace',
        inputSchema: syncClaimWorkspaceInputSchema,
        handler: (input, actor) => handleClaimWorkspace(ctx, input, actor),
      });

      ctx.registerQuery<SyncPullInput, SyncPullResult>({
        name: 'sync.pull',
        inputSchema: syncPullInputSchema,
        handler: (input, actor) => handleSyncPull(ctx, input, actor!),
      });

      ctx.registerQuery<
        { workspaceId: string; deviceId: string },
        SyncStatusResult
      >({
        name: 'sync.status',
        inputSchema: syncStatusInputSchema,
        handler: async (input, actor) => {
          await assertWorkspaceRole(
            ctx.adapters.repos.memberships,
            input.workspaceId,
            actor!,
            'viewer',
          );
          const [latestServerSeq, cursor, pendingOutboxCount] =
            await Promise.all([
              ctx.adapters.repos.sync.getLatestSeq(input.workspaceId),
              ctx.adapters.repos.sync.getCursor(
                input.workspaceId,
                input.deviceId,
              ),
              ctx.adapters.outbox
                ? ctx.adapters.outbox.countPending(input.workspaceId)
                : Promise.resolve(0),
            ]);
          return {
            workspaceId: input.workspaceId,
            deviceId: input.deviceId,
            latestServerSeq,
            deviceLastSeq: cursor?.lastSeq ?? 0,
            pendingOutboxCount,
            lastPulledAt: cursor?.lastPulledAt ?? null,
            lastPushedAt: cursor?.lastPushedAt ?? null,
          };
        },
      });

      ctx.registerQuery<{ workspaceId: string }, WorkspaceClaimSnapshot>({
        name: 'sync.exportWorkspaceSnapshot',
        inputSchema: syncExportWorkspaceSnapshotInputSchema,
        handler: (input, actor) =>
          handleExportWorkspaceSnapshot(ctx, input.workspaceId, actor!),
      });
    },
  };
}
