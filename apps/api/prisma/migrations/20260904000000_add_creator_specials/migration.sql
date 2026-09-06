-- AlterTable
ALTER TABLE "creator_profiles" ADD COLUMN     "country" TEXT,
ADD COLUMN     "ageGroup" TEXT,
ADD COLUMN     "ethnicity" TEXT,
ADD COLUMN     "bodyType" TEXT,
ADD COLUMN     "hairColor" TEXT,
ADD COLUMN     "privateShows" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "popular" BOOLEAN NOT NULL DEFAULT false;
