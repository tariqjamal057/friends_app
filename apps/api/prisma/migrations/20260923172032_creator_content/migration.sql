-- DropForeignKey
ALTER TABLE "gifts" DROP CONSTRAINT "gifts_giftId_fkey";

-- CreateTable
CREATE TABLE "creator_albums" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'public',
    "photoCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_albums_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_photos" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "albumId" TEXT,
    "url" TEXT NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'public',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_videos" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "thumbnailUrl" TEXT,
    "durationSec" INTEGER,
    "views" INTEGER NOT NULL DEFAULT 0,
    "visibility" TEXT NOT NULL DEFAULT 'public',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_videos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "creator_albums_creatorId_idx" ON "creator_albums"("creatorId");

-- CreateIndex
CREATE INDEX "creator_photos_creatorId_idx" ON "creator_photos"("creatorId");

-- CreateIndex
CREATE INDEX "creator_videos_creatorId_idx" ON "creator_videos"("creatorId");

-- AddForeignKey
ALTER TABLE "creator_albums" ADD CONSTRAINT "creator_albums_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_photos" ADD CONSTRAINT "creator_photos_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_photos" ADD CONSTRAINT "creator_photos_albumId_fkey" FOREIGN KEY ("albumId") REFERENCES "creator_albums"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_videos" ADD CONSTRAINT "creator_videos_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gifts" ADD CONSTRAINT "gifts_giftId_fkey" FOREIGN KEY ("giftId") REFERENCES "gift_catalog"("id") ON DELETE SET NULL ON UPDATE CASCADE;
