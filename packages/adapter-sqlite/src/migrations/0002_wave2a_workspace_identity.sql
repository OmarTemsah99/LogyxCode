-- LogyxCode Local-First SQLite Wave 2A Schema (0002_wave2a_workspace_identity)

CREATE TABLE IF NOT EXISTS "ApiKey" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "keyHash" TEXT NOT NULL UNIQUE,
  "prefix" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "lastUsedAt" TEXT,
  "createdAt" TEXT NOT NULL,
  "expiresAt" TEXT,
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ApiKey_userId_idx" ON "ApiKey"("userId");
