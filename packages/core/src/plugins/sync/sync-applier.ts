import {
  BoardType,
  TicketPriority,
  UploadContext,
  UploadType,
  type BoardElementEntity,
  type SyncMutationOperation,
  type ThoughtsBoardEntity,
  type UploadEntity,
  type WorkspaceClaimSnapshot,
} from '../../domain/entities.js';
import type { CryptoPort, CryptoScope } from '../../ports/crypto.port.js';
import type { CoreRepositories } from '../../ports/persistence.port.js';
import { isCompletedColumn } from '../kanban/kanban.helpers.js';
import {
  BOARD_ELEMENT_CRYPTO_FIELD,
  reconcileBoardElementOp,
  shouldAcceptBoardOp,
} from '../thoughts-board/board-helpers.js';
import { classifyUploadType } from '../uploads/uploads.constants.js';

export interface SyncApplierInput {
  entityType: string;
  entityId: string;
  operation: SyncMutationOperation;
  payload: Record<string, unknown>;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function asNullableString(value: unknown): string | null | undefined {
  if (value === null) return null;
  return typeof value === 'string' ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function parseDate(value: unknown): Date | undefined {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value;
  }
  if (typeof value === 'string' && value.length > 0) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) {
      return new Date(parsed);
    }
  }
  return undefined;
}

function parseNullableDate(value: unknown): Date | null | undefined {
  if (value === null) return null;
  return parseDate(value);
}

function asTicketPriority(value: unknown): TicketPriority {
  if (
    value === TicketPriority.LOW ||
    value === TicketPriority.MEDIUM ||
    value === TicketPriority.HIGH ||
    value === TicketPriority.URGENT
  ) {
    return value;
  }
  return TicketPriority.MEDIUM;
}

export interface SyncApplyContext {
  readonly projectInWorkspace: Map<string, boolean>;
  readonly boardsById: Map<string, ThoughtsBoardEntity | null>;
  readonly boardElementsByBoard: Map<string, Map<string, BoardElementEntity>>;
  readonly knownUsers: Set<string>;
  readonly appliedBoardElements: Map<string, BoardElementEntity[]>;
}

export function createSyncApplyContext(): SyncApplyContext {
  return {
    projectInWorkspace: new Map(),
    boardsById: new Map(),
    boardElementsByBoard: new Map(),
    knownUsers: new Set(),
    appliedBoardElements: new Map(),
  };
}

async function isProjectInWorkspace(
  tx: CoreRepositories,
  projectId: string,
  workspaceId: string,
  cache?: SyncApplyContext,
): Promise<boolean> {
  if (cache) {
    const cacheKey = `${workspaceId}:${projectId}`;
    const cached = cache.projectInWorkspace.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }
    const project = await tx.projects.findById(projectId, { includeDeleted: true });
    const ok = Boolean(project && project.organizationId === workspaceId);
    cache.projectInWorkspace.set(cacheKey, ok);
    return ok;
  }
  const project = await tx.projects.findById(projectId, { includeDeleted: true });
  return Boolean(project && project.organizationId === workspaceId);
}

async function findBoardCached(
  tx: CoreRepositories,
  boardId: string,
  cache?: SyncApplyContext,
): Promise<ThoughtsBoardEntity | null> {
  if (cache && cache.boardsById.has(boardId)) {
    return cache.boardsById.get(boardId) ?? null;
  }
  const board = await tx.thoughtsBoards.findById(boardId);
  if (cache) {
    cache.boardsById.set(boardId, board);
  }
  return board;
}

async function isBoardAuthorized(
  tx: CoreRepositories,
  board: ThoughtsBoardEntity | null,
  workspaceId: string,
  actorId: string,
  cache?: SyncApplyContext,
): Promise<boolean> {
  if (!board) {
    return false;
  }
  if (board.projectId) {
    return isProjectInWorkspace(tx, board.projectId, workspaceId, cache);
  }
  return board.type === BoardType.PERSONAL && board.userId === actorId;
}

async function isBoardIdAuthorized(
  tx: CoreRepositories,
  boardId: string | undefined,
  workspaceId: string,
  actorId: string,
  cache?: SyncApplyContext,
): Promise<boolean> {
  if (!boardId) {
    return false;
  }
  const board = await findBoardCached(tx, boardId, cache);
  return isBoardAuthorized(tx, board, workspaceId, actorId, cache);
}

export interface SyncApplierOptions {
  readonly ensureMissingUsers?: boolean;
  readonly enforceActorId?: boolean;
  readonly crypto?: CryptoPort;
  readonly cache?: SyncApplyContext;
}

function resolveUserId(
  payloadValue: unknown,
  actorId: string,
  options?: SyncApplierOptions,
): string {
  if (options?.enforceActorId) {
    return actorId;
  }
  return asString(payloadValue) ?? actorId;
}

async function ensureReferencedUserExists(
  tx: CoreRepositories,
  userId: string | undefined,
  options?: SyncApplierOptions,
): Promise<void> {
  if (!options?.ensureMissingUsers || !userId) {
    return;
  }
  if (options.cache?.knownUsers.has(userId)) {
    return;
  }
  const existing = await tx.users.findById(userId);
  if (existing) {
    options.cache?.knownUsers.add(userId);
    return;
  }
  let email = `${userId}@synced.logyxcode.local`;
  if (await tx.users.findByEmail(email)) {
    email = `${userId}.${Date.now()}@synced.logyxcode.local`;
  }
  await tx.users.create({
    id: userId,
    name: 'Synced Collaborator',
    email,
    emailVerified: true,
  });
  options.cache?.knownUsers.add(userId);
}

async function applyProjectChange(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  const existing = await tx.projects.findById(change.entityId, {
    includeDeleted: true,
  });
  if (existing && existing.organizationId !== workspaceId) {
    return false;
  }
  if (change.operation === 'delete') {
    if (!existing) return false;
    if (existing.deletedAt === null) {
      await tx.projects.softDelete(
        existing.id,
        parseDate(change.payload.deletedAt) ?? new Date(),
      );
    }
    return true;
  }
  const name = asString(change.payload.name);
  const position = asNumber(change.payload.position);
  if (existing) {
    if (name !== undefined || position !== undefined) {
      await tx.projects.update(existing.id, { name, position });
    }
    if (existing.deletedAt !== null && change.payload.deletedAt == null) {
      await tx.projects.restore(existing.id);
    }
    return true;
  }
  if (!name) return false;
  const authorId = resolveUserId(change.payload.authorId, actorId, options);
  await ensureReferencedUserExists(tx, authorId, options);
  const created = await tx.projects.create({
    id: change.entityId,
    name,
    authorId,
    organizationId: workspaceId,
    position: position ?? 0,
  });
  const deletedAt = parseDate(change.payload.deletedAt);
  if (deletedAt) {
    await tx.projects.softDelete(created.id, deletedAt);
  }
  return true;
}

async function applyFolderChange(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  const existing = await tx.folders.findById(change.entityId, {
    includeDeleted: true,
    includeProject: true,
  });
  if (existing && !(await isProjectInWorkspace(tx, existing.projectId, workspaceId, options?.cache))) {
    return false;
  }
  if (change.operation === 'delete') {
    if (!existing) return false;
    if (existing.deletedAt === null) {
      await tx.folders.softDelete(
        existing.id,
        parseDate(change.payload.deletedAt) ?? new Date(),
      );
    }
    return true;
  }
  const name = asString(change.payload.name);
  const parentId = asNullableString(change.payload.parentId);
  if (existing) {
    if (name !== undefined || parentId !== undefined) {
      await tx.folders.update(existing.id, { name, parentId });
    }
    if (existing.deletedAt !== null && change.payload.deletedAt == null) {
      await tx.folders.restore(existing.id);
    }
    return true;
  }
  const projectId = asString(change.payload.projectId);
  if (!name || !projectId || !(await isProjectInWorkspace(tx, projectId, workspaceId, options?.cache))) {
    return false;
  }
  const authorId = resolveUserId(change.payload.authorId, actorId, options);
  await ensureReferencedUserExists(tx, authorId, options);
  await tx.folders.create({
    id: change.entityId,
    name,
    authorId,
    projectId,
    parentId: parentId ?? null,
  });
  return true;
}

async function applyDocumentChange(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  const existing = await tx.documents.findById(change.entityId, {
    includeDeleted: true,
  });
  if (existing && !(await isProjectInWorkspace(tx, existing.projectId, workspaceId, options?.cache))) {
    return false;
  }
  if (change.operation === 'delete') {
    if (!existing) return false;
    if (existing.deletedAt === null) {
      await tx.documents.softDelete(
        existing.id,
        parseDate(change.payload.deletedAt) ?? new Date(),
      );
    }
    return true;
  }
  const p = change.payload;
  if (existing) {
    const targetProjectId = asString(p.projectId);
    const validTargetProject =
      targetProjectId && (await isProjectInWorkspace(tx, targetProjectId, workspaceId, options?.cache))
        ? targetProjectId
        : undefined;
    const updatedBy = resolveUserId(p.updatedBy, actorId, options);
    await ensureReferencedUserExists(tx, updatedBy, options);
    const encContent =
      p.content !== undefined && p.content !== null && options?.crypto
        ? await options.crypto.encryptJson(
            'org',
            workspaceId,
            'Document.content',
            p.content,
          )
        : p.content;
    const rawContentVal = asNullableString(p.rawContent);
    const encRawContent =
      typeof rawContentVal === 'string' &&
      rawContentVal.length > 0 &&
      options?.crypto
        ? await options.crypto.encryptText(
            'org',
            workspaceId,
            'Document.rawContent',
            rawContentVal,
          )
        : rawContentVal;
    await tx.documents.update(existing.id, {
      ...(asString(p.name) !== undefined ? { name: asString(p.name) } : {}),
      ...(p.content !== undefined ? { content: encContent } : {}),
      ...(rawContentVal !== undefined ? { rawContent: encRawContent } : {}),
      ...(validTargetProject ? { projectId: validTargetProject } : {}),
      ...(asNullableString(p.folderId) !== undefined
        ? { folderId: asNullableString(p.folderId) }
        : {}),
      ...(asBoolean(p.isPublic) !== undefined ? { isPublic: asBoolean(p.isPublic) } : {}),
      ...(asNullableString(p.shareToken) !== undefined
        ? { shareToken: asNullableString(p.shareToken) }
        : {}),
      ...(asNumber(p.version) !== undefined ? { version: asNumber(p.version) } : {}),
      updatedBy,
    });
    if (existing.deletedAt !== null && p.deletedAt == null) {
      await tx.documents.restore(existing.id);
    }
    return true;
  }
  const projectId = asString(p.projectId);
  if (!projectId || !(await isProjectInWorkspace(tx, projectId, workspaceId, options?.cache))) {
    return false;
  }
  const authorId = resolveUserId(p.authorId, actorId, options);
  await ensureReferencedUserExists(tx, authorId, options);
  const encContent =
    p.content !== undefined && p.content !== null && options?.crypto
      ? await options.crypto.encryptJson(
          'org',
          workspaceId,
          'Document.content',
          p.content,
        )
      : p.content;
  const rawContentVal = asNullableString(p.rawContent) ?? null;
  const encRawContent =
    typeof rawContentVal === 'string' &&
    rawContentVal.length > 0 &&
    options?.crypto
      ? await options.crypto.encryptText(
          'org',
          workspaceId,
          'Document.rawContent',
          rawContentVal,
        )
      : rawContentVal;
  const created = await tx.documents.create({
    id: change.entityId,
    name: asString(p.name) ?? 'Untitled',
    content: encContent,
    rawContent: encRawContent,
    authorId,
    projectId,
    folderId: asNullableString(p.folderId) ?? null,
  });
  if (
    asBoolean(p.isPublic) !== undefined ||
    asNullableString(p.shareToken) !== undefined ||
    asNumber(p.version) !== undefined
  ) {
    const updatedBy = resolveUserId(p.updatedBy, actorId, options);
    await ensureReferencedUserExists(tx, updatedBy, options);
    await tx.documents.update(created.id, {
      ...(asBoolean(p.isPublic) !== undefined ? { isPublic: asBoolean(p.isPublic) } : {}),
      ...(asNullableString(p.shareToken) !== undefined
        ? { shareToken: asNullableString(p.shareToken) }
        : {}),
      ...(asNumber(p.version) !== undefined ? { version: asNumber(p.version) } : {}),
      updatedBy,
    });
  }
  return true;
}

async function applyBookmarkChange(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  const documentId = asString(change.payload.documentId) ?? change.entityId;
  const userId = resolveUserId(change.payload.userId, actorId, options);
  const doc = await tx.documents.findById(documentId, { includeDeleted: true });
  if (!doc || !(await isProjectInWorkspace(tx, doc.projectId, workspaceId, options?.cache))) {
    return false;
  }
  const existing = await tx.bookmarks.findByUserAndDocument(userId, documentId);
  if (change.operation === 'delete') {
    if (!existing) return false;
    await tx.bookmarks.deleteById(existing.id);
    return true;
  }
  if (!existing) {
    await ensureReferencedUserExists(tx, userId, options);
    await tx.bookmarks.create({
      id: change.entityId,
      userId,
      documentId,
      projectId: doc.projectId,
    });
  }
  return true;
}

async function applyThoughtsBoardChange(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  if (change.operation === 'delete') {
    return false;
  }
  const p = change.payload;
  const existing = await tx.thoughtsBoards.findById(change.entityId);
  if (existing) {
    if (!(await isBoardAuthorized(tx, existing, workspaceId, actorId, options?.cache))) {
      return false;
    }
    await tx.thoughtsBoards.update(existing.id, {
      ...(asBoolean(p.isPublic) !== undefined ? { isPublic: asBoolean(p.isPublic) } : {}),
      ...(asNullableString(p.shareToken) !== undefined
        ? { shareToken: asNullableString(p.shareToken) }
        : {}),
      ...(p.strings !== undefined ? { strings: p.strings } : {}),
      ...(asNumber(p.seq) !== undefined ? { seq: asNumber(p.seq) } : {}),
      ...(asNumber(p.engineVersion) !== undefined
        ? { engineVersion: asNumber(p.engineVersion) }
        : {}),
    });
    return true;
  }
  const boardType = p.type === BoardType.PERSONAL ? BoardType.PERSONAL : BoardType.TEAM;
  if (boardType === BoardType.PERSONAL) {
    const ownerId = resolveUserId(p.userId, actorId, options);
    if (ownerId !== actorId) return false;
    await ensureReferencedUserExists(tx, ownerId, options);
    await tx.thoughtsBoards.create({
      id: change.entityId,
      type: BoardType.PERSONAL,
      userId: ownerId,
      isPublic: asBoolean(p.isPublic),
      shareToken: asNullableString(p.shareToken) ?? null,
      strings: p.strings,
      seq: asNumber(p.seq),
      engineVersion: asNumber(p.engineVersion),
    });
    return true;
  }
  const projectId = asString(p.projectId);
  if (!projectId || !(await isProjectInWorkspace(tx, projectId, workspaceId, options?.cache))) {
    return false;
  }
  await tx.thoughtsBoards.create({
    id: change.entityId,
    type: BoardType.TEAM,
    projectId,
    isPublic: asBoolean(p.isPublic),
    shareToken: asNullableString(p.shareToken) ?? null,
    strings: p.strings,
    seq: asNumber(p.seq),
    engineVersion: asNumber(p.engineVersion),
  });
  return true;
}

async function applyThoughtBubbleChange(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  const p = change.payload;
  if (change.operation === 'delete') {
    const targetIds = Array.isArray(p.ids)
      ? p.ids.filter((id): id is string => typeof id === 'string')
      : [change.entityId];
    const rows = await tx.thoughtBubbles.findByIds(targetIds);
    const allowedIds: string[] = [];
    for (const row of rows) {
      if (await isBoardIdAuthorized(tx, row.thoughtsBoardId, workspaceId, actorId, options?.cache)) {
        allowedIds.push(row.id);
      }
    }
    if (allowedIds.length === 0) return false;
    if (p.deleteFokeras === true) {
      await tx.fokeras.deleteByBubbleIds(allowedIds);
    } else {
      await tx.fokeras.clearBubbleReference(allowedIds);
    }
    await tx.thoughtBubbles.clearParentReference(allowedIds);
    await tx.thoughtBubbles.deleteByIds(allowedIds);
    return true;
  }
  const existing = await tx.thoughtBubbles.findById(change.entityId);
  if (existing) {
    if (!(await isBoardIdAuthorized(tx, existing.thoughtsBoardId, workspaceId, actorId, options?.cache))) {
      return false;
    }
    await tx.thoughtBubbles.update(existing.id, {
      ...(asNullableString(p.label) !== undefined ? { label: asNullableString(p.label) } : {}),
      ...(asNullableString(p.color) !== undefined ? { color: asNullableString(p.color) } : {}),
      ...(asNumber(p.positionX) !== undefined ? { positionX: asNumber(p.positionX) } : {}),
      ...(asNumber(p.positionY) !== undefined ? { positionY: asNumber(p.positionY) } : {}),
      ...(asNumber(p.width) !== undefined ? { width: asNumber(p.width) } : {}),
      ...(asNumber(p.height) !== undefined ? { height: asNumber(p.height) } : {}),
      ...(asNullableString(p.thoughtBubbleId) !== undefined
        ? { thoughtBubbleId: asNullableString(p.thoughtBubbleId) }
        : {}),
    });
    return true;
  }
  const boardId = asString(p.thoughtsBoardId);
  if (!(await isBoardIdAuthorized(tx, boardId, workspaceId, actorId, options?.cache))) {
    return false;
  }
  await tx.thoughtBubbles.create({
    id: change.entityId,
    thoughtsBoardId: boardId!,
    label: asNullableString(p.label) ?? null,
    color: asNullableString(p.color) ?? null,
    positionX: asNumber(p.positionX) ?? 0,
    positionY: asNumber(p.positionY) ?? 0,
    width: asNumber(p.width),
    height: asNumber(p.height),
    thoughtBubbleId: asNullableString(p.thoughtBubbleId) ?? null,
  });
  return true;
}

async function applyFokeraChange(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  const p = change.payload;
  if (change.operation === 'delete') {
    const targetIds = Array.isArray(p.ids)
      ? p.ids.filter((id): id is string => typeof id === 'string')
      : [change.entityId];
    const rows = await tx.fokeras.findByIds(targetIds);
    const allowedIds: string[] = [];
    for (const row of rows) {
      if (await isBoardIdAuthorized(tx, row.thoughtsBoardId, workspaceId, actorId, options?.cache)) {
        allowedIds.push(row.id);
      }
    }
    if (allowedIds.length === 0) return false;
    await tx.fokeras.deleteByIds(allowedIds);
    return true;
  }
  const requestedElementId = asNullableString(p.elementId);
  const existingById = await tx.fokeras.findById(change.entityId);
  if (existingById) {
    if (!(await isBoardIdAuthorized(tx, existingById.thoughtsBoardId, workspaceId, actorId, options?.cache))) {
      return false;
    }
    let nextElementIdPatch: { elementId?: string | null } = {};
    if (requestedElementId !== undefined) {
      if (requestedElementId === null || requestedElementId === existingById.elementId) {
        nextElementIdPatch = { elementId: requestedElementId };
      } else {
        const elementOwner = await tx.fokeras.findByElementId(requestedElementId);
        if (!elementOwner || elementOwner.id === existingById.id) {
          nextElementIdPatch = { elementId: requestedElementId };
        }
      }
    }
    await tx.fokeras.update(existingById.id, {
      ...nextElementIdPatch,
      ...(asNullableString(p.name) !== undefined ? { name: asNullableString(p.name) } : {}),
      ...(p.content !== undefined ? { content: p.content } : {}),
      ...(asNumber(p.positionX) !== undefined ? { positionX: asNumber(p.positionX) } : {}),
      ...(asNumber(p.positionY) !== undefined ? { positionY: asNumber(p.positionY) } : {}),
      ...(asNumber(p.width) !== undefined ? { width: asNumber(p.width) } : {}),
      ...(asNumber(p.height) !== undefined ? { height: asNumber(p.height) } : {}),
      ...(asNullableString(p.color) !== undefined ? { color: asNullableString(p.color) } : {}),
      ...(asNullableString(p.thoughtBubbleId) !== undefined
        ? { thoughtBubbleId: asNullableString(p.thoughtBubbleId) }
        : {}),
    });
    return true;
  }
  const existingByElement = requestedElementId
    ? await tx.fokeras.findByElementId(requestedElementId)
    : null;
  if (
    existingByElement &&
    (await isBoardIdAuthorized(tx, existingByElement.thoughtsBoardId, workspaceId, actorId, options?.cache))
  ) {
    await tx.fokeras.update(existingByElement.id, {
      ...(asNullableString(p.name) !== undefined ? { name: asNullableString(p.name) } : {}),
      ...(p.content !== undefined ? { content: p.content } : {}),
      ...(asNumber(p.positionX) !== undefined ? { positionX: asNumber(p.positionX) } : {}),
      ...(asNumber(p.positionY) !== undefined ? { positionY: asNumber(p.positionY) } : {}),
      ...(asNumber(p.width) !== undefined ? { width: asNumber(p.width) } : {}),
      ...(asNumber(p.height) !== undefined ? { height: asNumber(p.height) } : {}),
      ...(asNullableString(p.color) !== undefined ? { color: asNullableString(p.color) } : {}),
      ...(asNullableString(p.thoughtBubbleId) !== undefined
        ? { thoughtBubbleId: asNullableString(p.thoughtBubbleId) }
        : {}),
    });
    return true;
  }
  const boardId = asString(p.thoughtsBoardId);
  if (!(await isBoardIdAuthorized(tx, boardId, workspaceId, actorId, options?.cache))) {
    return false;
  }
  await tx.fokeras.create({
    id: change.entityId,
    thoughtsBoardId: boardId!,
    elementId: existingByElement ? null : (requestedElementId ?? null),
    name: asNullableString(p.name) ?? null,
    content: p.content,
    positionX: asNumber(p.positionX) ?? 0,
    positionY: asNumber(p.positionY) ?? 0,
    width: asNumber(p.width),
    height: asNumber(p.height),
    color: asNullableString(p.color) ?? null,
    thoughtBubbleId: asNullableString(p.thoughtBubbleId) ?? null,
  });
  return true;
}

async function getBoardElementsMapCached(
  tx: CoreRepositories,
  boardId: string,
  cache?: SyncApplyContext,
): Promise<Map<string, BoardElementEntity>> {
  if (cache) {
    const existingMap = cache.boardElementsByBoard.get(boardId);
    if (existingMap) {
      return existingMap;
    }
  }
  const rows = await tx.boardElements.listByBoard(boardId);
  const map = new Map<string, BoardElementEntity>();
  for (const row of rows) {
    map.set(row.id, row);
  }
  if (cache) {
    cache.boardElementsByBoard.set(boardId, map);
  }
  return map;
}

function recordAppliedBoardElement(
  cache: SyncApplyContext | undefined,
  boardId: string,
  saved: BoardElementEntity,
  plainData: Record<string, unknown>,
): void {
  if (!cache) {
    return;
  }
  const list = cache.appliedBoardElements.get(boardId) ?? [];
  const nextEntity: BoardElementEntity = { ...saved, data: plainData };
  const existingIdx = list.findIndex((item) => item.id === saved.id);
  if (existingIdx >= 0) {
    list[existingIdx] = nextEntity;
  } else {
    list.push(nextEntity);
  }
  cache.appliedBoardElements.set(boardId, list);
}

function hasFieldClocks(data: Record<string, unknown> | undefined): boolean {
  return Boolean(
    data &&
      data._fieldClocks &&
      typeof data._fieldClocks === 'object' &&
      !Array.isArray(data._fieldClocks),
  );
}

async function applySingleBoardElement(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  elementId: string,
  operation: SyncMutationOperation,
  p: Record<string, unknown>,
  options?: SyncApplierOptions,
): Promise<boolean> {
  const boardId = asString(p.thoughtsBoardId) ?? asString(p.boardId);
  const cache = options?.cache;
  const board = boardId ? await findBoardCached(tx, boardId, cache) : null;
  if (!(await isBoardAuthorized(tx, board, workspaceId, actorId, cache))) {
    return false;
  }
  const boardCryptoScope: { scope: CryptoScope; scopeId: string } | null =
    board?.projectId
      ? { scope: 'org', scopeId: workspaceId }
      : board?.userId
        ? { scope: 'user', scopeId: board.userId }
        : null;
  const encryptElementData = async (
    raw: Record<string, unknown>,
  ): Promise<Record<string, unknown>> => {
    if (!options?.crypto || !boardCryptoScope) {
      return raw;
    }
    const encrypted = await options.crypto.encryptJson(
      boardCryptoScope.scope,
      boardCryptoScope.scopeId,
      BOARD_ELEMENT_CRYPTO_FIELD,
      raw,
    );
    return encrypted && typeof encrypted === 'object'
      ? (encrypted as Record<string, unknown>)
      : raw;
  };
  const decryptElementData = async (
    raw: Record<string, unknown>,
  ): Promise<Record<string, unknown>> => {
    if (!options?.crypto || !boardCryptoScope) {
      return raw;
    }
    const decrypted = await options.crypto.decryptJson<Record<string, unknown>>(
      boardCryptoScope.scope,
      boardCryptoScope.scopeId,
      BOARD_ELEMENT_CRYPTO_FIELD,
      raw,
    );
    return decrypted && typeof decrypted === 'object' ? decrypted : raw;
  };
  const boardMap = await getBoardElementsMapCached(tx, boardId!, cache);
  const existing = boardMap.get(elementId);
  const incomingVersion = asNumber(p.version);
  const incomingNonce = asNumber(p.versionNonce) ?? 0;
  if (operation === 'delete') {
    if (!existing) return false;
    if (
      incomingVersion !== undefined &&
      !shouldAcceptBoardOp(existing, {
        version: incomingVersion,
        versionNonce: incomingNonce,
      })
    ) {
      return false;
    }
    const saved = await tx.boardElements.update(existing.id, {
      isDeleted: true,
      ...(incomingVersion !== undefined ? { version: incomingVersion } : {}),
      ...(asNumber(p.versionNonce) !== undefined
        ? { versionNonce: asNumber(p.versionNonce) }
        : {}),
      ...(asNumber(p.seq) !== undefined ? { seq: asNumber(p.seq) } : {}),
    });
    boardMap.set(saved.id, saved);
    const plainData = asRecord(p.data) ?? existing.data;
    recordAppliedBoardElement(cache, boardId!, saved, plainData);
    return true;
  }
  if (existing) {
    const rawData = asRecord(p.data);
    const needsFieldClockCheck =
      hasFieldClocks(rawData) || hasFieldClocks(existing.data);
    const decryptedExistingData =
      needsFieldClockCheck && options?.crypto && boardCryptoScope
        ? await decryptElementData(existing.data)
        : existing.data;
    if (incomingVersion !== undefined || needsFieldClockCheck) {
      const incomingOp = {
        id: existing.id,
        type: asString(p.type) ?? existing.type,
        parentId:
          asNullableString(p.parentId) !== undefined
            ? asNullableString(p.parentId)
            : existing.parentId,
        index: typeof p.index === 'string' ? p.index : existing.index,
        data: rawData ?? decryptedExistingData,
        version: incomingVersion ?? existing.version,
        versionNonce: asNumber(p.versionNonce) ?? existing.versionNonce,
        isDeleted: asBoolean(p.isDeleted) ?? existing.isDeleted,
      };
      const reconciled = reconcileBoardElementOp(
        { ...existing, data: decryptedExistingData },
        incomingOp,
      );
      if (reconciled.outcome === 'reject') {
        return false;
      }
      if (reconciled.outcome === 'merge' && reconciled.resolved) {
        const merged = reconciled.resolved;
        const saved = await tx.boardElements.update(existing.id, {
          ...(asString(p.type) !== undefined ? { type: asString(p.type) } : {}),
          parentId: merged.parentId,
          index: merged.index,
          data: await encryptElementData(merged.data),
          version: merged.version,
          versionNonce: merged.versionNonce,
          ...(asNumber(p.seq) !== undefined ? { seq: asNumber(p.seq) } : {}),
          isDeleted: merged.isDeleted,
        });
        boardMap.set(saved.id, saved);
        recordAppliedBoardElement(cache, boardId!, saved, merged.data);
        return true;
      }
    }
    const saved = await tx.boardElements.update(existing.id, {
      ...(asString(p.type) !== undefined ? { type: asString(p.type) } : {}),
      ...(asNullableString(p.parentId) !== undefined
        ? { parentId: asNullableString(p.parentId) }
        : {}),
      ...(typeof p.index === 'string' ? { index: p.index } : {}),
      ...(rawData ? { data: await encryptElementData(rawData) } : {}),
      ...(incomingVersion !== undefined ? { version: incomingVersion } : {}),
      ...(asNumber(p.versionNonce) !== undefined
        ? { versionNonce: asNumber(p.versionNonce) }
        : {}),
      ...(asNumber(p.seq) !== undefined ? { seq: asNumber(p.seq) } : {}),
      ...(asBoolean(p.isDeleted) !== undefined
        ? { isDeleted: asBoolean(p.isDeleted) }
        : {}),
    });
    boardMap.set(saved.id, saved);
    recordAppliedBoardElement(cache, boardId!, saved, rawData ?? existing.data);
    return true;
  }
  const createdById = resolveUserId(p.createdById, actorId, options);
  await ensureReferencedUserExists(tx, createdById, options);
  const plainData = asRecord(p.data) ?? {};
  const saved = await tx.boardElements.create({
    id: elementId,
    thoughtsBoardId: boardId!,
    type: asString(p.type) ?? 'card',
    parentId: asNullableString(p.parentId) ?? null,
    index: typeof p.index === 'string' ? p.index : 'a0',
    data: await encryptElementData(plainData),
    version: asNumber(p.version) ?? 1,
    versionNonce: asNumber(p.versionNonce) ?? 0,
    seq: asNumber(p.seq) ?? 0,
    isDeleted: asBoolean(p.isDeleted) ?? false,
    createdById,
  });
  boardMap.set(saved.id, saved);
  recordAppliedBoardElement(cache, boardId!, saved, plainData);
  return true;
}

async function applyBoardElementChange(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  if (Array.isArray(change.payload.elements)) {
    const batchBoardId = asString(change.payload.boardId);
    let anyApplied = false;
    for (const raw of change.payload.elements) {
      const rec = asRecord(raw);
      const id = asString(rec?.id);
      if (!rec || !id) continue;
      const merged = batchBoardId && !rec.thoughtsBoardId
        ? { ...rec, thoughtsBoardId: batchBoardId }
        : rec;
      const op: SyncMutationOperation = rec.isDeleted === true ? 'delete' : 'upsert';
      if (
        await applySingleBoardElement(
          tx,
          workspaceId,
          actorId,
          id,
          op,
          merged,
          options,
        )
      ) {
        anyApplied = true;
      }
    }
    return anyApplied;
  }
  return applySingleBoardElement(
    tx,
    workspaceId,
    actorId,
    change.entityId,
    change.operation,
    change.payload,
    options,
  );
}

async function applyKanbanColumnChange(
  tx: CoreRepositories,
  workspaceId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  const existing = await tx.kanbanColumns.findById(change.entityId);
  if (existing && !(await isProjectInWorkspace(tx, existing.projectId, workspaceId, options?.cache))) {
    return false;
  }
  if (change.operation === 'delete') {
    if (!existing) return false;
    return tx.kanbanColumns.delete(existing.id);
  }
  const p = change.payload;
  if (existing) {
    await tx.kanbanColumns.update(existing.id, {
      ...(asString(p.name) !== undefined ? { name: asString(p.name) } : {}),
      ...(asNullableString(p.color) !== undefined ? { color: asNullableString(p.color) } : {}),
      ...(asNumber(p.position) !== undefined ? { position: asNumber(p.position) } : {}),
    });
    return true;
  }
  const projectId = asString(p.projectId);
  const name = asString(p.name);
  if (!name || !projectId || !(await isProjectInWorkspace(tx, projectId, workspaceId, options?.cache))) {
    return false;
  }
  await tx.kanbanColumns.create({
    id: change.entityId,
    name,
    projectId,
    position: asNumber(p.position) ?? 0,
    color: asNullableString(p.color) ?? null,
  });
  return true;
}

async function applyKanbanTicketChange(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  const p = change.payload;
  if (change.operation === 'delete' && p.clearCompleted === true) {
    const projectId = asString(p.projectId) ?? change.entityId;
    if (!(await isProjectInWorkspace(tx, projectId, workspaceId, options?.cache))) {
      return false;
    }
    const cols = await tx.kanbanColumns.listByProject(projectId);
    const completedIds = cols
      .filter((col) => isCompletedColumn(col.name, col.id))
      .map((col) => col.id);
    if (completedIds.length > 0) {
      await tx.kanbanTickets.deleteByProjectAndStatuses(projectId, completedIds);
    }
    return true;
  }
  const existing = await tx.kanbanTickets.findById(change.entityId);
  if (existing && !(await isProjectInWorkspace(tx, existing.projectId, workspaceId, options?.cache))) {
    return false;
  }
  if (change.operation === 'delete') {
    if (!existing) return false;
    return tx.kanbanTickets.delete(existing.id);
  }
  const syncAssignees = async (ticketId: string): Promise<void> => {
    if (!Array.isArray(p.assigneeIds)) {
      return;
    }
    const candidateIds = Array.from(
      new Set(
        p.assigneeIds.filter(
          (id): id is string => typeof id === 'string' && id.length > 0,
        ),
      ),
    );
    const validIds: string[] = [];
    for (const uid of candidateIds) {
      if (options?.enforceActorId) {
        if (await tx.users.findById(uid)) {
          validIds.push(uid);
        }
      } else {
        await ensureReferencedUserExists(tx, uid, options);
        validIds.push(uid);
      }
    }
    await tx.ticketCollaboration.replaceAssignees(ticketId, validIds);
  };
  if (existing) {
    await tx.kanbanTickets.update(existing.id, {
      ...(asString(p.title) !== undefined ? { title: asString(p.title) } : {}),
      ...(p.description !== undefined ? { description: p.description } : {}),
      ...(p.priority !== undefined ? { priority: asTicketPriority(p.priority) } : {}),
      ...(asNumber(p.position) !== undefined ? { position: asNumber(p.position) } : {}),
      ...(asString(p.status) !== undefined ? { status: asString(p.status) } : {}),
      ...(parseNullableDate(p.dueDate) !== undefined
        ? { dueDate: parseNullableDate(p.dueDate) }
        : {}),
      ...(parseNullableDate(p.completedAt) !== undefined
        ? { completedAt: parseNullableDate(p.completedAt) }
        : {}),
    });
    await syncAssignees(existing.id);
    return true;
  }
  const projectId = asString(p.projectId);
  const title = asString(p.title);
  const status = asString(p.status);
  if (
    !projectId ||
    !title ||
    !status ||
    !(await isProjectInWorkspace(tx, projectId, workspaceId, options?.cache))
  ) {
    return false;
  }
  const authorId = resolveUserId(p.authorId, actorId, options);
  await ensureReferencedUserExists(tx, authorId, options);
  await tx.kanbanTickets.create({
    id: change.entityId,
    title,
    description: p.description ?? null,
    priority: asTicketPriority(p.priority),
    position: asNumber(p.position) ?? 0,
    projectId,
    authorId,
    status,
    dueDate: parseNullableDate(p.dueDate) ?? null,
    completedAt: parseNullableDate(p.completedAt) ?? null,
  });
  await syncAssignees(change.entityId);
  return true;
}

async function applyPluginRecordChange(
  tx: CoreRepositories,
  workspaceId: string,
  change: SyncApplierInput,
): Promise<boolean> {
  const p = change.payload;
  const fallbackParts = change.entityId.split(':');
  const pluginId = asString(p.pluginId) ?? asString(fallbackParts[0]);
  const namespace = asString(p.namespace) ?? asString(fallbackParts[1]);
  const key =
    asString(p.key) ??
    (fallbackParts.length >= 3 ? fallbackParts.slice(2).join(':') : undefined);
  if (!pluginId || !namespace || !key) {
    return false;
  }
  if (change.operation === 'delete') {
    return tx.pluginRecords.softDelete(
      { workspaceId, pluginId, namespace, key },
      parseDate(p.deletedAt) ?? new Date(),
    );
  }
  await tx.pluginRecords.upsert({
    workspaceId,
    pluginId,
    namespace,
    key,
    value: p.value ?? null,
    updatedAt: parseDate(p.updatedAt),
  });
  return true;
}

function asUploadType(value: unknown, mimeType: string): UploadType {
  if (
    value === UploadType.IMAGE ||
    value === UploadType.VIDEO ||
    value === UploadType.FILE
  ) {
    return value;
  }
  return classifyUploadType(mimeType);
}

function asUploadContext(value: unknown): UploadContext {
  if (
    value === UploadContext.EDITOR_INLINE ||
    value === UploadContext.DOCUMENT_ATTACHMENT ||
    value === UploadContext.USER_AVATAR ||
    value === UploadContext.TICKET_ATTACHMENT ||
    value === UploadContext.BOARD_IMAGE
  ) {
    return value;
  }
  return UploadContext.DOCUMENT_ATTACHMENT;
}

async function resolveUploadWorkspaceMatch(
  tx: CoreRepositories,
  workspaceId: string,
  target: {
    readonly projectId?: string | null;
    readonly documentId?: string | null;
    readonly folderId?: string | null;
  },
  cache?: SyncApplyContext,
): Promise<{ authorized: boolean; projectId: string | null }> {
  if (target.projectId) {
    const ok = await isProjectInWorkspace(tx, target.projectId, workspaceId, cache);
    return { authorized: ok, projectId: ok ? target.projectId : null };
  }
  if (target.documentId) {
    const doc = await tx.documents.findById(target.documentId, {
      includeDeleted: true,
    });
    if (doc && (await isProjectInWorkspace(tx, doc.projectId, workspaceId, cache))) {
      return { authorized: true, projectId: doc.projectId };
    }
    return { authorized: false, projectId: null };
  }
  if (target.folderId) {
    const folder = await tx.folders.findById(target.folderId, {
      includeDeleted: true,
    });
    if (folder && (await isProjectInWorkspace(tx, folder.projectId, workspaceId, cache))) {
      return { authorized: true, projectId: folder.projectId };
    }
    return { authorized: false, projectId: null };
  }
  return { authorized: false, projectId: null };
}

async function isExistingUploadInWorkspace(
  tx: CoreRepositories,
  upload: UploadEntity,
  workspaceId: string,
  cache?: SyncApplyContext,
): Promise<boolean> {
  const match = await resolveUploadWorkspaceMatch(
    tx,
    workspaceId,
    {
      projectId: upload.projectId,
      documentId: upload.documentId,
      folderId: upload.folderId,
    },
    cache,
  );
  return match.authorized;
}

async function applyUploadChange(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  const p = change.payload;
  const key = asString(p.key);
  const existing =
    (await tx.uploads.findById(change.entityId, { includeDeleted: true })) ??
    (key ? await tx.uploads.findByKey(key, { includeDeleted: true }) : null);

  if (existing && !(await isExistingUploadInWorkspace(tx, existing, workspaceId, options?.cache))) {
    return false;
  }

  if (change.operation === 'delete') {
    if (!existing) return false;
    if (existing.deletedAt === null) {
      await tx.uploads.softDelete(
        existing.id,
        parseDate(p.deletedAt) ?? new Date(),
      );
    }
    return true;
  }

  const rawFolderId = asNullableString(p.folderId);
  const verifiedFolder =
    typeof rawFolderId === 'string' && rawFolderId.length > 0
      ? await tx.folders.findById(rawFolderId, { includeDeleted: true })
      : null;
  const resolvedFolderId = verifiedFolder ? verifiedFolder.id : null;

  const rawDocumentId = asNullableString(p.documentId);
  const verifiedDocument =
    typeof rawDocumentId === 'string' && rawDocumentId.length > 0
      ? await tx.documents.findById(rawDocumentId, { includeDeleted: true })
      : null;
  const resolvedDocumentId = verifiedDocument ? verifiedDocument.id : null;

  if (existing) {
    const filename = asString(p.filename);
    const url = asString(p.url);
    const patch: { filename?: string; folderId?: string | null; url?: string } = {};
    if (filename !== undefined) patch.filename = filename;
    if (rawFolderId !== undefined) patch.folderId = resolvedFolderId;
    if (url !== undefined) patch.url = url;
    if (Object.keys(patch).length > 0) {
      await tx.uploads.update(existing.id, patch);
    }
    if (existing.deletedAt !== null && p.deletedAt == null) {
      await tx.uploads.restore(existing.id);
    }
    return true;
  }

  const url = asString(p.url);
  const filename = asString(p.filename);
  const mimeType = asString(p.mimeType);
  const size = asNumber(p.size);
  if (!key || !url || !filename || !mimeType || size === undefined || size < 0) {
    return false;
  }

  const targetMatch = await resolveUploadWorkspaceMatch(
    tx,
    workspaceId,
    {
      projectId: asString(p.projectId),
      documentId: resolvedDocumentId,
      folderId: resolvedFolderId,
    },
    options?.cache,
  );
  if (!targetMatch.authorized || !targetMatch.projectId) {
    return false;
  }

  const uploadedBy = resolveUserId(p.uploadedBy, actorId, options);
  await ensureReferencedUserExists(tx, uploadedBy, options);

  const created = await tx.uploads.create({
    id: change.entityId,
    key,
    url,
    filename,
    mimeType,
    size,
    type: asUploadType(p.type, mimeType),
    context: asUploadContext(p.context),
    uploadedBy,
    documentId: resolvedDocumentId,
    projectId: targetMatch.projectId,
    folderId: resolvedFolderId,
  });

  const deletedAt = parseDate(p.deletedAt);
  if (deletedAt) {
    await tx.uploads.softDelete(created.id, deletedAt);
  }
  return true;
}

async function applyTicketAttachmentChange(
  tx: CoreRepositories,
  workspaceId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  const p = change.payload;
  const fallbackParts = change.entityId.split(':');
  const ticketId = asString(p.ticketId) ?? asString(fallbackParts[0]);
  const uploadId = asString(p.uploadId) ?? asString(fallbackParts[1]);
  if (!ticketId || !uploadId) {
    return false;
  }
  const ticket = await tx.kanbanTickets.findByIdHydrated(ticketId);
  if (!ticket || !(await isProjectInWorkspace(tx, ticket.projectId, workspaceId, options?.cache))) {
    return false;
  }
  if (change.operation === 'delete') {
    await tx.ticketLinks.removeAttachment(ticketId, uploadId);
    return true;
  }
  const upload = await tx.uploads.findById(uploadId, { includeDeleted: true });
  if (!upload) {
    return false;
  }
  if (!ticket.attachments.some((att) => att.uploadId === uploadId)) {
    await tx.ticketLinks.addAttachment(ticketId, uploadId);
  }
  return true;
}

async function applyDocumentLinkChange(
  tx: CoreRepositories,
  workspaceId: string,
  change: SyncApplierInput,
  cache?: SyncApplyContext,
): Promise<boolean> {
  const p = change.payload;
  const sourceId = asString(p.sourceId) ?? change.entityId;
  if (!sourceId) {
    return false;
  }
  const sourceDoc = await tx.documents.findById(sourceId, { includeDeleted: true });
  const effectiveProjectId = asString(p.projectId) ?? sourceDoc?.projectId;
  if (
    !effectiveProjectId ||
    !(await isProjectInWorkspace(tx, effectiveProjectId, workspaceId, cache))
  ) {
    return false;
  }
  const nextTargetIds =
    change.operation === 'delete'
      ? []
      : Array.isArray(p.targetIds)
        ? Array.from(
            new Set(
              p.targetIds.filter(
                (id): id is string => typeof id === 'string' && id.length > 0,
              ),
            ),
          )
        : [];
  const existingLinks = await tx.documents.listLinksBySource(sourceId);
  const existingSet = new Set(existingLinks.map((link) => link.targetId));
  const nextSet = new Set(nextTargetIds);
  const toAdd = nextTargetIds.filter((id) => !existingSet.has(id));
  const toRemove = Array.from(existingSet).filter((id) => !nextSet.has(id));

  if (toAdd.length > 0 || toRemove.length > 0) {
    await tx.documents.replaceLinks(sourceId, effectiveProjectId, toAdd, toRemove);
  }
  return true;
}

async function applyTicketCommentChange(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  const cache = options?.cache;
  if (change.operation === 'delete') {
    const existingComment = await tx.ticketCollaboration.findCommentById(change.entityId);
    if (!existingComment) {
      return false;
    }
    const parentTicket = await tx.kanbanTickets.findById(existingComment.ticketId);
    if (
      !parentTicket ||
      !(await isProjectInWorkspace(tx, parentTicket.projectId, workspaceId, cache))
    ) {
      return false;
    }
    await tx.ticketCollaboration.deleteComment(existingComment.id);
    return true;
  }

  const existingComment = await tx.ticketCollaboration.findCommentById(change.entityId);
  if (existingComment) {
    return true;
  }
  const p = change.payload;
  const ticketId = asString(p.ticketId);
  const content = typeof p.content === 'string' ? p.content : undefined;
  if (!ticketId || content === undefined) {
    return false;
  }
  const ticket = await tx.kanbanTickets.findById(ticketId);
  if (!ticket || !(await isProjectInWorkspace(tx, ticket.projectId, workspaceId, cache))) {
    return false;
  }
  const authorId = resolveUserId(p.authorId, actorId, options);
  await ensureReferencedUserExists(tx, authorId, options);
  await tx.ticketCollaboration.addComment({
    id: change.entityId,
    ticketId,
    authorId,
    content,
  });
  return true;
}

async function applyTicketDocumentLinkChange(
  tx: CoreRepositories,
  workspaceId: string,
  change: SyncApplierInput,
  cache?: SyncApplyContext,
): Promise<boolean> {
  const p = change.payload;
  const fallbackParts = change.entityId.split(':');
  const ticketId = asString(p.ticketId) ?? asString(fallbackParts[0]);
  const documentId = asString(p.documentId) ?? asString(fallbackParts[1]);
  if (!ticketId || !documentId) {
    return false;
  }
  const ticket = await tx.kanbanTickets.findById(ticketId);
  if (!ticket || !(await isProjectInWorkspace(tx, ticket.projectId, workspaceId, cache))) {
    return false;
  }
  if (change.operation === 'delete') {
    await tx.ticketLinks.unlinkDocument(ticketId, documentId);
    return true;
  }
  const doc = await tx.documents.findById(documentId, { includeDeleted: true });
  if (!doc || !(await isProjectInWorkspace(tx, doc.projectId, workspaceId, cache))) {
    return false;
  }
  await tx.ticketLinks.linkDocument(ticketId, documentId);
  return true;
}

async function applyTicketFokeraLinkChange(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  cache?: SyncApplyContext,
): Promise<boolean> {
  const p = change.payload;
  const fallbackParts = change.entityId.split(':');
  const ticketId = asString(p.ticketId) ?? asString(fallbackParts[0]);
  const fokeraId = asString(p.fokeraId) ?? asString(fallbackParts[1]);
  if (!ticketId || !fokeraId) {
    return false;
  }
  const ticket = await tx.kanbanTickets.findById(ticketId);
  if (!ticket || !(await isProjectInWorkspace(tx, ticket.projectId, workspaceId, cache))) {
    return false;
  }
  if (change.operation === 'delete') {
    await tx.ticketLinks.unlinkFokera(ticketId, fokeraId);
    return true;
  }
  const fokera = await tx.fokeras.findById(fokeraId);
  if (
    !fokera ||
    !(await isBoardIdAuthorized(tx, fokera.thoughtsBoardId, workspaceId, actorId, cache))
  ) {
    return false;
  }
  await tx.ticketLinks.linkFokera(ticketId, fokeraId);
  return true;
}

async function applyTicketWatcherChange(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  options?: SyncApplierOptions,
): Promise<boolean> {
  const p = change.payload;
  const cache = options?.cache;
  const fallbackParts = change.entityId.split(':');
  const ticketId = asString(p.ticketId) ?? asString(fallbackParts[0]);
  if (!ticketId) {
    return false;
  }
  const ticket = await tx.kanbanTickets.findById(ticketId);
  if (!ticket || !(await isProjectInWorkspace(tx, ticket.projectId, workspaceId, cache))) {
    return false;
  }
  const userId = resolveUserId(p.userId, actorId, options);
  const watching =
    typeof p.watching === 'boolean' ? p.watching : change.operation !== 'delete';
  await ensureReferencedUserExists(tx, userId, options);
  const watchers = await tx.ticketCollaboration.findWatcherUserIds(ticketId);
  if (watchers.includes(userId) !== watching) {
    await tx.ticketCollaboration.toggleWatcher(ticketId, userId);
  }
  return true;
}

export async function applySyncChangeToRepositories(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  change: SyncApplierInput,
  options: SyncApplierOptions = {},
): Promise<boolean> {
  switch (change.entityType) {
    case 'project':
      return applyProjectChange(tx, workspaceId, actorId, change, options);
    case 'folder':
      return applyFolderChange(tx, workspaceId, actorId, change, options);
    case 'document':
      return applyDocumentChange(tx, workspaceId, actorId, change, options);
    case 'documentLink':
      return applyDocumentLinkChange(tx, workspaceId, change, options.cache);
    case 'upload':
      return applyUploadChange(tx, workspaceId, actorId, change, options);
    case 'bookmark':
      return applyBookmarkChange(tx, workspaceId, actorId, change, options);
    case 'thoughtsBoard':
      return applyThoughtsBoardChange(tx, workspaceId, actorId, change, options);
    case 'thoughtBubble':
      return applyThoughtBubbleChange(tx, workspaceId, actorId, change, options);
    case 'fokera':
      return applyFokeraChange(tx, workspaceId, actorId, change, options);
    case 'boardElement':
      return applyBoardElementChange(tx, workspaceId, actorId, change, options);
    case 'kanbanColumn':
      return applyKanbanColumnChange(tx, workspaceId, change, options);
    case 'kanbanTicket':
      return applyKanbanTicketChange(tx, workspaceId, actorId, change, options);
    case 'ticketComment':
      return applyTicketCommentChange(tx, workspaceId, actorId, change, options);
    case 'ticketDocumentLink':
      return applyTicketDocumentLinkChange(tx, workspaceId, change, options.cache);
    case 'ticketFokeraLink':
      return applyTicketFokeraLinkChange(tx, workspaceId, actorId, change, options.cache);
    case 'ticketWatcher':
      return applyTicketWatcherChange(tx, workspaceId, actorId, change, options);
    case 'ticketAttachment':
      return applyTicketAttachmentChange(tx, workspaceId, change, options);
    case 'pluginRecord':
      return applyPluginRecordChange(tx, workspaceId, change);
    default:
      return false;
  }
}

function topoSortRecords(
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

export async function importWorkspaceSnapshotToRepositories(
  tx: CoreRepositories,
  workspaceId: string,
  actorId: string,
  snapshot: WorkspaceClaimSnapshot,
  options: SyncApplierOptions = {},
): Promise<number> {
  const effectiveOptions: SyncApplierOptions = options.cache
    ? options
    : { ...options, cache: createSyncApplyContext() };
  let importedCount = 0;

  const applyList = async (
    entityType: string,
    items: readonly Record<string, unknown>[] | undefined,
    resolveEntityId: (item: Record<string, unknown>) => string | undefined = (
      item,
    ) => asString(item.id),
  ): Promise<void> => {
    if (!items || items.length === 0) {
      return;
    }
    for (const payload of items) {
      if (
        entityType === 'pluginRecord' &&
        asString(payload.pluginId) === 'desktop.runtime'
      ) {
        continue;
      }
      const entityId = resolveEntityId(payload);
      if (!entityId) {
        continue;
      }
      const ok = await applySyncChangeToRepositories(
        tx,
        workspaceId,
        actorId,
        { entityType, entityId, operation: 'upsert', payload },
        effectiveOptions,
      );
      if (ok) {
        importedCount += 1;
      }
    }
  };

  await applyList('project', snapshot.projects);
  await applyList(
    'folder',
    snapshot.folders ? topoSortRecords(snapshot.folders, 'parentId') : undefined,
  );
  await applyList('document', snapshot.documents);
  await applyList('upload', snapshot.uploads);
  await applyList(
    'bookmark',
    snapshot.bookmarks,
    (item) => asString(item.id) ?? asString(item.documentId),
  );
  await applyList('thoughtsBoard', snapshot.thoughtsBoards);
  await applyList(
    'thoughtBubble',
    snapshot.thoughtBubbles
      ? topoSortRecords(snapshot.thoughtBubbles, 'thoughtBubbleId')
      : undefined,
  );
  await applyList('fokera', snapshot.fokeras);
  await applyList(
    'boardElement',
    snapshot.boardElements
      ? topoSortRecords(snapshot.boardElements, 'parentId')
      : undefined,
  );
  await applyList('kanbanColumn', snapshot.kanbanColumns);
  await applyList('kanbanTicket', snapshot.kanbanTickets);
  await applyList('ticketAttachment', snapshot.ticketAttachments, (item) => {
    const ticketId = asString(item.ticketId);
    const uploadId = asString(item.uploadId);
    return ticketId && uploadId
      ? `${ticketId}:${uploadId}`
      : asString(item.id);
  });
  await applyList('pluginRecord', snapshot.pluginRecords, (item) => {
    const pluginId = asString(item.pluginId);
    const namespace = asString(item.namespace);
    const key = asString(item.key);
    if (!pluginId || !namespace || !key) {
      return undefined;
    }
    return `${pluginId}:${namespace}:${key}`;
  });

  return importedCount;
}
