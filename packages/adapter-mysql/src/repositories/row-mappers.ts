import type {
  DocumentAuthorSummary,
  DocumentEntity,
  FokeraEntity,
  KanbanColumnEntity,
  KanbanTicketEntity,
  NotificationEntity,
  NotificationWithActor,
  PluginRecordEntity,
  ProjectSummary,
  SyncChangeEntity,
  SyncCursorEntity,
  SyncMutationOperation,
  ThoughtBubbleEntity,
  TicketCommentEntity,
  TicketPriority,
  UploadContext,
  UploadEntity,
  UploadType,
  UserEntity,
} from '@logyx/core/domain';
import type { MysqlParam } from '../executor/mysql-executor.js';

export type MysqlDateValue = string | Date;

export interface DocumentRow {
  id: string;
  sid: number | string;
  name: string;
  content?: unknown;
  rawContent?: string | null;
  authorId: string;
  projectId: string;
  folderId: string | null;
  isPublic: number | boolean;
  shareToken: string | null;
  version: number | string;
  updatedBy: string | null;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
  deletedAt: MysqlDateValue | null;
  author_id?: string | null;
  author_name?: string | null;
  author_email?: string | null;
  author_image?: string | null;
}

export function toIso(date: Date): string {
  return date.toISOString();
}

export function toMysqlDateTime(date: Date): string {
  return date.toISOString().slice(0, 23).replace('T', ' ');
}

export function toNullableMysqlDateTime(date: Date | null | undefined): string | null {
  if (date === null || date === undefined) {
    return null;
  }
  return toMysqlDateTime(date);
}

export function mysqlDateTimeSelect(columnExpr: string, alias: string): string {
  return `DATE_FORMAT(${columnExpr}, '%Y-%m-%dT%H:%i:%s.%fZ') AS \`${alias}\``;
}

export function parseDate(value: MysqlDateValue): Date {
  return value instanceof Date ? new Date(value.getTime()) : new Date(value);
}

export function parseNullableDate(value: MysqlDateValue | null | undefined): Date | null {
  if (value === null || value === undefined) {
    return null;
  }
  return parseDate(value);
}

export function parseJson(value: unknown): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string') {
    return JSON.parse(value) as unknown;
  }
  return value;
}

export function parseJsonSafe(value: unknown): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== 'string') {
    return value;
  }
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

export function parseJsonObject(value: unknown): Record<string, unknown> {
  const parsed = parseJsonSafe(value);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    return parsed as Record<string, unknown>;
  }
  return {};
}

export function orderEntitiesByIds<T extends { id: string }>(
  entities: readonly T[],
  orderedIds: readonly string[],
): T[] {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  return orderedIds
    .map((id) => byId.get(id))
    .filter((entity): entity is T => entity !== undefined);
}

export function stringifyJson(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  return JSON.stringify(value);
}

export function toNullableJsonString(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string') {
    return value;
  }
  return JSON.stringify(value);
}

const MYSQL_MAX_BIGINT_LIMIT = '18446744073709551615';

export function buildPaginationClause(skip?: number, take?: number): string {
  const parts: string[] = [];
  if (take !== undefined) {
    const safeTake = Number.isFinite(take) ? Math.max(0, Math.floor(take)) : 0;
    parts.push(`LIMIT ${safeTake}`);
  } else if (skip !== undefined) {
    parts.push(`LIMIT ${MYSQL_MAX_BIGINT_LIMIT}`);
  }
  if (skip !== undefined) {
    const safeSkip = Number.isFinite(skip) ? Math.max(0, Math.floor(skip)) : 0;
    parts.push(`OFFSET ${safeSkip}`);
  }
  return parts.length > 0 ? ` ${parts.join(' ')}` : '';
}

export function toBool(value: number | boolean): boolean {
  return typeof value === 'boolean' ? value : value !== 0;
}

export function fromBool(value: boolean): number {
  return value ? 1 : 0;
}

export function buildPlaceholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}

export function mapAuthorSummary(row: {
  author_id?: string | null;
  author_name?: string | null;
  author_email?: string | null;
  author_image?: string | null;
}): DocumentAuthorSummary | null {
  if (!row.author_id) {
    return null;
  }
  return {
    id: row.author_id,
    name: row.author_name ?? null,
    email: row.author_email ?? null,
    image: row.author_image ?? null,
  };
}

export function mapProjectSummary(
  id: string | null | undefined,
  organizationId: string | null | undefined,
  name: string | null | undefined,
  authorId: string | null | undefined,
  deletedAt: MysqlDateValue | null | undefined,
): ProjectSummary | null {
  if (!id || !organizationId) {
    return null;
  }
  return {
    id,
    organizationId,
    name: name ?? null,
    authorId: authorId ?? null,
    deletedAt: parseNullableDate(deletedAt),
  };
}

export function mapDocumentRow(
  row: DocumentRow,
  includeContent: boolean,
): DocumentEntity {
  const base: DocumentEntity = {
    id: row.id,
    sid: Number(row.sid),
    name: row.name,
    authorId: row.authorId,
    projectId: row.projectId,
    folderId: row.folderId,
    isPublic: toBool(row.isPublic),
    shareToken: row.shareToken,
    version: Number(row.version),
    updatedBy: row.updatedBy,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
    deletedAt: parseNullableDate(row.deletedAt),
    author: mapAuthorSummary(row),
  };

  if (!includeContent) {
    return base;
  }

  return {
    ...base,
    content: parseJson(row.content),
    rawContent: row.rawContent ?? null,
  };
}

export function appendPatchField(
  assignments: string[],
  params: MysqlParam[],
  column: string,
  value: MysqlParam | undefined,
): void {
  if (value === undefined) {
    return;
  }
  assignments.push(`\`${column}\` = ?`);
  params.push(value);
}

export interface KanbanColumnRow {
  id: string;
  name: string;
  projectId: string;
  position: number | string;
  color: string | null;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
}

export interface KanbanTicketRow {
  id: string;
  title: string;
  description?: unknown;
  priority: TicketPriority;
  position: number | string;
  projectId: string;
  authorId: string;
  status: string;
  dueDate: MysqlDateValue | null;
  completedAt: MysqlDateValue | null;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
}

export interface TicketCommentRow {
  id: string;
  content: string;
  ticketId: string;
  authorId: string;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
}

export interface PrefixedUserRow {
  u_id: string;
  u_name: string | null;
  u_email: string;
  u_emailVerified: number | boolean;
  u_image: string | null;
  u_settings: unknown;
  u_createdAt: MysqlDateValue;
  u_updatedAt: MysqlDateValue;
}

export interface PrefixedUploadRow {
  up_id: string;
  up_key: string;
  up_url: string;
  up_filename: string;
  up_mimeType: string;
  up_size: number | string;
  up_type: UploadType;
  up_context: UploadContext;
  up_uploadedBy: string;
  up_documentId: string | null;
  up_projectId: string | null;
  up_folderId: string | null;
  up_createdAt: MysqlDateValue;
  up_updatedAt: MysqlDateValue;
  up_deletedAt: MysqlDateValue | null;
}

export interface PrefixedFokeraRow {
  f_id: string;
  f_thoughtsBoardId: string;
  f_elementId: string | null;
  f_name: string | null;
  f_content: unknown;
  f_positionX: number | string;
  f_positionY: number | string;
  f_width: number | string;
  f_height: number | string;
  f_color: string | null;
  f_thoughtBubbleId: string | null;
  f_createdAt: MysqlDateValue;
  f_updatedAt: MysqlDateValue;
}

export function mapKanbanColumnRow(row: KanbanColumnRow): KanbanColumnEntity {
  return {
    id: row.id,
    name: row.name,
    projectId: row.projectId,
    position: Number(row.position),
    color: row.color ?? null,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

export function mapKanbanTicketRow(
  row: KanbanTicketRow,
  includeDescription = true,
): KanbanTicketEntity {
  return {
    id: row.id,
    title: row.title,
    description: includeDescription ? parseJsonSafe(row.description) : null,
    priority: row.priority,
    position: Number(row.position),
    projectId: row.projectId,
    authorId: row.authorId,
    status: row.status,
    dueDate: parseNullableDate(row.dueDate),
    completedAt: parseNullableDate(row.completedAt),
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

export function mapTicketCommentRow(row: TicketCommentRow): TicketCommentEntity {
  return {
    id: row.id,
    content: row.content,
    ticketId: row.ticketId,
    authorId: row.authorId,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

export function mapPrefixedUserRow(row: PrefixedUserRow): UserEntity {
  return {
    id: row.u_id,
    name: row.u_name ?? null,
    email: row.u_email,
    emailVerified: toBool(row.u_emailVerified),
    image: row.u_image ?? null,
    settings: toNullableJsonString(row.u_settings),
    createdAt: parseDate(row.u_createdAt),
    updatedAt: parseDate(row.u_updatedAt),
  };
}

export function mapPrefixedUploadRow(row: PrefixedUploadRow): UploadEntity {
  return {
    id: row.up_id,
    key: row.up_key,
    url: row.up_url,
    filename: row.up_filename,
    mimeType: row.up_mimeType,
    size: Number(row.up_size),
    type: row.up_type,
    context: row.up_context,
    uploadedBy: row.up_uploadedBy,
    documentId: row.up_documentId ?? null,
    projectId: row.up_projectId ?? null,
    folderId: row.up_folderId ?? null,
    createdAt: parseDate(row.up_createdAt),
    updatedAt: parseDate(row.up_updatedAt),
    deletedAt: parseNullableDate(row.up_deletedAt),
  };
}

export function mapPrefixedFokeraRow(row: PrefixedFokeraRow): FokeraEntity {
  return {
    id: row.f_id,
    thoughtsBoardId: row.f_thoughtsBoardId,
    elementId: row.f_elementId ?? null,
    name: row.f_name ?? null,
    content: parseJsonSafe(row.f_content),
    positionX: Number(row.f_positionX),
    positionY: Number(row.f_positionY),
    width: Number(row.f_width),
    height: Number(row.f_height),
    color: row.f_color ?? null,
    thoughtBubbleId: row.f_thoughtBubbleId ?? null,
    createdAt: parseDate(row.f_createdAt),
    updatedAt: parseDate(row.f_updatedAt),
  };
}

export const PREFIXED_USER_SELECT = `
  u.\`id\` AS \`u_id\`, u.\`name\` AS \`u_name\`, u.\`email\` AS \`u_email\`,
  u.\`emailVerified\` AS \`u_emailVerified\`, u.\`image\` AS \`u_image\`,
  u.\`settings\` AS \`u_settings\`, u.\`createdAt\` AS \`u_createdAt\`,
  u.\`updatedAt\` AS \`u_updatedAt\`
`;

export const PREFIXED_UPLOAD_SELECT = `
  up.\`id\` AS \`up_id\`, up.\`key\` AS \`up_key\`, up.\`url\` AS \`up_url\`,
  up.\`filename\` AS \`up_filename\`, up.\`mimeType\` AS \`up_mimeType\`,
  up.\`size\` AS \`up_size\`, up.\`type\` AS \`up_type\`, up.\`context\` AS \`up_context\`,
  up.\`uploadedBy\` AS \`up_uploadedBy\`, up.\`documentId\` AS \`up_documentId\`,
  up.\`projectId\` AS \`up_projectId\`, up.\`folderId\` AS \`up_folderId\`,
  up.\`createdAt\` AS \`up_createdAt\`, up.\`updatedAt\` AS \`up_updatedAt\`,
  up.\`deletedAt\` AS \`up_deletedAt\`
`;

export const PREFIXED_FOKERA_SELECT = `
  f.\`id\` AS \`f_id\`, f.\`thoughtsBoardId\` AS \`f_thoughtsBoardId\`,
  f.\`elementId\` AS \`f_elementId\`, f.\`name\` AS \`f_name\`,
  f.\`content\` AS \`f_content\`, f.\`positionX\` AS \`f_positionX\`,
  f.\`positionY\` AS \`f_positionY\`, f.\`width\` AS \`f_width\`,
  f.\`height\` AS \`f_height\`, f.\`color\` AS \`f_color\`,
  f.\`thoughtBubbleId\` AS \`f_thoughtBubbleId\`,
  f.\`createdAt\` AS \`f_createdAt\`, f.\`updatedAt\` AS \`f_updatedAt\`
`;

export interface ThoughtBubbleRow {
  id: string;
  thoughtsBoardId: string;
  label: string | null;
  color: string | null;
  positionX: number | string;
  positionY: number | string;
  width: number | string;
  height: number | string;
  thoughtBubbleId: string | null;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
}

export function mapThoughtBubbleRow(row: ThoughtBubbleRow): ThoughtBubbleEntity {
  return {
    id: row.id,
    thoughtsBoardId: row.thoughtsBoardId,
    label: row.label ?? null,
    color: row.color ?? null,
    positionX: Number(row.positionX),
    positionY: Number(row.positionY),
    width: Number(row.width),
    height: Number(row.height),
    thoughtBubbleId: row.thoughtBubbleId ?? null,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

export interface NotificationRow {
  id: string;
  userId: string;
  actorId: string;
  type: string;
  projectId: string | null;
  ticketId: string | null;
  docId: string | null;
  boardId: string | null;
  message: string;
  action: string;
  priority: string | null;
  metadata: unknown;
  read: number | boolean;
  createdAt: MysqlDateValue;
  docName: string | null;
  ticketTitle: string | null;
}

export interface NotificationWithActorRow extends NotificationRow {
  actor_name?: string | null;
  actor_email?: string | null;
}

export function mapNotificationRow(row: NotificationRow): NotificationEntity {
  return {
    id: row.id,
    userId: row.userId,
    actorId: row.actorId,
    type: row.type,
    message: row.message,
    action: row.action,
    priority: row.priority ?? null,
    projectId: row.projectId ?? null,
    ticketId: row.ticketId ?? null,
    ticketTitle: row.ticketTitle ?? null,
    docId: row.docId ?? null,
    docName: row.docName ?? null,
    boardId: row.boardId ?? null,
    metadata: parseJsonObject(row.metadata),
    read: toBool(row.read),
    createdAt: parseDate(row.createdAt),
  };
}

export function mapNotificationWithActorRow(
  row: NotificationWithActorRow,
): NotificationWithActor {
  return {
    ...mapNotificationRow(row),
    actorName: row.actor_name || row.actor_email || 'Unknown',
  };
}

export function escapeLikeSubstring(value: string): string {
  return value
    .replaceAll('|', '||')
    .replaceAll('%', '|%')
    .replaceAll('_', '|_');
}

export interface PluginRecordRow {
  id: string;
  workspaceId: string;
  pluginId: string;
  namespace: string;
  key: string;
  value: unknown;
  version: number | string;
  updatedAt: MysqlDateValue;
  deletedAt: MysqlDateValue | null;
}

export interface SyncCursorRow {
  id: string;
  workspaceId: string;
  deviceId: string;
  userId: string;
  lastSeq: number | string;
  lastPulledAt: MysqlDateValue;
  lastPushedAt: MysqlDateValue | null;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
}

export interface SyncChangeRow {
  id: string;
  workspaceId: string;
  seq: number | string;
  entityType: string;
  entityId: string;
  operation: SyncMutationOperation;
  payload: unknown;
  mutationId: string;
  deviceId: string | null;
  actorId: string;
  baseVersion: number | string | null;
  serverVersion: number | string;
  createdAt: MysqlDateValue;
}

export function mapPluginRecordRow(row: PluginRecordRow): PluginRecordEntity {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    pluginId: row.pluginId,
    namespace: row.namespace,
    key: row.key,
    value: parseJsonSafe(row.value),
    version: Number(row.version),
    updatedAt: parseDate(row.updatedAt),
    deletedAt: parseNullableDate(row.deletedAt),
  };
}

export function mapSyncCursorRow(row: SyncCursorRow): SyncCursorEntity {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    deviceId: row.deviceId,
    userId: row.userId,
    lastSeq: Number(row.lastSeq),
    lastPulledAt: parseDate(row.lastPulledAt),
    lastPushedAt: parseNullableDate(row.lastPushedAt),
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

export function mapSyncChangeRow(row: SyncChangeRow): SyncChangeEntity {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    seq: Number(row.seq),
    entityType: row.entityType,
    entityId: row.entityId,
    operation: row.operation,
    payload: parseJsonObject(row.payload),
    mutationId: row.mutationId,
    deviceId: row.deviceId ?? null,
    actorId: row.actorId,
    baseVersion:
      row.baseVersion === null || row.baseVersion === undefined
        ? null
        : Number(row.baseVersion),
    serverVersion: Number(row.serverVersion),
    createdAt: parseDate(row.createdAt),
  };
}
