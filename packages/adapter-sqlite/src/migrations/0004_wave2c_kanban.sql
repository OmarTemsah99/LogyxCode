-- LogyxCode Local-First SQLite Wave 2C Schema (0004_wave2c_kanban)

CREATE TABLE IF NOT EXISTS "KanbanColumn" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "position" INTEGER NOT NULL DEFAULT 0,
  "color" TEXT,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "KanbanColumn_projectId_idx" ON "KanbanColumn"("projectId");

CREATE TABLE IF NOT EXISTS "KanbanTicket" (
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
);

CREATE INDEX IF NOT EXISTS "KanbanTicket_authorId_idx" ON "KanbanTicket"("authorId");
CREATE INDEX IF NOT EXISTS "KanbanTicket_projectId_idx" ON "KanbanTicket"("projectId");
CREATE INDEX IF NOT EXISTS "KanbanTicket_status_idx" ON "KanbanTicket"("status");

CREATE TABLE IF NOT EXISTS "TicketAssignee" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "ticketId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE ("ticketId", "userId")
);

CREATE INDEX IF NOT EXISTS "TicketAssignee_ticketId_idx" ON "TicketAssignee"("ticketId");
CREATE INDEX IF NOT EXISTS "TicketAssignee_userId_idx" ON "TicketAssignee"("userId");

CREATE TABLE IF NOT EXISTS "TicketAttachment" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "ticketId" TEXT NOT NULL,
  "uploadId" TEXT NOT NULL,
  FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("uploadId") REFERENCES "Upload"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE ("ticketId", "uploadId")
);

CREATE INDEX IF NOT EXISTS "TicketAttachment_ticketId_idx" ON "TicketAttachment"("ticketId");
CREATE INDEX IF NOT EXISTS "TicketAttachment_uploadId_idx" ON "TicketAttachment"("uploadId");

CREATE TABLE IF NOT EXISTS "TicketComment" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "content" TEXT NOT NULL,
  "ticketId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "TicketComment_authorId_idx" ON "TicketComment"("authorId");
CREATE INDEX IF NOT EXISTS "TicketComment_ticketId_idx" ON "TicketComment"("ticketId");

CREATE TABLE IF NOT EXISTS "TicketDocumentLink" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "ticketId" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE ("ticketId", "documentId")
);

CREATE INDEX IF NOT EXISTS "TicketDocumentLink_documentId_idx" ON "TicketDocumentLink"("documentId");
CREATE INDEX IF NOT EXISTS "TicketDocumentLink_ticketId_idx" ON "TicketDocumentLink"("ticketId");

CREATE TABLE IF NOT EXISTS "TicketFokeraLink" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "ticketId" TEXT NOT NULL,
  "fokeraId" TEXT NOT NULL,
  FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("fokeraId") REFERENCES "Fokera"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE ("ticketId", "fokeraId")
);

CREATE INDEX IF NOT EXISTS "TicketFokeraLink_fokeraId_idx" ON "TicketFokeraLink"("fokeraId");
CREATE INDEX IF NOT EXISTS "TicketFokeraLink_ticketId_idx" ON "TicketFokeraLink"("ticketId");

CREATE TABLE IF NOT EXISTS "TicketWatcher" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "ticketId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "TicketWatcher_ticketId_idx" ON "TicketWatcher"("ticketId");
CREATE INDEX IF NOT EXISTS "TicketWatcher_userId_idx" ON "TicketWatcher"("userId");
