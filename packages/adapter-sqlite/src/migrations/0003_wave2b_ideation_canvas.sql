-- LogyxCode Local-First SQLite Wave 2B Schema (0003_wave2b_ideation_canvas)

CREATE TABLE IF NOT EXISTS "ThoughtsBoard" (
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
);

CREATE INDEX IF NOT EXISTS "ThoughtsBoard_userId_idx" ON "ThoughtsBoard"("userId");

CREATE TABLE IF NOT EXISTS "BoardElement" (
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
);

CREATE INDEX IF NOT EXISTS "BoardElement_thoughtsBoardId_idx" ON "BoardElement"("thoughtsBoardId");
CREATE INDEX IF NOT EXISTS "BoardElement_thoughtsBoardId_seq_idx" ON "BoardElement"("thoughtsBoardId", "seq");
CREATE INDEX IF NOT EXISTS "BoardElement_parentId_idx" ON "BoardElement"("parentId");
CREATE INDEX IF NOT EXISTS "BoardElement_createdById_idx" ON "BoardElement"("createdById");

CREATE TABLE IF NOT EXISTS "ThoughtBubble" (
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
);

CREATE INDEX IF NOT EXISTS "ThoughtBubble_thoughtsBoardId_idx" ON "ThoughtBubble"("thoughtsBoardId");

CREATE TABLE IF NOT EXISTS "Fokera" (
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
);

CREATE INDEX IF NOT EXISTS "Fokera_thoughtsBoardId_idx" ON "Fokera"("thoughtsBoardId");
