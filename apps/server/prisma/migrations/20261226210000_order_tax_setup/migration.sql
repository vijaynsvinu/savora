-- AlterTable
ALTER TABLE "Order" ADD COLUMN "gstScheme" TEXT NOT NULL DEFAULT 'regular' CHECK ("gstScheme" IN ('regular','composition','none'));
ALTER TABLE "Order" ADD COLUMN "priceMode" TEXT NOT NULL DEFAULT 'exclusive' CHECK ("priceMode" IN ('inclusive','exclusive'));
ALTER TABLE "Order" ADD COLUMN "roundOff" TEXT NOT NULL DEFAULT 'nearest_rupee' CHECK ("roundOff" IN ('none','nearest_rupee'));
