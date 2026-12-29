-- CreateTable
CREATE TABLE "BillDiscount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "orderId" TEXT NOT NULL,
    "lineId" TEXT,
    "type" TEXT NOT NULL CHECK ("type" IN ('percent', 'flat')),
    "value" INTEGER NOT NULL CHECK ("value" > 0 AND ("type" <> 'percent' OR "value" <= 10000)),
    "reason" TEXT NOT NULL,
    "givenById" TEXT NOT NULL,
    "approvedById" TEXT,
    CONSTRAINT "BillDiscount_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BillDiscount_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "OrderLine" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "BillDiscount_givenById_fkey" FOREIGN KEY ("givenById") REFERENCES "Staff" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BillDiscount_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "Staff" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "BillDiscount_orderId_idx" ON "BillDiscount"("orderId");
