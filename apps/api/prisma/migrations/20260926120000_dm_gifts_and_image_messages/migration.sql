-- Direct messages: image attachments and conversation-scoped gifts.
-- A gift now belongs to either a live room or a private conversation, so both
-- scope columns are nullable and the two are kept mutually exclusive in code.

-- AlterEnum
ALTER TYPE "MessageKind" ADD VALUE 'image';

-- AlterTable
ALTER TABLE "gifts" ALTER COLUMN "roomId" DROP NOT NULL;
ALTER TABLE "gifts" ADD COLUMN "conversationId" TEXT;

-- CreateIndex
CREATE INDEX "gifts_conversationId_idx" ON "gifts"("conversationId");
