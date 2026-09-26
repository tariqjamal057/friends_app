-- Creator-raised payout requests.
--
-- `requested` is the new entry state: the creator asks to withdraw from the
-- wallet and the tokens leave their spendable balance immediately (escrow), so
-- they cannot also spend them while the payout is in flight. Admin moves the
-- row requested -> pending -> processing -> paid, or -> failed (which refunds
-- the escrowed tokens).

-- AlterEnum
ALTER TYPE "PayoutStatus" ADD VALUE 'requested';

-- AlterTable
ALTER TABLE "payouts" ADD COLUMN     "method" TEXT NOT NULL DEFAULT 'bank_transfer',
ADD COLUMN     "destination" TEXT,
ADD COLUMN     "requestedAt" TIMESTAMP(3);
