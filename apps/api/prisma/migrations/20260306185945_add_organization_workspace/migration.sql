/*
  Safe data migration: Creates personal workspaces for existing users
  and assigns their projects before enforcing the NOT NULL constraint.
*/

-- 1. Create the Organization, Member, and Invitation tables first
-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "logo" TEXT,
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Member" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "inviterId" TEXT NOT NULL,
    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

-- CreateIndex
CREATE INDEX "Member_organizationId_idx" ON "Member"("organizationId");

-- CreateIndex
CREATE INDEX "Member_userId_idx" ON "Member"("userId");

-- CreateIndex
CREATE INDEX "Invitation_organizationId_idx" ON "Invitation"("organizationId");

-- CreateIndex
CREATE INDEX "Invitation_email_idx" ON "Invitation"("email");

-- AddForeignKey (Member -> Organization)
ALTER TABLE "Member" ADD CONSTRAINT "Member_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey (Member -> User)
ALTER TABLE "Member" ADD CONSTRAINT "Member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey (Invitation -> Organization)
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey (Invitation -> User)
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_inviterId_fkey" FOREIGN KEY ("inviterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 2. Add activeOrganizationId to Session (nullable, no backfill needed)
ALTER TABLE "Session" ADD COLUMN "activeOrganizationId" TEXT;

-- 3. Add organizationId to Project as NULLABLE first
ALTER TABLE "Project" ADD COLUMN "organizationId" TEXT;

-- 4. Backfill: Create a "Personal Workspace" for each user who has projects
--    and assign their projects to it. Also create owner membership records.
INSERT INTO "Organization" ("id", "name", "slug", "createdAt")
SELECT
    'personal-ws-' || u."id",
    COALESCE(u."name", 'Personal') || '''s Workspace',
    'personal-' || u."id",
    NOW()
FROM "User" u
WHERE EXISTS (SELECT 1 FROM "Project" p WHERE p."authorId" = u."id");

-- Create owner membership for each personal workspace
INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
SELECT
    'member-' || u."id",
    'personal-ws-' || u."id",
    u."id",
    u."email",
    'owner',
    NOW()
FROM "User" u
WHERE EXISTS (SELECT 1 FROM "Project" p WHERE p."authorId" = u."id");

-- Assign all existing projects to their author's personal workspace
UPDATE "Project"
SET "organizationId" = 'personal-ws-' || "authorId";

-- 5. Now that all rows are backfilled, make organizationId NOT NULL
ALTER TABLE "Project" ALTER COLUMN "organizationId" SET NOT NULL;

-- 6. Add the FK constraint and index
CREATE INDEX "Project_organizationId_idx" ON "Project"("organizationId");

ALTER TABLE "Project" ADD CONSTRAINT "Project_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
