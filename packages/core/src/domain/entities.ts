export const UploadContext = {
  EDITOR_INLINE: 'EDITOR_INLINE',
  DOCUMENT_ATTACHMENT: 'DOCUMENT_ATTACHMENT',
  USER_AVATAR: 'USER_AVATAR',
  TICKET_ATTACHMENT: 'TICKET_ATTACHMENT',
  BOARD_IMAGE: 'BOARD_IMAGE',
} as const;
export type UploadContext = (typeof UploadContext)[keyof typeof UploadContext];

export const UploadType = {
  IMAGE: 'IMAGE',
  VIDEO: 'VIDEO',
  FILE: 'FILE',
} as const;
export type UploadType = (typeof UploadType)[keyof typeof UploadType];

export type OperationType = 'update' | 'insert' | 'delete';

export interface DocumentAuthorSummary {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

export interface ProjectSummary {
  id: string;
  organizationId: string;
  name?: string | null;
  authorId?: string | null;
  deletedAt?: Date | null;
}

export interface FolderSummary {
  id: string;
  projectId: string;
  name?: string | null;
  authorId?: string | null;
  deletedAt?: Date | null;
  project?: ProjectSummary | null;
}

export interface MemberSummary {
  id?: string;
  organizationId: string;
  userId: string;
  role: string | null;
}

export interface UserProfileSummary {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

export interface UserEntity {
  id: string;
  name: string | null;
  email: string;
  emailVerified: boolean;
  image: string | null;
  settings: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ApiKeyEntity {
  id: string;
  name: string;
  keyHash: string;
  prefix: string;
  userId: string;
  lastUsedAt: Date | null;
  createdAt: Date;
  expiresAt: Date | null;
}

export interface ApiKeyUserSummary {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  emailVerified: boolean;
}

export interface ApiKeyWithUser extends ApiKeyEntity {
  user: ApiKeyUserSummary | null;
}

export interface CreatedApiKeyResult extends ApiKeyEntity {
  key: string;
}

export interface OrganizationEntity {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  metadata: string | null;
  createdAt: Date;
}

export interface MemberWithUser extends MemberSummary {
  id: string;
  email: string | null;
  createdAt: Date;
  user?: UserProfileSummary | null;
}

export type PlanTier =
  | 'FREE'
  | 'PRO_TRIAL'
  | 'PRO'
  | 'TEAM'
  | 'FOUNDER_UNLIMITED'
  | 'LOCAL_UNLIMITED';

export interface StoredPlanMetadata {
  readonly tier?: PlanTier;
  readonly expiresAt?: string;
  readonly externalSubscriptionId?: string;
  readonly signature?: string;
}

export interface WorkspacePlanStatus {
  workspaceId: string;
  tier: PlanTier;
  isTrialActive: boolean;
  trialDaysRemaining: number;
  trialEndsAt: string | null;
  isFounderUnlimited: boolean;
  maxProjects: number;
  maxDocuments: number;
  maxCanvasElements: number;
  mcpWriteEnabled: boolean;
}

export interface ProjectEntity {
  id: string;
  name: string;
  authorId: string;
  organizationId: string;
  position: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  author?: UserProfileSummary | null;
}

export interface FolderEntity {
  id: string;
  name: string;
  authorId: string;
  projectId: string;
  parentId: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  author?: UserProfileSummary | null;
  project?: ProjectSummary | null;
}

export interface DocumentEntity {
  id: string;
  sid: number;
  name: string;
  content?: unknown;
  rawContent?: string | null;
  authorId: string;
  projectId: string;
  folderId: string | null;
  isPublic: boolean;
  shareToken: string | null;
  version: number;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  author?: DocumentAuthorSummary | null;
  project?: ProjectSummary | null;
}

export interface DocumentOperationEntity {
  id: string;
  docId: string;
  blockId: string;
  userId: string;
  opType: OperationType;
  beforeData: unknown;
  afterData: unknown;
  createdAt: Date;
}

export interface DocumentLinkEntity {
  id: string;
  sourceId: string;
  targetId: string;
  projectId: string;
  createdAt: Date;
}

export interface BookmarkEntity {
  id: string;
  userId: string;
  documentId: string;
  projectId: string;
  createdAt: Date;
  document?: DocumentEntity | null;
}

export interface UploadEntity {
  id: string;
  key: string;
  url: string;
  filename: string;
  mimeType: string;
  size: number;
  type: UploadType;
  context: UploadContext;
  uploadedBy: string;
  documentId: string | null;
  projectId: string | null;
  folderId: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface UploadWithRelations extends UploadEntity {
  user?: UserProfileSummary | null;
  project?: ProjectSummary | null;
  document?: (Pick<DocumentEntity, 'id' | 'name' | 'projectId'> & {
    project?: ProjectSummary | null;
  }) | null;
  folder?: FolderSummary | null;
}

export interface DocumentGraphNode {
  id: string;
  name: string;
  linkCount: number;
  kind: string;
  elementId?: string;
}

export interface DocumentGraphEdge {
  sourceId: string;
  targetId: string;
  relation?: string;
}

export interface DocumentGraphEntity {
  nodes: DocumentGraphNode[];
  edges: DocumentGraphEdge[];
}

export interface ProjectGraphSnapshot {
  documents: Array<{ id: string; name: string }>;
  documentLinks: Array<{ sourceId: string; targetId: string }>;
  tickets: Array<{ id: string; title: string }>;
  ticketDocumentLinks: Array<{ ticketId: string; documentId: string }>;
  ticketFokeraLinks: Array<{ ticketId: string; fokeraId: string }>;
  fokeras: Array<{ id: string; elementId?: string | null; name: string }>;
  boardElements: Array<{
    id: string;
    type: string;
    parentId?: string | null;
    isDeleted?: boolean;
    data: unknown;
  }>;
}

export interface SyncOutboxEntry {
  id: string;
  workspaceId: string;
  entityType: string;
  entityId: string;
  operation: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  status: 'pending' | 'synced' | 'failed';
  createdAt: Date;
  syncedAt: Date | null;
  error: string | null;
}

export interface PluginRecord {
  id: string;
  name: string;
  version: string;
  enabled: boolean;
  permissions: string[];
  installedAt: Date;
  updatedAt: Date;
}

export const BoardType = {
  PERSONAL: 'PERSONAL',
  TEAM: 'TEAM',
} as const;
export type BoardType = (typeof BoardType)[keyof typeof BoardType];

export interface RedStringRecord {
  id?: string;
  fromFokeraId: string;
  toFokeraId: string;
  color?: string | null;
  label?: string | null;
  [key: string]: unknown;
}

export interface ThoughtsBoardEntity {
  id: string;
  type: BoardType;
  projectId: string | null;
  userId: string | null;
  isPublic: boolean;
  shareToken: string | null;
  strings: unknown;
  seq: number;
  engineVersion: number;
  updatedAt: Date;
}

export interface BoardElementEntity {
  id: string;
  thoughtsBoardId: string;
  type: string;
  parentId: string | null;
  index: string;
  data: Record<string, unknown>;
  version: number;
  versionNonce: number;
  seq: number;
  isDeleted: boolean;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BoardElementOp {
  id: string;
  type: string;
  parentId?: string | null;
  index: string;
  data: Record<string, unknown>;
  version: number;
  versionNonce: number;
  isDeleted: boolean;
}

export interface ApplyBoardOpsResult {
  seq: number;
  accepted: BoardElementEntity[];
  rejected: BoardElementEntity[];
}

export interface BoardElementTransform {
  id: string;
  x: number;
  y: number;
  width?: number | null;
  height?: number | null;
  angle?: number | null;
}

export interface BoardCollaboratorPresence {
  boardId: string;
  userId: string;
  clientId?: string | null;
  presenceSeq?: number | null;
  name: string;
  color: string;
  cursor: { x: number; y: number } | null;
  selectedIds: string[];
  chatMessage?: string | null;
  liveTransforms?: BoardElementTransform[] | null;
  updatedAt: number;
}

export interface ThoughtBubbleEntity {
  id: string;
  thoughtsBoardId: string;
  label: string | null;
  color: string | null;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  thoughtBubbleId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface FokeraEntity {
  id: string;
  thoughtsBoardId: string;
  elementId: string | null;
  name: string | null;
  content?: unknown;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  color: string | null;
  thoughtBubbleId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export const TicketPriority = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  URGENT: 'URGENT',
} as const;
export type TicketPriority =
  (typeof TicketPriority)[keyof typeof TicketPriority];

export interface KanbanColumnEntity {
  id: string;
  name: string;
  projectId: string;
  position: number;
  color: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface KanbanTicketEntity {
  id: string;
  title: string;
  description: unknown | null;
  priority: TicketPriority;
  position: number;
  projectId: string;
  authorId: string;
  status: string;
  dueDate: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TicketAssigneeEntity {
  id: string;
  ticketId: string;
  userId: string;
}

export interface TicketAssigneeWithUser extends TicketAssigneeEntity {
  user: UserEntity;
}

export interface TicketAttachmentEntity {
  id: string;
  ticketId: string;
  uploadId: string;
}

export interface TicketAttachmentWithUpload extends TicketAttachmentEntity {
  upload: UploadEntity;
}

export interface TicketCommentEntity {
  id: string;
  content: string;
  ticketId: string;
  authorId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface TicketCommentWithAuthor extends TicketCommentEntity {
  author: UserEntity;
}

export interface TicketDocumentLinkEntity {
  id: string;
  ticketId: string;
  documentId: string;
}

export interface TicketDocumentLinkWithDocument
  extends TicketDocumentLinkEntity {
  document: DocumentEntity;
}

export interface TicketFokeraLinkEntity {
  id: string;
  ticketId: string;
  fokeraId: string;
}

export interface TicketFokeraLinkWithFokera extends TicketFokeraLinkEntity {
  fokera: FokeraEntity;
}

export interface TicketWatcherEntity {
  id: string;
  ticketId: string;
  userId: string;
}

export interface TicketWatcherWithUser extends TicketWatcherEntity {
  user: UserEntity;
}

export interface KanbanTicketCounts {
  comments: number;
  attachments: number;
}

export interface KanbanTicketListItem extends KanbanTicketEntity {
  author?: UserEntity;
  assignees?: TicketAssigneeWithUser[];
  _count?: KanbanTicketCounts;
}

export interface KanbanTicketDetails extends KanbanTicketEntity {
  author?: UserEntity;
  assignees: TicketAssigneeWithUser[];
  comments: TicketCommentWithAuthor[];
  attachments: TicketAttachmentWithUpload[];
  documentLinks: TicketDocumentLinkWithDocument[];
  fokeraLinks: TicketFokeraLinkWithFokera[];
  watchers: TicketWatcherWithUser[];
}

export interface TicketUpdatedEventPayload {
  ticketId: string;
  updatedBy: string;
  updatedByName: string;
  ticketTitle: string;
  changeType: string;
}

export interface KanbanCleanupResult {
  backfilledCount: number;
  deletedCount: number;
}

export interface NotificationEntity {
  id: string;
  userId: string;
  actorId: string;
  type: string;
  message: string;
  action: string;
  priority: string | null;
  projectId: string | null;
  ticketId: string | null;
  ticketTitle: string | null;
  docId: string | null;
  docName: string | null;
  boardId: string | null;
  metadata: Record<string, unknown>;
  read: boolean;
  createdAt: Date;
}

export type NotificationWithActor = NotificationEntity & { actorName: string };

export type WorkspaceSearchEntityType =
  | 'project'
  | 'folder'
  | 'document'
  | 'ticket'
  | 'fokera';

export interface WorkspaceSearchResult {
  id: string;
  type: WorkspaceSearchEntityType;
  title: string;
  excerpt: string;
  projectId?: string;
  status?: string;
  priority?: string;
  updatedAt: string;
}

export type WorkspaceResolveType =
  | 'workspace'
  | 'project'
  | 'document'
  | 'ticket'
  | 'folder';

export interface ResolvedWorkspaceResource {
  id: string;
  name: string;
}

export interface ActiveWorkspaceInfo {
  id: string;
  name: string;
  slug: string;
}

export interface WorkspaceRecentItem {
  id: string;
  type: 'document' | 'ticket';
  title: string;
  updatedAt: string;
}

export interface WorkspacePinnedItem {
  id: string;
  type: 'document';
  title: string;
}

export interface WorkspaceContextSnapshot {
  active_workspace: ActiveWorkspaceInfo | null;
  recent: WorkspaceRecentItem[];
  pinned: WorkspacePinnedItem[];
}

export type SyncMutationOperation = 'upsert' | 'delete';

export interface PluginRecordEntity {
  id: string;
  workspaceId: string;
  pluginId: string;
  namespace: string;
  key: string;
  value: unknown;
  version: number;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface SyncCursorEntity {
  id: string;
  workspaceId: string;
  deviceId: string;
  userId: string;
  lastSeq: number;
  lastPulledAt: Date;
  lastPushedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SyncChangeEntity {
  id: string;
  workspaceId: string;
  seq: number;
  entityType: string;
  entityId: string;
  operation: SyncMutationOperation;
  payload: Record<string, unknown>;
  mutationId: string;
  deviceId: string | null;
  actorId: string;
  baseVersion: number | null;
  serverVersion: number;
  createdAt: Date;
}

export interface SyncPushMutationInput {
  mutationId: string;
  entityType: string;
  entityId: string;
  operation: SyncMutationOperation;
  payload: Record<string, unknown>;
  baseVersion?: number | null;
  clientUpdatedAt?: string | null;
}

export type SyncConflictResolution =
  | 'applied'
  | 'deduplicated'
  | 'merged_blocks'
  | 'merged_board_element'
  | 'client_wins_lww'
  | 'server_wins_lww';

export interface SyncPushItemResult {
  mutationId: string;
  entityType: string;
  entityId: string;
  status: 'applied' | 'deduplicated' | 'conflict_resolved';
  resolution: SyncConflictResolution;
  seq: number;
  serverVersion: number;
  resolvedPayload?: Record<string, unknown>;
}

export interface SyncPushResult {
  workspaceId: string;
  deviceId: string;
  cursorSeq: number;
  results: SyncPushItemResult[];
}

export interface SyncPullResult {
  workspaceId: string;
  deviceId: string;
  changes: SyncChangeEntity[];
  nextSeq: number;
  hasMore: boolean;
}

export interface SyncStatusResult {
  workspaceId: string;
  deviceId: string;
  latestServerSeq: number;
  deviceLastSeq: number;
  pendingOutboxCount: number;
  lastPulledAt: Date | null;
  lastPushedAt: Date | null;
}

export interface WorkspaceClaimSnapshot {
  projects?: Array<Record<string, unknown>>;
  folders?: Array<Record<string, unknown>>;
  documents?: Array<Record<string, unknown>>;
  uploads?: Array<Record<string, unknown>>;
  bookmarks?: Array<Record<string, unknown>>;
  thoughtsBoards?: Array<Record<string, unknown>>;
  thoughtBubbles?: Array<Record<string, unknown>>;
  fokeras?: Array<Record<string, unknown>>;
  boardElements?: Array<Record<string, unknown>>;
  kanbanColumns?: Array<Record<string, unknown>>;
  kanbanTickets?: Array<Record<string, unknown>>;
  ticketAttachments?: Array<Record<string, unknown>>;
  pluginRecords?: Array<Record<string, unknown>>;
}

export interface WorkspaceClaimResult {
  localWorkspaceId: string;
  cloudWorkspaceId: string;
  localUserId: string;
  cloudUserId: string;
  deviceId: string;
  cursorSeq: number;
  remappedCounts: Record<string, number>;
}
