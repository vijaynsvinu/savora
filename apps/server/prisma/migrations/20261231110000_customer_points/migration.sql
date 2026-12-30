-- Customer points (docs/specs/billing-customers-and-points.md, decision 200).

-- What "Use points" saw when it was tapped, so a paid bill always works out the same.
ALTER TABLE "Order" ADD COLUMN "pointsAvailable" INTEGER CHECK ("pointsAvailable" > 0);
ALTER TABLE "Order" ADD COLUMN "pointValuePaise" INTEGER CHECK ("pointValuePaise" > 0);

ALTER TABLE "Bill" ADD COLUMN "pointsPaise" INTEGER NOT NULL DEFAULT 0 CHECK ("pointsPaise" >= 0);

-- One row for each earning (plus) or use (minus). The customer's balance is their sum. billId is
-- a plain id, so an old bill can be archived later.
CREATE TABLE "CustomerPoints" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "customerId" TEXT NOT NULL,
    "billId" TEXT,
    "points" INTEGER NOT NULL CHECK ("points" <> 0),
    "reason" TEXT NOT NULL CHECK ("reason" IN ('earned', 'used', 'bill_cancelled', 'adjusted')),
    CONSTRAINT "CustomerPoints_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "CustomerPoints_customerId_idx" ON "CustomerPoints"("customerId");
CREATE INDEX "CustomerPoints_billId_idx" ON "CustomerPoints"("billId");
