-- AlterEnum
ALTER TYPE "LedgerReason" ADD VALUE 'payout';

-- AlterTable
ALTER TABLE "payouts" ADD COLUMN     "tokens" INTEGER;

-- CreateTable
CREATE TABLE "earnings_daily" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "reason" "LedgerReason" NOT NULL,
    "tokens" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "earnings_daily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "spend_daily" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "reason" "LedgerReason" NOT NULL,
    "tokens" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "spend_daily_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "earnings_daily_creatorId_day_reason_key" ON "earnings_daily"("creatorId", "day", "reason");

-- CreateIndex
CREATE UNIQUE INDEX "spend_daily_userId_day_reason_key" ON "spend_daily"("userId", "day", "reason");
