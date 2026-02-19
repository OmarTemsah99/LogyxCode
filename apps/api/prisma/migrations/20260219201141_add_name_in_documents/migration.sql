/*
  Warnings:

  - Made the column `projectId` on table `Document` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "name" TEXT NOT NULL DEFAULT 'New Document',
ALTER COLUMN "projectId" SET NOT NULL;
