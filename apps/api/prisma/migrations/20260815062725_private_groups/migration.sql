-- AlterEnum
ALTER TYPE "RoomType" ADD VALUE 'private_group';

-- AlterTable
ALTER TABLE "creator_rates" ADD COLUMN     "scheduleLeadMinutes" INTEGER NOT NULL DEFAULT 5;

-- AlterTable
ALTER TABLE "rooms" ADD COLUMN     "parentRoomId" TEXT,
ADD COLUMN     "scheduledForAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "rooms_parentRoomId_idx" ON "rooms"("parentRoomId");

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_parentRoomId_fkey" FOREIGN KEY ("parentRoomId") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
