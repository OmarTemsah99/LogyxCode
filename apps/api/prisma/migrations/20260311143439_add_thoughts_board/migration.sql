-- CreateTable
CREATE TABLE "ThoughtsBoard" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "strings" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ThoughtsBoard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Fokera" (
    "id" TEXT NOT NULL,
    "thoughtsBoardId" TEXT NOT NULL,
    "content" JSONB,
    "positionX" DOUBLE PRECISION NOT NULL,
    "positionY" DOUBLE PRECISION NOT NULL,
    "width" DOUBLE PRECISION NOT NULL DEFAULT 320,
    "height" DOUBLE PRECISION NOT NULL DEFAULT 200,
    "color" TEXT,
    "thoughtBubbleId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Fokera_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ThoughtBubble" (
    "id" TEXT NOT NULL,
    "thoughtsBoardId" TEXT NOT NULL,
    "label" TEXT,
    "color" TEXT,
    "positionX" DOUBLE PRECISION NOT NULL,
    "positionY" DOUBLE PRECISION NOT NULL,
    "width" DOUBLE PRECISION NOT NULL DEFAULT 500,
    "height" DOUBLE PRECISION NOT NULL DEFAULT 400,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ThoughtBubble_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ThoughtsBoard_projectId_key" ON "ThoughtsBoard"("projectId");

-- CreateIndex
CREATE INDEX "Fokera_thoughtsBoardId_idx" ON "Fokera"("thoughtsBoardId");

-- CreateIndex
CREATE INDEX "ThoughtBubble_thoughtsBoardId_idx" ON "ThoughtBubble"("thoughtsBoardId");

-- AddForeignKey
ALTER TABLE "ThoughtsBoard" ADD CONSTRAINT "ThoughtsBoard_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fokera" ADD CONSTRAINT "Fokera_thoughtsBoardId_fkey" FOREIGN KEY ("thoughtsBoardId") REFERENCES "ThoughtsBoard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fokera" ADD CONSTRAINT "Fokera_thoughtBubbleId_fkey" FOREIGN KEY ("thoughtBubbleId") REFERENCES "ThoughtBubble"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ThoughtBubble" ADD CONSTRAINT "ThoughtBubble_thoughtsBoardId_fkey" FOREIGN KEY ("thoughtsBoardId") REFERENCES "ThoughtsBoard"("id") ON DELETE CASCADE ON UPDATE CASCADE;
