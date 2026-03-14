/*
  Warnings:

  - A unique constraint covering the columns `[shareToken]` on the table `ThoughtsBoard` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "BoardType" AS ENUM ('PERSONAL', 'TEAM');

-- AlterTable
ALTER TABLE "ThoughtsBoard" ADD COLUMN     "isPublic" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shareToken" TEXT,
ADD COLUMN     "type" "BoardType" NOT NULL DEFAULT 'TEAM',
ADD COLUMN     "userId" TEXT,
ALTER COLUMN "projectId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "ThoughtsBoard_shareToken_key" ON "ThoughtsBoard"("shareToken");

-- CreateIndex
CREATE INDEX "ThoughtsBoard_userId_idx" ON "ThoughtsBoard"("userId");

-- CreateIndex
CREATE INDEX "ThoughtsBoard_shareToken_idx" ON "ThoughtsBoard"("shareToken");

-- AddForeignKey
ALTER TABLE "ThoughtsBoard" ADD CONSTRAINT "ThoughtsBoard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
