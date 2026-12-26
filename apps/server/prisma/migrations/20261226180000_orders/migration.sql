-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "branchId" TEXT NOT NULL,
    "orderType" TEXT NOT NULL CHECK ("orderType" IN ('table','token','parcel','delivery')),
    "status" TEXT NOT NULL DEFAULT 'open' CHECK ("status" IN ('open','held','billed','cancelled')),
    "tableId" TEXT,
    "guests" INTEGER CHECK ("guests" BETWEEN 1 AND 99),
    "tokenNo" INTEGER CHECK ("tokenNo" >= 1),
    "tokenKind" TEXT CHECK ("tokenKind" IN ('eat_here','parcel')),
    "customerName" TEXT,
    "customerPhone" TEXT,
    "deliveryAddress" TEXT,
    "shiftId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    CONSTRAINT "Order_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Order_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "DiningTable" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Order_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Order_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Staff" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Order_branchId_status_idx" ON "Order"("branchId", "status");

-- CreateIndex
CREATE INDEX "Order_shiftId_idx" ON "Order"("shiftId");
