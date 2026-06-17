-- CreateTable
CREATE TABLE "KanbanColumn" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KanbanColumn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KanbanColumn_projectId_idx" ON "KanbanColumn"("projectId");

-- AddForeignKey
ALTER TABLE "KanbanColumn" ADD CONSTRAINT "KanbanColumn_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Insert default columns for all existing projects
INSERT INTO "KanbanColumn" ("id", "name", "projectId", "position", "createdAt", "updatedAt")
SELECT 'col_todo_' || "id", 'Todo', "id", 0, NOW(), NOW() FROM "Project"
UNION ALL
SELECT 'col_inp_' || "id", 'In Progress', "id", 1, NOW(), NOW() FROM "Project"
UNION ALL
SELECT 'col_rev_' || "id", 'In Review', "id", 2, NOW(), NOW() FROM "Project"
UNION ALL
SELECT 'col_cmp_' || "id", 'Completed', "id", 3, NOW(), NOW() FROM "Project";

-- AlterTable to migrate status field
ALTER TABLE "KanbanTicket" RENAME COLUMN "status" TO "status_old";
ALTER TABLE "KanbanTicket" ADD COLUMN "status" TEXT;

-- Update existing ticket status values to map to new KanbanColumns
UPDATE "KanbanTicket" t
SET "status" = CASE
  WHEN CAST(t."status_old" AS TEXT) = 'TODO' THEN 'col_todo_' || t."projectId"
  WHEN CAST(t."status_old" AS TEXT) = 'IN_PROGRESS' THEN 'col_inp_' || t."projectId"
  WHEN CAST(t."status_old" AS TEXT) = 'IN_REVIEW' THEN 'col_rev_' || t."projectId"
  WHEN CAST(t."status_old" AS TEXT) = 'COMPLETED' THEN 'col_cmp_' || t."projectId"
  ELSE 'col_todo_' || t."projectId"
END;

-- Any remaining nulls or edge cases default to TODO column
UPDATE "KanbanTicket" SET "status" = 'col_todo_' || "projectId" WHERE "status" IS NULL;

-- Make status field NOT NULL
ALTER TABLE "KanbanTicket" ALTER COLUMN "status" SET NOT NULL;

-- Drop old enum column and DropEnum
ALTER TABLE "KanbanTicket" DROP COLUMN "status_old";
DROP TYPE "TicketStatus";

-- CreateIndex
CREATE INDEX "KanbanTicket_status_idx" ON "KanbanTicket"("status");

-- AddForeignKey
ALTER TABLE "KanbanTicket" ADD CONSTRAINT "KanbanTicket_status_fkey" FOREIGN KEY ("status") REFERENCES "KanbanColumn"("id") ON DELETE CASCADE ON UPDATE CASCADE;
