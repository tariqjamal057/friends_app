-- AlterEnum
ALTER TYPE "CreatorStatus" ADD VALUE 'online';

-- AlterTable
ALTER TABLE "creator_profiles" ADD COLUMN     "isAvailable" BOOLEAN NOT NULL DEFAULT false;
