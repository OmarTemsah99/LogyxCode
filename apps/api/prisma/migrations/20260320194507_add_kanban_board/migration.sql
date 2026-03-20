-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'IN_REVIEW', 'COMPLETED');

-- CreateEnum
CREATE TYPE "TicketPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateTable
CREATE TABLE "KanbanTicket" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" JSONB,
    "status" "TicketStatus" NOT NULL DEFAULT 'TODO',
    "priority" "TicketPriority" NOT NULL DEFAULT 'MEDIUM',
    "position" INTEGER NOT NULL DEFAULT 0,
    "projectId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "assigneeId" TEXT,
    "dueDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KanbanTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketComment" (
    "id" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TicketComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketAttachment" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "uploadId" TEXT NOT NULL,

    CONSTRAINT "TicketAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketDocumentLink" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,

    CONSTRAINT "TicketDocumentLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketFokeraLink" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "fokeraId" TEXT NOT NULL,

    CONSTRAINT "TicketFokeraLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketWatcher" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "TicketWatcher_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KanbanTicket_projectId_idx" ON "KanbanTicket"("projectId");

-- CreateIndex
CREATE INDEX "KanbanTicket_authorId_idx" ON "KanbanTicket"("authorId");

-- CreateIndex
CREATE INDEX "KanbanTicket_assigneeId_idx" ON "KanbanTicket"("assigneeId");

-- CreateIndex
CREATE INDEX "KanbanTicket_status_idx" ON "KanbanTicket"("status");

-- CreateIndex
CREATE INDEX "TicketComment_ticketId_idx" ON "TicketComment"("ticketId");

-- CreateIndex
CREATE INDEX "TicketComment_authorId_idx" ON "TicketComment"("authorId");

-- CreateIndex
CREATE INDEX "TicketAttachment_ticketId_idx" ON "TicketAttachment"("ticketId");

-- CreateIndex
CREATE INDEX "TicketAttachment_uploadId_idx" ON "TicketAttachment"("uploadId");

-- CreateIndex
CREATE UNIQUE INDEX "TicketAttachment_ticketId_uploadId_key" ON "TicketAttachment"("ticketId", "uploadId");

-- CreateIndex
CREATE INDEX "TicketDocumentLink_ticketId_idx" ON "TicketDocumentLink"("ticketId");

-- CreateIndex
CREATE INDEX "TicketDocumentLink_documentId_idx" ON "TicketDocumentLink"("documentId");

-- CreateIndex
CREATE UNIQUE INDEX "TicketDocumentLink_ticketId_documentId_key" ON "TicketDocumentLink"("ticketId", "documentId");

-- CreateIndex
CREATE INDEX "TicketFokeraLink_ticketId_idx" ON "TicketFokeraLink"("ticketId");

-- CreateIndex
CREATE INDEX "TicketFokeraLink_fokeraId_idx" ON "TicketFokeraLink"("fokeraId");

-- CreateIndex
CREATE UNIQUE INDEX "TicketFokeraLink_ticketId_fokeraId_key" ON "TicketFokeraLink"("ticketId", "fokeraId");

-- CreateIndex
CREATE INDEX "TicketWatcher_ticketId_idx" ON "TicketWatcher"("ticketId");

-- CreateIndex
CREATE INDEX "TicketWatcher_userId_idx" ON "TicketWatcher"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TicketWatcher_ticketId_userId_key" ON "TicketWatcher"("ticketId", "userId");

-- AddForeignKey
ALTER TABLE "KanbanTicket" ADD CONSTRAINT "KanbanTicket_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KanbanTicket" ADD CONSTRAINT "KanbanTicket_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KanbanTicket" ADD CONSTRAINT "KanbanTicket_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketComment" ADD CONSTRAINT "TicketComment_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketComment" ADD CONSTRAINT "TicketComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketAttachment" ADD CONSTRAINT "TicketAttachment_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketAttachment" ADD CONSTRAINT "TicketAttachment_uploadId_fkey" FOREIGN KEY ("uploadId") REFERENCES "Upload"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketDocumentLink" ADD CONSTRAINT "TicketDocumentLink_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketDocumentLink" ADD CONSTRAINT "TicketDocumentLink_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketFokeraLink" ADD CONSTRAINT "TicketFokeraLink_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketFokeraLink" ADD CONSTRAINT "TicketFokeraLink_fokeraId_fkey" FOREIGN KEY ("fokeraId") REFERENCES "Fokera"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketWatcher" ADD CONSTRAINT "TicketWatcher_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketWatcher" ADD CONSTRAINT "TicketWatcher_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
