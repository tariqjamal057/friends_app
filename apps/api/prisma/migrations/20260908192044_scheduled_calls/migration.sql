-- CreateEnum
CREATE TYPE "CallMode" AS ENUM ('one_to_one', 'group');

-- CreateEnum
CREATE TYPE "CallKind" AS ENUM ('voice', 'video');

-- CreateEnum
CREATE TYPE "CallStatus" AS ENUM ('scheduled', 'live', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "CallBookingStatus" AS ENUM ('booked', 'joined', 'cancelled', 'refunded');

-- CreateTable
CREATE TABLE "scheduled_calls" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "mode" "CallMode" NOT NULL DEFAULT 'one_to_one',
    "kind" "CallKind" NOT NULL DEFAULT 'video',
    "title" TEXT NOT NULL,
    "pricePerMinTokens" INTEGER NOT NULL DEFAULT 0,
    "entryTokens" INTEGER NOT NULL DEFAULT 0,
    "durationMin" INTEGER NOT NULL DEFAULT 15,
    "maxSeats" INTEGER NOT NULL DEFAULT 1,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "status" "CallStatus" NOT NULL DEFAULT 'scheduled',
    "sessionId" TEXT,
    "roomId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scheduled_calls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "call_bookings" (
    "id" TEXT NOT NULL,
    "callId" TEXT NOT NULL,
    "viewerId" TEXT NOT NULL,
    "status" "CallBookingStatus" NOT NULL DEFAULT 'booked',
    "tokensPaid" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "call_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "scheduled_calls_creatorId_status_idx" ON "scheduled_calls"("creatorId", "status");

-- CreateIndex
CREATE INDEX "scheduled_calls_status_scheduledAt_idx" ON "scheduled_calls"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "call_bookings_viewerId_idx" ON "call_bookings"("viewerId");

-- CreateIndex
CREATE UNIQUE INDEX "call_bookings_callId_viewerId_key" ON "call_bookings"("callId", "viewerId");

-- AddForeignKey
ALTER TABLE "scheduled_calls" ADD CONSTRAINT "scheduled_calls_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "call_bookings" ADD CONSTRAINT "call_bookings_callId_fkey" FOREIGN KEY ("callId") REFERENCES "scheduled_calls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "call_bookings" ADD CONSTRAINT "call_bookings_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
