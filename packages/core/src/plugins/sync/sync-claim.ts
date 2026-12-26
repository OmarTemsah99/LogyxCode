import type { ActorContext } from '../../auth/actor-context.js';
import { assertWorkspaceRole } from '../../auth/workspace-policy.js';
import {
  BoardType,
  TicketPriority,
  UploadContext,
  UploadType,
  type WorkspaceClaimResult,
} from '../../domain/entities.js';
import type { PluginSetupContext } from '../../kernel/types.js';
import type { BlobStoragePort } from '../../ports/blob-storage.port.js';
import type { CryptoPort } from '../../ports/crypto.port.js';
import type { CoreRepositories } from '../../ports/persistence.port.js';
import { BOARD_ELEMENT_CRYPTO_FIELD } from '../thoughts-board/board-helpers.js';
import {
  UPLOAD_BUCKET_MAP,
  classifyUploadType,
} from '../uploads/uploads.constants.js';
import type { SyncClaimWorkspaceInput } from './sync.schemas.js';

interface ClaimContext {
  readonly tx: CoreRepositories;
  readonly crypto: CryptoPort;
  readonly blobs: BlobStoragePort;
  readonly input: SyncClaimWorkspaceInput;
  readonly cloudUserId: string;
  readonly now: Date;
  readonly counts: Record<string, number>;
  readonly projectMap: Map<string, string>;
  readonly folderMap: Map<string, string>;
  readonly documentMap: Map<string, string>;
  readonly uploadMap: Map<string, string>;
  readonly boardMap: Map<string, string>;
  readonly bubbleMap: Map<string, string>;
  readonly fokeraMap: Map<string, string>;
  readonly elementMap: Map<string, string>;
  readonly columnMap: Map<string, string>;
  readonly ticketMap: Map<string, string>;
  readonly existingBoardElementIds: Map<string, Set<string>>;
  readonly verifiedUserIds: Set<string>;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

async function resolveClaimUserId(
  cc: ClaimContext,
  rawUserId: unknown,
): Promise<string> {
  const id = asString(rawUserId);
  if (!id || id === cc.input.localUserId) {
    return cc.cloudUserId;
  }
  if (cc.verifiedUserIds.has(id)) {
    return id;
  }
  const existing = await cc.tx.users.findById(id);
  if (existing) {
    cc.verifiedUserIds.add(id);
    return id;
  }
  return cc.cloudUserId;
}

function incrementCount(counts: Record<string, number>, key: string): void {
  counts[key] = (counts[key] ?? 0) + 1;
}

function topoSortByParent(
  items: readonly Record<string, unknown>[],
  parentField: string,
): Record<string, unknown>[] {
  const byId = new Map<string, Record<string, unknown>>();
  for (const item of items) {
    const id = asString(item.id);
    if (id) byId.set(id, item);
  }
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const sorted: Record<string, unknown>[] = [];

  const visit = (item: Record<string, unknown>): void => {
    const id = asString(item.id);
    if (!id || visited.has(id) || visiting.has(id)) {
      return;
    }
    visiting.add(id);
    const parentId = asString(item[parentField]);
    if (parentId) {
      const parent = byId.get(parentId);
      if (parent) visit(parent);
    }
    visiting.delete(id);
    visited.add(id);
    sorted.push(item);
  };

  for (const item of items) {
    visit(item);
  }
  return sorted;
}

async function claimMutationKey(
  cc: ClaimContext,
  entityType: string,
  localId: string,
): Promise<{ mutationId: string; existingEntityId: string | null }> {
  const mutationId = `claim:${cc.input.deviceId}:${entityType}:${localId}`;
  const existing = await cc.tx.sync.findChangeByMutationId(
    cc.input.cloudWorkspaceId,
    mutationId,
  );
  return { mutationId, existingEntityId: existing?.entityId ?? null };
}

async function recordClaimedEntity(
  cc: ClaimContext,
  entityType: string,
  countKey: string,
  entityId: string,
  mutationId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await cc.tx.sync.appendChange({
    workspaceId: cc.input.cloudWorkspaceId,
    entityType,
    entityId,
    operation: 'upsert',
    payload,
    mutationId,
    deviceId: cc.input.deviceId,
    actorId: cc.cloudUserId,
    serverVersion: 1,
    createdAt: cc.now,
  });
  incrementCount(cc.counts, countKey);
}

async function claimProjects(cc: ClaimContext): Promise<void> {
  for (const raw of cc.input.snapshot.projects ?? []) {
    const localId = asString(raw.id);
    if (!localId) continue;
    const { mutationId, existingEntityId } = await claimMutationKey(cc, 'project', localId);
    if (existingEntityId) {
      cc.projectMap.set(localId, existingEntityId);
      continue;
    }
    const existing = await cc.tx.projects.findById(localId, { includeDeleted: true });
    if (existing && existing.organizationId === cc.input.cloudWorkspaceId) {
      cc.projectMap.set(localId, existing.id);
      continue;
    }
    const created = await cc.tx.projects.create({
      name: asString(raw.name) ?? 'Untitled Project',
      authorId: await resolveClaimUserId(cc, raw.authorId),
      organizationId: cc.input.cloudWorkspaceId,
      position: asNumber(raw.position, 0),
    });
    cc.projectMap.set(localId, created.id);
    await recordClaimedEntity(cc, 'project', 'projects', created.id, mutationId, {
      ...raw,
      id: created.id,
      organizationId: cc.input.cloudWorkspaceId,
      authorId: created.authorId,
      _localId: localId,
    });
  }
}

async function claimFolders(cc: ClaimContext): Promise<void> {
  const ordered = topoSortByParent(cc.input.snapshot.folders ?? [], 'parentId');
  for (const raw of ordered) {
    const localId = asString(raw.id);
    const localProjectId = asString(raw.projectId);
    if (!localId || !localProjectId) continue;
    const { mutationId, existingEntityId } = await claimMutationKey(cc, 'folder', localId);
    if (existingEntityId) {
      cc.folderMap.set(localId, existingEntityId);
      continue;
    }
    const cloudProjectId = cc.projectMap.get(localProjectId);
    if (!cloudProjectId) continue;
    const existing = await cc.tx.folders.findById(localId, { includeDeleted: true });
    if (existing && existing.projectId === cloudProjectId) {
      cc.folderMap.set(localId, existing.id);
      continue;
    }
    const rawParentId = asString(raw.parentId);
    const cloudParentId = rawParentId ? (cc.folderMap.get(rawParentId) ?? null) : null;
    const created = await cc.tx.folders.create({
      name: asString(raw.name) ?? 'Untitled Folder',
      authorId: await resolveClaimUserId(cc, raw.authorId),
      projectId: cloudProjectId,
      parentId: cloudParentId,
    });
    cc.folderMap.set(localId, created.id);
    await recordClaimedEntity(cc, 'folder', 'folders', created.id, mutationId, {
      ...raw,
      id: created.id,
      projectId: cloudProjectId,
      parentId: cloudParentId,
      authorId: created.authorId,
      _localId: localId,
    });
  }
}

async function claimDocuments(cc: ClaimContext): Promise<void> {
  for (const raw of cc.input.snapshot.documents ?? []) {
    const localId = asString(raw.id);
    const localProjectId = asString(raw.projectId);
    if (!localId || !localProjectId) continue;
    const { mutationId, existingEntityId } = await claimMutationKey(cc, 'document', localId);
    if (existingEntityId) {
      cc.documentMap.set(localId, existingEntityId);
      continue;
    }
    const cloudProjectId = cc.projectMap.get(localProjectId);
    if (!cloudProjectId) continue;
    const existing = await cc.tx.documents.findById(localId, { includeDeleted: true });
    if (existing && existing.projectId === cloudProjectId) {
      cc.documentMap.set(localId, existing.id);
      continue;
    }
    const rawFolderId = asString(raw.folderId);
    const cloudFolderId = rawFolderId ? (cc.folderMap.get(rawFolderId) ?? null) : null;
    const rawContent = asNullableString(raw.rawContent);
    const encryptedContent =
      raw.content !== undefined && raw.content !== null
        ? await cc.crypto.encryptJson(
            'org',
            cc.input.cloudWorkspaceId,
            'Document.content',
            raw.content,
          )
        : raw.content;
    const encryptedRawContent =
      typeof rawContent === 'string' && rawContent.length > 0
        ? await cc.crypto.encryptText(
            'org',
            cc.input.cloudWorkspaceId,
            'Document.rawContent',
            rawContent,
          )
        : rawContent;
    const created = await cc.tx.documents.create({
      name: asString(raw.name) ?? 'Untitled',
      content: encryptedContent,
      rawContent: encryptedRawContent,
      authorId: await resolveClaimUserId(cc, raw.authorId),
      projectId: cloudProjectId,
      folderId: cloudFolderId,
    });
    cc.documentMap.set(localId, created.id);
    await recordClaimedEntity(cc, 'document', 'documents', created.id, mutationId, {
      ...raw,
      id: created.id,
      projectId: cloudProjectId,
      folderId: cloudFolderId,
      authorId: created.authorId,
      updatedBy: await resolveClaimUserId(cc, raw.updatedBy),
      _localId: localId,
    });
  }
}

async function claimUploads(cc: ClaimContext): Promise<void> {
  for (const raw of cc.input.snapshot.uploads ?? []) {
    const localId = asString(raw.id);
    const key = asString(raw.key);
    const filename = asString(raw.filename);
    const mimeType = asString(raw.mimeType);
    if (!localId || !key || !filename || !mimeType) continue;
    const { mutationId, existingEntityId } = await claimMutationKey(cc, 'upload', localId);
    if (existingEntityId) {
      cc.uploadMap.set(localId, existingEntityId);
      continue;
    }

    const localProjectId = asString(raw.projectId);
    const localFolderId = asString(raw.folderId);
    const localDocumentId = asString(raw.documentId);
    const cloudProjectId = localProjectId ? (cc.projectMap.get(localProjectId) ?? null) : null;
    const cloudFolderId = localFolderId ? (cc.folderMap.get(localFolderId) ?? null) : null;
    const cloudDocumentId = localDocumentId ? (cc.documentMap.get(localDocumentId) ?? null) : null;
    if (!cloudProjectId && !cloudDocumentId && !cloudFolderId) continue;

    const existingById = await cc.tx.uploads.findById(localId, { includeDeleted: true });
    if (
      existingById &&
      (existingById.projectId === cloudProjectId ||
        existingById.documentId === cloudDocumentId ||
        existingById.folderId === cloudFolderId)
    ) {
      cc.uploadMap.set(localId, existingById.id);
      continue;
    }

    const rawContext = raw.context;
    const context: UploadContext =
      rawContext === UploadContext.EDITOR_INLINE ||
      rawContext === UploadContext.DOCUMENT_ATTACHMENT ||
      rawContext === UploadContext.USER_AVATAR ||
      rawContext === UploadContext.TICKET_ATTACHMENT ||
      rawContext === UploadContext.BOARD_IMAGE
        ? rawContext
        : UploadContext.DOCUMENT_ATTACHMENT;
    const rawType = raw.type;
    const uploadType: UploadType =
      rawType === UploadType.IMAGE ||
      rawType === UploadType.VIDEO ||
      rawType === UploadType.FILE
        ? rawType
        : classifyUploadType(mimeType);
    const rawUrl = asString(raw.url);
    const bucket = UPLOAD_BUCKET_MAP[context] ?? 'attachments';
    const resolvedUrl =
      !rawUrl || rawUrl.startsWith('logyx-blob://')
        ? cc.blobs.getPublicUrl(bucket, key)
        : rawUrl;

    const existingByKey = await cc.tx.uploads.findByKey(key, { includeDeleted: true });
    const upload =
      existingByKey ??
      (await cc.tx.uploads.create({
        key,
        url: resolvedUrl,
        filename,
        mimeType,
        size: asNumber(raw.size, 0),
        type: uploadType,
        context,
        uploadedBy: await resolveClaimUserId(cc, raw.uploadedBy),
        projectId: cloudProjectId,
        folderId: cloudFolderId,
        documentId: cloudDocumentId,
      }));
    cc.uploadMap.set(localId, upload.id);
    await recordClaimedEntity(cc, 'upload', 'uploads', upload.id, mutationId, {
      ...raw,
      id: upload.id,
      key: upload.key,
      url: upload.url,
      projectId: upload.projectId,
      folderId: upload.folderId,
      documentId: upload.documentId,
      uploadedBy: upload.uploadedBy,
      _localId: localId,
    });
  }
}

async function claimTicketAttachments(cc: ClaimContext): Promise<void> {
  for (const raw of cc.input.snapshot.ticketAttachments ?? []) {
    const localTicketId = asString(raw.ticketId);
    const localUploadId = asString(raw.uploadId);
    if (!localTicketId || !localUploadId) continue;
    const localId = `${localTicketId}:${localUploadId}`;
    const { mutationId, existingEntityId } = await claimMutationKey(
      cc,
      'ticketAttachment',
      localId,
    );
    if (existingEntityId) continue;
    const cloudTicketId = cc.ticketMap.get(localTicketId);
    const cloudUploadId = cc.uploadMap.get(localUploadId);
    if (!cloudTicketId || !cloudUploadId) continue;
    const hydrated = await cc.tx.kanbanTickets.findByIdHydrated(cloudTicketId);
    if (!hydrated) continue;
    if (!hydrated.attachments.some((att) => att.uploadId === cloudUploadId)) {
      await cc.tx.ticketLinks.addAttachment(cloudTicketId, cloudUploadId);
    }
    await recordClaimedEntity(
      cc,
      'ticketAttachment',
      'ticketAttachments',
      `${cloudTicketId}:${cloudUploadId}`,
      mutationId,
      {
        ticketId: cloudTicketId,
        uploadId: cloudUploadId,
        _localId: localId,
      },
    );
  }
}

async function claimBookmarks(cc: ClaimContext): Promise<void> {
  for (const raw of cc.input.snapshot.bookmarks ?? []) {
    const localDocId = asString(raw.documentId);
    const localId = asString(raw.id) ?? localDocId;
    if (!localId || !localDocId) continue;
    const { mutationId, existingEntityId } = await claimMutationKey(cc, 'bookmark', localId);
    if (existingEntityId) continue;
    const cloudDocId = cc.documentMap.get(localDocId);
    if (!cloudDocId) continue;
    const doc = await cc.tx.documents.findById(cloudDocId, { includeDeleted: true });
    if (!doc) continue;
    const userId = await resolveClaimUserId(cc, raw.userId);
    const existing = await cc.tx.bookmarks.findByUserAndDocument(userId, cloudDocId);
    const bookmark =
      existing ??
      (await cc.tx.bookmarks.create({
        userId,
        documentId: cloudDocId,
        projectId: doc.projectId,
      }));
    await recordClaimedEntity(cc, 'bookmark', 'bookmarks', bookmark.id, mutationId, {
      ...raw,
      id: bookmark.id,
      userId,
      documentId: cloudDocId,
      projectId: doc.projectId,
      _localId: localId,
    });
  }
}

async function claimThoughtsBoards(cc: ClaimContext): Promise<void> {
  for (const raw of cc.input.snapshot.thoughtsBoards ?? []) {
    const localId = asString(raw.id);
    if (!localId) continue;
    const { mutationId, existingEntityId } = await claimMutationKey(
      cc,
      'thoughtsBoard',
      localId,
    );
    if (existingEntityId) {
      cc.boardMap.set(localId, existingEntityId);
      continue;
    }
    const isPersonal = raw.type === BoardType.PERSONAL;
    let board = isPersonal
      ? await cc.tx.thoughtsBoards.findPersonalByUserId(cc.cloudUserId)
      : null;
    let cloudProjectId: string | null = null;
    if (!isPersonal) {
      const localProjectId = asString(raw.projectId);
      cloudProjectId = localProjectId ? (cc.projectMap.get(localProjectId) ?? null) : null;
      if (!cloudProjectId) continue;
      board = await cc.tx.thoughtsBoards.findByProjectId(cloudProjectId);
    }
    if (!board) {
      board = await cc.tx.thoughtsBoards.create({
        type: isPersonal ? BoardType.PERSONAL : BoardType.TEAM,
        projectId: isPersonal ? null : cloudProjectId,
        userId: isPersonal ? cc.cloudUserId : null,
        isPublic: isPersonal ? Boolean(raw.isPublic) : false,
        strings: raw.strings,
        seq: asNumber(raw.seq, 0),
        engineVersion: asNumber(raw.engineVersion, 2),
      });
    }
    cc.boardMap.set(localId, board.id);
    await recordClaimedEntity(
      cc,
      'thoughtsBoard',
      'thoughtsBoards',
      board.id,
      mutationId,
      {
        ...raw,
        id: board.id,
        projectId: board.projectId,
        userId: board.userId,
        _localId: localId,
      },
    );
  }
}

async function claimThoughtBubbles(cc: ClaimContext): Promise<void> {
  const ordered = topoSortByParent(
    cc.input.snapshot.thoughtBubbles ?? [],
    'thoughtBubbleId',
  );
  for (const raw of ordered) {
    const localId = asString(raw.id);
    const localBoardId = asString(raw.thoughtsBoardId);
    if (!localId || !localBoardId) continue;
    const { mutationId, existingEntityId } = await claimMutationKey(
      cc,
      'thoughtBubble',
      localId,
    );
    if (existingEntityId) {
      cc.bubbleMap.set(localId, existingEntityId);
      continue;
    }
    const cloudBoardId = cc.boardMap.get(localBoardId);
    if (!cloudBoardId) continue;
    const existing = await cc.tx.thoughtBubbles.findById(localId);
    if (existing && existing.thoughtsBoardId === cloudBoardId) {
      cc.bubbleMap.set(localId, existing.id);
      continue;
    }
    const rawParent = asString(raw.thoughtBubbleId);
    const cloudParent = rawParent ? (cc.bubbleMap.get(rawParent) ?? null) : null;
    const created = await cc.tx.thoughtBubbles.create({
      thoughtsBoardId: cloudBoardId,
      label: asNullableString(raw.label),
      color: asNullableString(raw.color),
      positionX: asNumber(raw.positionX, 0),
      positionY: asNumber(raw.positionY, 0),
      width: asNumber(raw.width, 600),
      height: asNumber(raw.height, 500),
      thoughtBubbleId: cloudParent,
    });
    cc.bubbleMap.set(localId, created.id);
    await recordClaimedEntity(
      cc,
      'thoughtBubble',
      'thoughtBubbles',
      created.id,
      mutationId,
      {
        ...raw,
        id: created.id,
        thoughtsBoardId: cloudBoardId,
        thoughtBubbleId: cloudParent,
        _localId: localId,
      },
    );
  }
}

async function claimFokeras(cc: ClaimContext): Promise<void> {
  for (const raw of cc.input.snapshot.fokeras ?? []) {
    const localId = asString(raw.id);
    const localBoardId = asString(raw.thoughtsBoardId);
    if (!localId || !localBoardId) continue;
    const { mutationId, existingEntityId } = await claimMutationKey(cc, 'fokera', localId);
    if (existingEntityId) {
      cc.fokeraMap.set(localId, existingEntityId);
      continue;
    }
    const cloudBoardId = cc.boardMap.get(localBoardId);
    if (!cloudBoardId) continue;
    const existingById = await cc.tx.fokeras.findById(localId);
    if (existingById && existingById.thoughtsBoardId === cloudBoardId) {
      cc.fokeraMap.set(localId, existingById.id);
      continue;
    }
    const rawElementId = asNullableString(raw.elementId);
    const mappedElementId = rawElementId
      ? (cc.elementMap.get(rawElementId) ?? rawElementId)
      : null;
    const existingByElement = mappedElementId
      ? await cc.tx.fokeras.findByElementId(mappedElementId)
      : null;
    if (existingByElement && existingByElement.thoughtsBoardId === cloudBoardId) {
      cc.fokeraMap.set(localId, existingByElement.id);
      continue;
    }
    const safeElementId =
      existingByElement && existingByElement.thoughtsBoardId !== cloudBoardId
        ? null
        : mappedElementId;
    const rawBubble = asString(raw.thoughtBubbleId);
    const cloudBubble = rawBubble ? (cc.bubbleMap.get(rawBubble) ?? null) : null;
    const created = await cc.tx.fokeras.create({
      thoughtsBoardId: cloudBoardId,
      elementId: safeElementId,
      name: asNullableString(raw.name),
      content: raw.content,
      positionX: asNumber(raw.positionX, 0),
      positionY: asNumber(raw.positionY, 0),
      width: asNumber(raw.width, 400),
      height: asNumber(raw.height, 300),
      color: asNullableString(raw.color),
      thoughtBubbleId: cloudBubble,
    });
    cc.fokeraMap.set(localId, created.id);
    await recordClaimedEntity(cc, 'fokera', 'fokeras', created.id, mutationId, {
      ...raw,
      id: created.id,
      thoughtsBoardId: cloudBoardId,
      elementId: created.elementId,
      thoughtBubbleId: cloudBubble,
      _localId: localId,
    });
  }
}

async function claimBoardElements(cc: ClaimContext): Promise<void> {
  const ordered = topoSortByParent(cc.input.snapshot.boardElements ?? [], 'parentId');
  for (const raw of ordered) {
    const localId = asString(raw.id);
    const localBoardId = asString(raw.thoughtsBoardId);
    if (!localId || !localBoardId) continue;
    const { mutationId, existingEntityId } = await claimMutationKey(
      cc,
      'boardElement',
      localId,
    );
    if (existingEntityId) {
      cc.elementMap.set(localId, existingEntityId);
      continue;
    }
    const cloudBoardId = cc.boardMap.get(localBoardId);
    if (!cloudBoardId) continue;
    let existingSet = cc.existingBoardElementIds.get(cloudBoardId);
    if (!existingSet) {
      const existingElements = await cc.tx.boardElements.listByBoard(cloudBoardId);
      existingSet = new Set(existingElements.map((el) => el.id));
      cc.existingBoardElementIds.set(cloudBoardId, existingSet);
    }
    if (existingSet.has(localId)) {
      cc.elementMap.set(localId, localId);
      continue;
    }
    const rawParent = asString(raw.parentId);
    const cloudParent = rawParent ? (cc.elementMap.get(rawParent) ?? null) : null;
    const data =
      raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
        ? (raw.data as Record<string, unknown>)
        : {};
    const encryptedDataRaw = await cc.crypto.encryptJson(
      'org',
      cc.input.cloudWorkspaceId,
      BOARD_ELEMENT_CRYPTO_FIELD,
      data,
    );
    const encryptedData =
      encryptedDataRaw && typeof encryptedDataRaw === 'object'
        ? (encryptedDataRaw as Record<string, unknown>)
        : data;
    const created = await cc.tx.boardElements.create({
      thoughtsBoardId: cloudBoardId,
      type: asString(raw.type) ?? 'card',
      parentId: cloudParent,
      index: typeof raw.index === 'string' ? raw.index : 'a0',
      data: encryptedData,
      version: asNumber(raw.version, 1),
      versionNonce: asNumber(raw.versionNonce, 0),
      seq: asNumber(raw.seq, 0),
      isDeleted: Boolean(raw.isDeleted),
      createdById: await resolveClaimUserId(cc, raw.createdById),
    });
    existingSet.add(created.id);
    cc.elementMap.set(localId, created.id);
    await recordClaimedEntity(
      cc,
      'boardElement',
      'boardElements',
      created.id,
      mutationId,
      {
        ...raw,
        id: created.id,
        thoughtsBoardId: cloudBoardId,
        parentId: cloudParent,
        createdById: created.createdById,
        _localId: localId,
      },
    );
  }
}

async function claimKanbanColumns(cc: ClaimContext): Promise<void> {
  for (const raw of cc.input.snapshot.kanbanColumns ?? []) {
    const localId = asString(raw.id);
    const localProjectId = asString(raw.projectId);
    if (!localId || !localProjectId) continue;
    const { mutationId, existingEntityId } = await claimMutationKey(
      cc,
      'kanbanColumn',
      localId,
    );
    if (existingEntityId) {
      cc.columnMap.set(localId, existingEntityId);
      continue;
    }
    const cloudProjectId = cc.projectMap.get(localProjectId);
    if (!cloudProjectId) continue;
    const existing = await cc.tx.kanbanColumns.findById(localId);
    if (existing && existing.projectId === cloudProjectId) {
      cc.columnMap.set(localId, existing.id);
      continue;
    }
    const created = await cc.tx.kanbanColumns.create({
      name: asString(raw.name) ?? 'Column',
      projectId: cloudProjectId,
      position: asNumber(raw.position, 0),
      color: asNullableString(raw.color),
    });
    cc.columnMap.set(localId, created.id);
    await recordClaimedEntity(
      cc,
      'kanbanColumn',
      'kanbanColumns',
      created.id,
      mutationId,
      {
        ...raw,
        id: created.id,
        projectId: cloudProjectId,
        _localId: localId,
      },
    );
  }
}

async function claimKanbanTickets(cc: ClaimContext): Promise<void> {
  for (const raw of cc.input.snapshot.kanbanTickets ?? []) {
    const localId = asString(raw.id);
    const localProjectId = asString(raw.projectId);
    if (!localId || !localProjectId) continue;
    const { mutationId, existingEntityId } = await claimMutationKey(
      cc,
      'kanbanTicket',
      localId,
    );
    if (existingEntityId) {
      cc.ticketMap.set(localId, existingEntityId);
      continue;
    }
    const cloudProjectId = cc.projectMap.get(localProjectId);
    if (!cloudProjectId) continue;
    const existing = await cc.tx.kanbanTickets.findById(localId);
    if (existing && existing.projectId === cloudProjectId) {
      cc.ticketMap.set(localId, existing.id);
      continue;
    }
    const rawStatus = asString(raw.status) ?? 'todo';
    const status = cc.columnMap.get(rawStatus) ?? rawStatus;
    const priority =
      raw.priority === TicketPriority.LOW ||
      raw.priority === TicketPriority.MEDIUM ||
      raw.priority === TicketPriority.HIGH ||
      raw.priority === TicketPriority.URGENT
        ? raw.priority
        : TicketPriority.MEDIUM;
    const created = await cc.tx.kanbanTickets.create({
      title: asString(raw.title) ?? 'Untitled Ticket',
      description: raw.description ?? null,
      priority,
      position: asNumber(raw.position, 0),
      projectId: cloudProjectId,
      authorId: await resolveClaimUserId(cc, raw.authorId),
      status,
      dueDate:
        typeof raw.dueDate === 'string' ? new Date(raw.dueDate) : null,
      completedAt:
        typeof raw.completedAt === 'string' ? new Date(raw.completedAt) : null,
    });
    cc.ticketMap.set(localId, created.id);
    await recordClaimedEntity(
      cc,
      'kanbanTicket',
      'kanbanTickets',
      created.id,
      mutationId,
      {
        ...raw,
        id: created.id,
        projectId: cloudProjectId,
        authorId: created.authorId,
        status,
        _localId: localId,
      },
    );
  }
}

async function claimPluginRecords(cc: ClaimContext): Promise<void> {
  for (const raw of cc.input.snapshot.pluginRecords ?? []) {
    const pluginId = asString(raw.pluginId);
    const namespace = asString(raw.namespace);
    const key = asString(raw.key);
    if (!pluginId || !namespace || !key) continue;
    const localId = `${pluginId}:${namespace}:${key}`;
    const { mutationId, existingEntityId } = await claimMutationKey(
      cc,
      'pluginRecord',
      localId,
    );
    if (existingEntityId) continue;
    const upserted = await cc.tx.pluginRecords.upsert({
      workspaceId: cc.input.cloudWorkspaceId,
      pluginId,
      namespace,
      key,
      value: raw.value ?? null,
      updatedAt: cc.now,
    });
    await recordClaimedEntity(
      cc,
      'pluginRecord',
      'pluginRecords',
      localId,
      mutationId,
      {
        pluginId: upserted.pluginId,
        namespace: upserted.namespace,
        key: upserted.key,
        value: upserted.value,
        version: upserted.version,
        workspaceId: cc.input.cloudWorkspaceId,
      },
    );
  }
}

export async function handleClaimWorkspace(
  ctx: PluginSetupContext,
  input: SyncClaimWorkspaceInput,
  actor: ActorContext,
): Promise<WorkspaceClaimResult> {
  await assertWorkspaceRole(
    ctx.adapters.repos.memberships,
    input.cloudWorkspaceId,
    actor,
    'member',
  );

  const now = ctx.adapters.clock.now();
  return ctx.adapters.unitOfWork.run(async (tx) => {
    const cc: ClaimContext = {
      tx,
      crypto: ctx.adapters.crypto,
      blobs: ctx.adapters.blobs,
      input,
      cloudUserId: actor.userId,
      now,
      counts: {},
      projectMap: new Map(),
      folderMap: new Map(),
      documentMap: new Map(),
      uploadMap: new Map(),
      boardMap: new Map(),
      bubbleMap: new Map(),
      fokeraMap: new Map(),
      elementMap: new Map(),
      columnMap: new Map(),
      ticketMap: new Map(),
      existingBoardElementIds: new Map(),
      verifiedUserIds: new Set([actor.userId]),
    };

    await claimProjects(cc);
    await claimFolders(cc);
    await claimDocuments(cc);
    await claimUploads(cc);
    await claimBookmarks(cc);
    await claimThoughtsBoards(cc);
    await claimThoughtBubbles(cc);
    await claimBoardElements(cc);
    await claimFokeras(cc);
    await claimKanbanColumns(cc);
    await claimKanbanTickets(cc);
    await claimTicketAttachments(cc);
    await claimPluginRecords(cc);

    const cursorSeq = await tx.sync.getLatestSeq(input.cloudWorkspaceId);
    await tx.sync.upsertCursor({
      workspaceId: input.cloudWorkspaceId,
      deviceId: input.deviceId,
      userId: actor.userId,
      lastSeq: cursorSeq,
      lastPulledAt: now,
      lastPushedAt: now,
    });

    return {
      localWorkspaceId: input.localWorkspaceId,
      cloudWorkspaceId: input.cloudWorkspaceId,
      localUserId: input.localUserId,
      cloudUserId: actor.userId,
      deviceId: input.deviceId,
      cursorSeq,
      remappedCounts: cc.counts,
    };
  });
}
