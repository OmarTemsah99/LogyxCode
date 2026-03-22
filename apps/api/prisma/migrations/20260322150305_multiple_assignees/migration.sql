/*
  Warnings:

  - You are about to drop the column `assigneeId` on the `KanbanTicket` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "KanbanTicket" DROP CONSTRAINT "KanbanTicket_assigneeId_fkey";

-- DropIndex
DROP INDEX "KanbanTicket_assigneeId_idx";

-- DropIndex
DROP INDEX "TicketWatcher_ticketId_userId_key";

-- AlterTable
ALTER TABLE "KanbanTicket" DROP COLUMN "assigneeId";

-- CreateTable
CREATE TABLE "TicketAssignee" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "TicketAssignee_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TicketAssignee_ticketId_idx" ON "TicketAssignee"("ticketId");

-- CreateIndex
CREATE INDEX "TicketAssignee_userId_idx" ON "TicketAssignee"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TicketAssignee_ticketId_userId_key" ON "TicketAssignee"("ticketId", "userId");

-- AddForeignKey
ALTER TABLE "TicketAssignee" ADD CONSTRAINT "TicketAssignee_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "KanbanTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketAssignee" ADD CONSTRAINT "TicketAssignee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
