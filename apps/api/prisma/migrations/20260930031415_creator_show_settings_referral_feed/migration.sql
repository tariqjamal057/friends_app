-- CreateEnum
CREATE TYPE "FeedMediaType" AS ENUM ('photo', 'video');

-- CreateEnum
CREATE TYPE "FeedAudience" AS ENUM ('public', 'followers', 'fan_club', 'paid');

-- CreateEnum
CREATE TYPE "ReferralStatus" AS ENUM ('signed_up', 'verifying', 'live');

-- CreateEnum
CREATE TYPE "BotKey" AS ENUM ('welcome', 'wheel', 'reaction', 'tips', 'announcement', 'chat_guard');

-- CreateEnum
CREATE TYPE "BotAudience" AS ENUM ('ultimates', 'fan_club', 'knights', 'token_holders', 'guests', 'no_tokens', 'moderators', 'followers');

-- CreateEnum
CREATE TYPE "ChatAudienceMode" AS ENUM ('verified_users', 'everyone', 'followers', 'fan_club');

-- AlterTable
ALTER TABLE "creator_profiles" ADD COLUMN     "coverImageUrl" TEXT,
ADD COLUMN     "interactiveToyProvider" TEXT,
ADD COLUMN     "kingOfRoomTokens" INTEGER NOT NULL DEFAULT 500,
ADD COLUMN     "offlineStatus" TEXT,
ADD COLUMN     "personalOfferDiscount" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "personalOffersActive" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "personalOffersEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "personalOffersShown" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "recordPricePerMinToken" INTEGER NOT NULL DEFAULT 8,
ADD COLUMN     "recordPrivate" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "recordPublic" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "showGoalLabel" TEXT,
ADD COLUMN     "showGoalTokens" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "teaserVideoUrl" TEXT,
ADD COLUMN     "todayTopic" TEXT,
ADD COLUMN     "whoCanChat" "ChatAudienceMode" NOT NULL DEFAULT 'verified_users',
ADD COLUMN     "xAutopost" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "creator_feed_posts" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "mediaUrl" TEXT NOT NULL,
    "mediaType" "FeedMediaType" NOT NULL DEFAULT 'photo',
    "caption" TEXT,
    "audience" "FeedAudience" NOT NULL DEFAULT 'public',
    "priceTokens" INTEGER NOT NULL DEFAULT 0,
    "scheduledFor" TIMESTAMP(3),
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "likeCount" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_feed_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_bots" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "key" "BotKey" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "config" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_bots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bot_rules" (
    "id" TEXT NOT NULL,
    "botId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "audiences" "BotAudience"[],
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bot_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referrals" (
    "id" TEXT NOT NULL,
    "referrerId" TEXT NOT NULL,
    "refereeId" TEXT NOT NULL,
    "status" "ReferralStatus" NOT NULL DEFAULT 'signed_up',
    "tokensEarned" INTEGER NOT NULL DEFAULT 0,
    "wentLiveAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "referrals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "creator_feed_posts_creatorId_createdAt_idx" ON "creator_feed_posts"("creatorId", "createdAt");

-- CreateIndex
CREATE INDEX "creator_feed_posts_audience_idx" ON "creator_feed_posts"("audience");

-- CreateIndex
CREATE UNIQUE INDEX "creator_bots_creatorId_key_key" ON "creator_bots"("creatorId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "bot_rules_botId_position_key" ON "bot_rules"("botId", "position");

-- CreateIndex
CREATE INDEX "referrals_referrerId_status_idx" ON "referrals"("referrerId", "status");

-- CreateIndex
CREATE INDEX "referrals_refereeId_idx" ON "referrals"("refereeId");

-- CreateIndex
CREATE UNIQUE INDEX "referrals_referrerId_refereeId_key" ON "referrals"("referrerId", "refereeId");

-- AddForeignKey
ALTER TABLE "creator_feed_posts" ADD CONSTRAINT "creator_feed_posts_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "creator_profiles"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_bots" ADD CONSTRAINT "creator_bots_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "creator_profiles"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bot_rules" ADD CONSTRAINT "bot_rules_botId_fkey" FOREIGN KEY ("botId") REFERENCES "creator_bots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referrerId_fkey" FOREIGN KEY ("referrerId") REFERENCES "creator_profiles"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_refereeId_fkey" FOREIGN KEY ("refereeId") REFERENCES "creator_profiles"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
