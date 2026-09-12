-- CreateEnum
CREATE TYPE "HomeSectionType" AS ENUM ('top_viewed', 'recently_opened', 'recommendations', 'category', 'subcategory', 'models');

-- AlterTable
ALTER TABLE "rooms" ADD COLUMN     "lastOpenedAt" TIMESTAMP(3),
ADD COLUMN     "viewCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "home_sections" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" "HomeSectionType" NOT NULL,
    "categoryId" TEXT,
    "subcategoryId" TEXT,
    "creatorIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "take" INTEGER NOT NULL DEFAULT 12,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "home_sections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "home_sections_slug_key" ON "home_sections"("slug");

-- CreateIndex
CREATE INDEX "home_sections_active_sortOrder_idx" ON "home_sections"("active", "sortOrder");

-- CreateIndex
CREATE INDEX "rooms_viewCount_idx" ON "rooms"("viewCount");

-- CreateIndex
CREATE INDEX "rooms_lastOpenedAt_idx" ON "rooms"("lastOpenedAt");

-- AddForeignKey
ALTER TABLE "home_sections" ADD CONSTRAINT "home_sections_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "home_sections" ADD CONSTRAINT "home_sections_subcategoryId_fkey" FOREIGN KEY ("subcategoryId") REFERENCES "subcategories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
