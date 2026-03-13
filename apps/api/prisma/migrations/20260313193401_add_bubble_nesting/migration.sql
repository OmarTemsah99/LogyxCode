-- AlterTable
ALTER TABLE "ThoughtBubble" ADD COLUMN     "thoughtBubbleId" TEXT;

-- AddForeignKey
ALTER TABLE "ThoughtBubble" ADD CONSTRAINT "ThoughtBubble_thoughtBubbleId_fkey" FOREIGN KEY ("thoughtBubbleId") REFERENCES "ThoughtBubble"("id") ON DELETE SET NULL ON UPDATE CASCADE;
