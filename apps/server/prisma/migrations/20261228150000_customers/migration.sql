-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "phone" TEXT NOT NULL,
    "phoneLast4" TEXT NOT NULL,
    "name" TEXT,
    "visitCount" INTEGER NOT NULL DEFAULT 0 CHECK ("visitCount" >= 0),
    "pointsBalance" INTEGER NOT NULL DEFAULT 0,
    "lastVisitAt" DATETIME
);

-- CreateIndex
CREATE UNIQUE INDEX "Customer_phone_key" ON "Customer"("phone");

-- CreateIndex
CREATE INDEX "Customer_phoneLast4_idx" ON "Customer"("phoneLast4");

-- AlterTable: added in place, so "Order" is not rebuilt and keeps its CHECKs
ALTER TABLE "Order" ADD COLUMN "customerId" TEXT REFERENCES "Customer" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "Order_customerId_idx" ON "Order"("customerId");
