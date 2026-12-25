-- The CHECK lines are written by hand: Prisma does not see CHECK constraints, and tests/lib/menuServingSchema.test.ts checks them.
-- CreateTable
CREATE TABLE "ItemServingTime" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "itemId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startTime" TEXT NOT NULL CHECK ("startTime" GLOB '[0-2][0-9]:[0-5][0-9]' AND "startTime" < '24:00'),
    "endTime" TEXT NOT NULL CHECK ("endTime" GLOB '[0-2][0-9]:[0-5][0-9]' AND "endTime" < '24:00'),
    "sortOrder" INTEGER NOT NULL DEFAULT 0 CHECK ("sortOrder" >= 0),
    CHECK ("startTime" <> "endTime"),
    CONSTRAINT "ItemServingTime_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "MenuItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- AlterTable
-- Written by hand instead of the table rebuild Prisma suggests, so the CHECK on MenuItem.foodType stays
ALTER TABLE "MenuItem" ADD COLUMN "servingDays" INTEGER NOT NULL DEFAULT 127 CHECK ("servingDays" BETWEEN 1 AND 127);

-- CreateIndex
CREATE UNIQUE INDEX "ItemServingTime_itemId_sortOrder_key" ON "ItemServingTime"("itemId", "sortOrder");
