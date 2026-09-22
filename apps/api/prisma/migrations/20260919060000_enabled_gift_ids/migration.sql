-- Platform (admin-defined) tip sticker options: per-creator selection of
-- active catalog gifts, null => all enabled.
ALTER TABLE "creator_rates" ADD COLUMN "enabledGiftIds" TEXT;
