-- Wrong PINs on a device within a time window, and when its PIN pad is locked until.
-- Added with ALTER TABLE instead of the table rebuild Prisma suggests, so the CHECKs on Device
-- (status, kind) written by hand in the earlier migrations stay in place.
ALTER TABLE "Device" ADD COLUMN "failedPinCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Device" ADD COLUMN "pinTriesSince" DATETIME;
ALTER TABLE "Device" ADD COLUMN "pinLockedUntil" DATETIME;
