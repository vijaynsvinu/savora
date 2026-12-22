-- Wrong PINs in a row on a device, and when its PIN pad is locked until.
-- Added with ALTER TABLE instead of the table rebuild Prisma suggests, so the CHECKs on Device
-- (status, kind) written by hand in the earlier migrations stay in place.
ALTER TABLE "Device" ADD COLUMN "failedPinCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Device" ADD COLUMN "pinLockedUntil" DATETIME;
