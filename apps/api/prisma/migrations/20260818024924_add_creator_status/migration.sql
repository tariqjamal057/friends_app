-- CreateEnum
CREATE TYPE "CreatorStatus" AS ENUM ('offline', 'live', 'private_group', 'one_to_one');

-- AlterTable
ALTER TABLE "creator_profiles" ADD COLUMN     "presence" "CreatorStatus" NOT NULL DEFAULT 'offline';
