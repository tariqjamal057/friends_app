-- AlterEnum
ALTER TYPE "UserStatus" ADD VALUE 'pending_approval';

-- AlterTable
ALTER TABLE "creator_profiles" ADD COLUMN     "birthDate" TIMESTAMP(3),
ADD COLUMN     "eyeColor" TEXT,
ADD COLUMN     "interestedIn" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "selfieUrl" TEXT,
ADD COLUMN     "socialLinks" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "specifics" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "subculture" TEXT;

-- AlterTable
ALTER TABLE "creator_rates" ADD COLUMN     "exclusivePrivateRatePerMinTokens" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "groupShowRatePerMinTokens" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "privateRatePerMinTokens" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "spyingRatePerMinTokens" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "ticketShowPriceTokens" INTEGER NOT NULL DEFAULT 0;
