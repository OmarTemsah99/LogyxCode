-- LogyxCode Local-First SQLite Phase 3 Schema (0006_phase3_sync_engine)
-- Note: Legacy "plugin_records" table from 0001_init_pilot.sql is preserved untouched for backwards compatibility.

CREATE TABLE IF NOT EXISTS "PluginRecord" (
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
);

CREATE INDEX IF NOT EXISTS "PluginRecord_scope_idx"
  ON "PluginRecord"("workspaceId", "pluginId", "namespace");

CREATE TABLE IF NOT EXISTS "SyncCursor" (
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
);

CREATE INDEX IF NOT EXISTS "SyncCursor_userId_workspaceId_idx"
  ON "SyncCursor"("userId", "workspaceId");

CREATE TABLE IF NOT EXISTS "SyncChange" (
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
);

CREATE INDEX IF NOT EXISTS "SyncChange_workspaceId_entity_idx"
  ON "SyncChange"("workspaceId", "entityType", "entityId", "seq" DESC);
CREATE INDEX IF NOT EXISTS "SyncChange_actorId_idx"
  ON "SyncChange"("actorId");
