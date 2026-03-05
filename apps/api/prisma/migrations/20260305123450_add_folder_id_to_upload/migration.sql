-- AlterTable
ALTER TABLE "Upload" ADD COLUMN     "folderId" TEXT;

-- CreateIndex
CREATE INDEX "Upload_folderId_idx" ON "Upload"("folderId");

-- AddForeignKey
ALTER TABLE "Upload" ADD CONSTRAINT "Upload_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "Folder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
