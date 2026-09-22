-- Custom tip presets on creator rates + custom (catalog-less) gift amounts.
ALTER TABLE "creator_rates" ADD COLUMN "customTipAmounts" TEXT;
ALTER TABLE "gifts" ALTER COLUMN "giftId" DROP NOT NULL;
