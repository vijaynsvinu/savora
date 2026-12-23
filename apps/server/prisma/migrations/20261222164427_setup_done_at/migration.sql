-- AlterTable
ALTER TABLE "Business" ADD COLUMN "setupDoneAt" DATETIME;

-- A restaurant that already exists was set up before this column did, so it must not ask for setup
-- again. Only a database with no business at all is a new restaurant.
UPDATE "Business" SET "setupDoneAt" = CURRENT_TIMESTAMP WHERE "setupDoneAt" IS NULL;
