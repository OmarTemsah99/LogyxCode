-- CreateTable
CREATE TABLE "UserProjectOrder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "organizationId" TEXT NOT NULL,

    CONSTRAINT "UserProjectOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserProjectOrder_userId_organizationId_idx" ON "UserProjectOrder"("userId", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "UserProjectOrder_userId_projectId_key" ON "UserProjectOrder"("userId", "projectId");

-- AddForeignKey
ALTER TABLE "UserProjectOrder" ADD CONSTRAINT "UserProjectOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserProjectOrder" ADD CONSTRAINT "UserProjectOrder_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserProjectOrder" ADD CONSTRAINT "UserProjectOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
