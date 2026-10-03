-- AlterTable
ALTER TABLE "creator_profiles" ADD COLUMN     "showGoalStartedAt" TIMESTAMP(3);

-- Backfill: goals that already exist would otherwise read 0% forever, since
-- progress is measured from this column forward. Anchoring them to now is the
-- honest reading — we have no record of when they were actually created.
UPDATE "creator_profiles" SET "showGoalStartedAt" = CURRENT_TIMESTAMP WHERE "showGoalTokens" > 0;