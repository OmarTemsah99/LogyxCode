import type { ClockPort } from '@logyx/core/ports';
import type { SqliteExecutor } from '../executor/sqlite-executor.js';

export interface SqliteMigration {
  readonly id: string;
  readonly statements: readonly string[];
}

export const INIT_PILOT_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS "schema_migrations" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "appliedAt" TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "User" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "name" TEXT,
    "email" TEXT NOT NULL UNIQUE,
    "emailVerified" INTEGER NOT NULL DEFAULT 0,
    "image" TEXT,
    "settings" TEXT DEFAULT '{}',
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "Organization" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL UNIQUE,
    "logo" TEXT,
    "metadata" TEXT,
    "createdAt" TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "Member" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "email" TEXT,
    "role" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL,
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    UNIQUE ("organizationId", "userId")
  )`,
  `CREATE INDEX IF NOT EXISTS "Member_organizationId_idx" ON "Member"("organizationId")`,
  `CREATE INDEX IF NOT EXISTS "Member_userId_idx" ON "Member"("userId")`,
  `CREATE TABLE IF NOT EXISTS "Project" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "name" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    "deletedAt" TEXT,
    FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "Project_authorId_idx" ON "Project"("authorId")`,
  `CREATE INDEX IF NOT EXISTS "Project_organizationId_idx" ON "Project"("organizationId")`,
  `CREATE TABLE IF NOT EXISTS "Folder" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "name" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "parentId" TEXT,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    "deletedAt" TEXT,
    FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("parentId") REFERENCES "Folder"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "Folder_authorId_idx" ON "Folder"("authorId")`,
  `CREATE INDEX IF NOT EXISTS "Folder_parentId_idx" ON "Folder"("parentId")`,
  `CREATE INDEX IF NOT EXISTS "Folder_projectId_idx" ON "Folder"("projectId")`,
  `CREATE TABLE IF NOT EXISTS "Document" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "sid" INTEGER NOT NULL UNIQUE,
    "name" TEXT NOT NULL DEFAULT 'New Document',
    "content" TEXT,
    "rawContent" TEXT,
    "authorId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "folderId" TEXT,
    "isPublic" INTEGER NOT NULL DEFAULT 0,
    "shareToken" TEXT UNIQUE,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedBy" TEXT,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    "deletedAt" TEXT,
    FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("folderId") REFERENCES "Folder"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    FOREIGN KEY ("updatedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "Document_authorId_idx" ON "Document"("authorId")`,
  `CREATE INDEX IF NOT EXISTS "Document_createdAt_idx" ON "Document"("createdAt")`,
  `CREATE INDEX IF NOT EXISTS "Document_folderId_idx" ON "Document"("folderId")`,
  `CREATE INDEX IF NOT EXISTS "Document_projectId_idx" ON "Document"("projectId")`,
  `CREATE TABLE IF NOT EXISTS "DocumentOperation" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "docId" TEXT NOT NULL,
    "blockId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "opType" TEXT NOT NULL CHECK("opType" IN ('update', 'insert', 'delete')),
    "beforeData" TEXT,
    "afterData" TEXT,
    "createdAt" TEXT NOT NULL,
    FOREIGN KEY ("docId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "DocumentOperation_blockId_createdAt_idx" ON "DocumentOperation"("blockId", "createdAt")`,
  `CREATE INDEX IF NOT EXISTS "DocumentOperation_docId_createdAt_idx" ON "DocumentOperation"("docId", "createdAt")`,
  `CREATE TABLE IF NOT EXISTS "DocumentLink" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "sourceId" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL,
    FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("sourceId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("targetId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    UNIQUE ("sourceId", "targetId")
  )`,
  `CREATE INDEX IF NOT EXISTS "DocumentLink_projectId_idx" ON "DocumentLink"("projectId")`,
  `CREATE INDEX IF NOT EXISTS "DocumentLink_sourceId_idx" ON "DocumentLink"("sourceId")`,
  `CREATE INDEX IF NOT EXISTS "DocumentLink_targetId_idx" ON "DocumentLink"("targetId")`,
  `CREATE TABLE IF NOT EXISTS "Bookmark" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "userId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL,
    FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    UNIQUE ("userId", "documentId")
  )`,
  `CREATE INDEX IF NOT EXISTS "Bookmark_documentId_idx" ON "Bookmark"("documentId")`,
  `CREATE INDEX IF NOT EXISTS "Bookmark_userId_projectId_idx" ON "Bookmark"("userId", "projectId")`,
  `CREATE TABLE IF NOT EXISTS "Upload" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "key" TEXT NOT NULL UNIQUE,
    "url" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "type" TEXT NOT NULL CHECK("type" IN ('IMAGE', 'VIDEO', 'FILE')),
    "context" TEXT NOT NULL CHECK("context" IN ('EDITOR_INLINE', 'DOCUMENT_ATTACHMENT', 'USER_AVATAR', 'TICKET_ATTACHMENT', 'BOARD_IMAGE')),
    "uploadedBy" TEXT NOT NULL,
    "documentId" TEXT,
    "projectId" TEXT,
    "folderId" TEXT,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    "deletedAt" TEXT,
    FOREIGN KEY ("uploadedBy") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    FOREIGN KEY ("folderId") REFERENCES "Folder"("id") ON DELETE SET NULL ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "Upload_documentId_idx" ON "Upload"("documentId")`,
  `CREATE INDEX IF NOT EXISTS "Upload_folderId_idx" ON "Upload"("folderId")`,
  `CREATE INDEX IF NOT EXISTS "Upload_projectId_idx" ON "Upload"("projectId")`,
  `CREATE INDEX IF NOT EXISTS "Upload_uploadedBy_idx" ON "Upload"("uploadedBy")`,
  `CREATE TABLE IF NOT EXISTS "sync_outbox" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "operation" TEXT NOT NULL CHECK("operation" IN ('upsert', 'delete')),
    "payload" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending' CHECK("status" IN ('pending', 'synced', 'failed')),
    "createdAt" TEXT NOT NULL,
    "syncedAt" TEXT,
    "error" TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS "sync_outbox_workspace_status_idx" ON "sync_outbox"("workspaceId", "status", "createdAt")`,
  `CREATE TABLE IF NOT EXISTS "plugin_records" (
    "workspaceId" TEXT NOT NULL,
    "pluginId" TEXT NOT NULL,
    "namespace" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    PRIMARY KEY ("workspaceId", "pluginId", "namespace", "key")
  )`,
  `CREATE INDEX IF NOT EXISTS "plugin_records_scope_idx" ON "plugin_records"("workspaceId", "pluginId", "namespace")`,
  `CREATE VIRTUAL TABLE IF NOT EXISTS "documents_fts" USING fts5(
    "name",
    "rawContent",
    content='Document',
    content_rowid='rowid'
  )`,
  `CREATE TRIGGER IF NOT EXISTS "documents_ai" AFTER INSERT ON "Document" BEGIN
    INSERT INTO "documents_fts"("rowid", "name", "rawContent")
    VALUES (new."rowid", new."name", COALESCE(new."rawContent", ''));
  END`,
  `CREATE TRIGGER IF NOT EXISTS "documents_ad" AFTER DELETE ON "Document" BEGIN
    INSERT INTO "documents_fts"("documents_fts", "rowid", "name", "rawContent")
    VALUES ('delete', old."rowid", old."name", COALESCE(old."rawContent", ''));
  END`,
  `CREATE TRIGGER IF NOT EXISTS "documents_au" AFTER UPDATE OF "name", "rawContent" ON "Document" BEGIN
    INSERT INTO "documents_fts"("documents_fts", "rowid", "name", "rawContent")
    VALUES ('delete', old."rowid", old."name", COALESCE(old."rawContent", ''));
    INSERT INTO "documents_fts"("rowid", "name", "rawContent")
    VALUES (new."rowid", new."name", COALESCE(new."rawContent", ''));
  END`,
];

export const WAVE2A_WORKSPACE_IDENTITY_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS "ApiKey" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "name" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL UNIQUE,
    "prefix" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lastUsedAt" TEXT,
    "createdAt" TEXT NOT NULL,
    "expiresAt" TEXT,
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "ApiKey_userId_idx" ON "ApiKey"("userId")`,
];

export const WAVE2B_IDEATION_CANVAS_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS "ThoughtsBoard" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "projectId" TEXT UNIQUE,
    "userId" TEXT,
    "type" TEXT NOT NULL DEFAULT 'TEAM' CHECK("type" IN ('PERSONAL', 'TEAM')),
    "isPublic" INTEGER NOT NULL DEFAULT 0,
    "shareToken" TEXT UNIQUE,
    "strings" TEXT NOT NULL DEFAULT '[]',
    "seq" INTEGER NOT NULL DEFAULT 0,
    "engineVersion" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TEXT NOT NULL,
    FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "ThoughtsBoard_userId_idx" ON "ThoughtsBoard"("userId")`,
  `CREATE TABLE IF NOT EXISTS "BoardElement" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "thoughtsBoardId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "parentId" TEXT,
    "index" TEXT NOT NULL,
    "data" TEXT NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "versionNonce" INTEGER NOT NULL DEFAULT 0,
    "seq" INTEGER NOT NULL DEFAULT 0,
    "isDeleted" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    FOREIGN KEY ("thoughtsBoardId") REFERENCES "ThoughtsBoard"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("parentId") REFERENCES "BoardElement"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "BoardElement_thoughtsBoardId_idx" ON "BoardElement"("thoughtsBoardId")`,
  `CREATE INDEX IF NOT EXISTS "BoardElement_thoughtsBoardId_seq_idx" ON "BoardElement"("thoughtsBoardId", "seq")`,
  `CREATE INDEX IF NOT EXISTS "BoardElement_parentId_idx" ON "BoardElement"("parentId")`,
  `CREATE INDEX IF NOT EXISTS "BoardElement_createdById_idx" ON "BoardElement"("createdById")`,
  `CREATE TABLE IF NOT EXISTS "ThoughtBubble" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "thoughtsBoardId" TEXT NOT NULL,
    "label" TEXT,
    "color" TEXT,
    "positionX" REAL NOT NULL,
    "positionY" REAL NOT NULL,
    "width" REAL NOT NULL DEFAULT 600,
    "height" REAL NOT NULL DEFAULT 500,
    "thoughtBubbleId" TEXT,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    FOREIGN KEY ("thoughtsBoardId") REFERENCES "ThoughtsBoard"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("thoughtBubbleId") REFERENCES "ThoughtBubble"("id") ON DELETE SET NULL ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "ThoughtBubble_thoughtsBoardId_idx" ON "ThoughtBubble"("thoughtsBoardId")`,
  `CREATE TABLE IF NOT EXISTS "Fokera" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "thoughtsBoardId" TEXT NOT NULL,
    "elementId" TEXT UNIQUE,
    "name" TEXT,
    "content" TEXT,
    "positionX" REAL NOT NULL,
    "positionY" REAL NOT NULL,
    "width" REAL NOT NULL DEFAULT 400,
    "height" REAL NOT NULL DEFAULT 300,
    "color" TEXT,
    "thoughtBubbleId" TEXT,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    FOREIGN KEY ("thoughtsBoardId") REFERENCES "ThoughtsBoard"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("thoughtBubbleId") REFERENCES "ThoughtBubble"("id") ON DELETE SET NULL ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "Fokera_thoughtsBoardId_idx" ON "Fokera"("thoughtsBoardId")`,
];

export const WAVE2C_KANBAN_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS "KanbanColumn" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "name" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "color" TEXT,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "KanbanColumn_projectId_idx" ON "KanbanColumn"("projectId")`,
  `CREATE TABLE IF NOT EXISTS "KanbanTicket" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM' CHECK("priority" IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
    "position" INTEGER NOT NULL DEFAULT 0,
    "projectId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "dueDate" TEXT,
    "completedAt" TEXT,
    "status" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("status") REFERENCES "KanbanColumn"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "KanbanTicket_authorId_idx" ON "KanbanTicket"("authorId")`,
  `CREATE INDEX IF NOT EXISTS "KanbanTicket_projectId_idx" ON "KanbanTicket"("projectId")`,
  `CREATE INDEX IF NOT EXISTS "KanbanTicket_status_idx" ON "KanbanTicket"("status")`,
  `CREATE TABLE IF NOT EXISTS "TicketAssignee" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "ticketId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    UNIQUE ("ticketId", "userId")
  )`,
  `CREATE INDEX IF NOT EXISTS "TicketAssignee_ticketId_idx" ON "TicketAssignee"("ticketId")`,
  `CREATE INDEX IF NOT EXISTS "TicketAssignee_userId_idx" ON "TicketAssignee"("userId")`,
  `CREATE TABLE IF NOT EXISTS "TicketAttachment" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "ticketId" TEXT NOT NULL,
    "uploadId" TEXT NOT NULL,
    FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("uploadId") REFERENCES "Upload"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    UNIQUE ("ticketId", "uploadId")
  )`,
  `CREATE INDEX IF NOT EXISTS "TicketAttachment_ticketId_idx" ON "TicketAttachment"("ticketId")`,
  `CREATE INDEX IF NOT EXISTS "TicketAttachment_uploadId_idx" ON "TicketAttachment"("uploadId")`,
  `CREATE TABLE IF NOT EXISTS "TicketComment" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "content" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "TicketComment_authorId_idx" ON "TicketComment"("authorId")`,
  `CREATE INDEX IF NOT EXISTS "TicketComment_ticketId_idx" ON "TicketComment"("ticketId")`,
  `CREATE TABLE IF NOT EXISTS "TicketDocumentLink" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "ticketId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    UNIQUE ("ticketId", "documentId")
  )`,
  `CREATE INDEX IF NOT EXISTS "TicketDocumentLink_documentId_idx" ON "TicketDocumentLink"("documentId")`,
  `CREATE INDEX IF NOT EXISTS "TicketDocumentLink_ticketId_idx" ON "TicketDocumentLink"("ticketId")`,
  `CREATE TABLE IF NOT EXISTS "TicketFokeraLink" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "ticketId" TEXT NOT NULL,
    "fokeraId" TEXT NOT NULL,
    FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("fokeraId") REFERENCES "Fokera"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    UNIQUE ("ticketId", "fokeraId")
  )`,
  `CREATE INDEX IF NOT EXISTS "TicketFokeraLink_fokeraId_idx" ON "TicketFokeraLink"("fokeraId")`,
  `CREATE INDEX IF NOT EXISTS "TicketFokeraLink_ticketId_idx" ON "TicketFokeraLink"("ticketId")`,
  `CREATE TABLE IF NOT EXISTS "TicketWatcher" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "ticketId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "TicketWatcher_ticketId_idx" ON "TicketWatcher"("ticketId")`,
  `CREATE INDEX IF NOT EXISTS "TicketWatcher_userId_idx" ON "TicketWatcher"("userId")`,
];

export const WAVE2D_NOTIFICATIONS_SEARCH_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS "Notification" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "userId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "projectId" TEXT,
    "ticketId" TEXT,
    "docId" TEXT,
    "boardId" TEXT,
    "message" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "priority" TEXT,
    "metadata" TEXT,
    "read" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TEXT NOT NULL,
    "docName" TEXT,
    "ticketTitle" TEXT,
    FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "Notification_createdAt_idx" ON "Notification"("createdAt")`,
  `CREATE INDEX IF NOT EXISTS "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt" DESC)`,
  `CREATE INDEX IF NOT EXISTS "Notification_userId_idx" ON "Notification"("userId")`,
  `CREATE TABLE IF NOT EXISTS "Session" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "expiresAt" TEXT NOT NULL,
    "token" TEXT NOT NULL UNIQUE,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,
    "activeOrganizationId" TEXT,
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "Session_userId_idx" ON "Session"("userId")`,
  `CREATE TABLE IF NOT EXISTS "Account" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TEXT,
    "refreshTokenExpiresAt" TEXT,
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "Account_userId_idx" ON "Account"("userId")`,
  `CREATE TABLE IF NOT EXISTS "Verification" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS "Verification_identifier_idx" ON "Verification"("identifier")`,
  `CREATE TABLE IF NOT EXISTS "Invitation" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "organizationId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "expiresAt" TEXT NOT NULL,
    "inviterId" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL,
    FOREIGN KEY ("inviterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "Invitation_email_idx" ON "Invitation"("email")`,
  `CREATE INDEX IF NOT EXISTS "Invitation_organizationId_idx" ON "Invitation"("organizationId")`,
];

export const PHASE3_SYNC_ENGINE_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS "PluginRecord" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "pluginId" TEXT NOT NULL,
    "namespace" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TEXT NOT NULL,
    "deletedAt" TEXT,
    FOREIGN KEY ("workspaceId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    UNIQUE ("workspaceId", "pluginId", "namespace", "key")
  )`,
  `CREATE INDEX IF NOT EXISTS "PluginRecord_scope_idx" ON "PluginRecord"("workspaceId", "pluginId", "namespace")`,
  `CREATE TABLE IF NOT EXISTS "SyncCursor" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lastSeq" INTEGER NOT NULL DEFAULT 0,
    "lastPulledAt" TEXT NOT NULL,
    "lastPushedAt" TEXT,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    FOREIGN KEY ("workspaceId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    UNIQUE ("workspaceId", "deviceId")
  )`,
  `CREATE INDEX IF NOT EXISTS "SyncCursor_userId_workspaceId_idx" ON "SyncCursor"("userId", "workspaceId")`,
  `CREATE TABLE IF NOT EXISTS "SyncChange" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "operation" TEXT NOT NULL CHECK("operation" IN ('upsert', 'delete')),
    "payload" TEXT NOT NULL,
    "mutationId" TEXT NOT NULL,
    "deviceId" TEXT,
    "actorId" TEXT NOT NULL,
    "baseVersion" INTEGER,
    "serverVersion" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TEXT NOT NULL,
    FOREIGN KEY ("workspaceId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    UNIQUE ("workspaceId", "seq"),
    UNIQUE ("workspaceId", "mutationId")
  )`,
  `CREATE INDEX IF NOT EXISTS "SyncChange_workspaceId_entity_idx" ON "SyncChange"("workspaceId", "entityType", "entityId", "seq" DESC)`,
  `CREATE INDEX IF NOT EXISTS "SyncChange_actorId_idx" ON "SyncChange"("actorId")`,
];

export const SQLITE_MIGRATIONS: readonly SqliteMigration[] = [
  {
    id: '0001_init_pilot',
    statements: INIT_PILOT_STATEMENTS,
  },
  {
    id: '0002_wave2a_workspace_identity',
    statements: WAVE2A_WORKSPACE_IDENTITY_STATEMENTS,
  },
  {
    id: '0003_wave2b_ideation_canvas',
    statements: WAVE2B_IDEATION_CANVAS_STATEMENTS,
  },
  {
    id: '0004_wave2c_kanban',
    statements: WAVE2C_KANBAN_STATEMENTS,
  },
  {
    id: '0005_wave2d_notifications_search',
    statements: WAVE2D_NOTIFICATIONS_SEARCH_STATEMENTS,
  },
  {
    id: '0006_phase3_sync_engine',
    statements: PHASE3_SYNC_ENGINE_STATEMENTS,
  },
];

export async function runSqliteMigrations(
  executor: SqliteExecutor,
  options: { migrations?: readonly SqliteMigration[]; clock?: ClockPort } = {},
): Promise<string[]> {
  const migrations = options.migrations ?? SQLITE_MIGRATIONS;
  const clock = options.clock ?? { now: () => new Date() };

  await executor.execute(
    `CREATE TABLE IF NOT EXISTS "schema_migrations" (
      "id" TEXT PRIMARY KEY NOT NULL,
      "appliedAt" TEXT NOT NULL
    )`,
  );

  const existingRows = await executor.query<{ id: string }>(
    'SELECT "id" FROM "schema_migrations"',
  );
  const appliedIds = new Set(existingRows.map((row) => row.id));
  const newlyApplied: string[] = [];

  for (const migration of migrations) {
    if (appliedIds.has(migration.id)) {
      continue;
    }
    await executor.transaction(async (tx) => {
      for (const statement of migration.statements) {
        await tx.execute(statement);
      }
      await tx.execute(
        'INSERT INTO "schema_migrations" ("id", "appliedAt") VALUES (?, ?)',
        [migration.id, clock.now().toISOString()],
      );
    });
    newlyApplied.push(migration.id);
  }

  return newlyApplied;
}
