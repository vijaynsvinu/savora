-- CreateTable
CREATE TABLE "OrderLine" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "orderId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "unitPricePaise" INTEGER NOT NULL CHECK ("unitPricePaise" >= 0),
    "taxRateBp" INTEGER NOT NULL CHECK ("taxRateBp" BETWEEN 0 AND 10000),
    "quantity" INTEGER NOT NULL CHECK ("quantity" BETWEEN 1 AND 999),
    "sentQuantity" INTEGER NOT NULL DEFAULT 0 CHECK ("sentQuantity" BETWEEN 0 AND "quantity"),
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active' CHECK ("status" IN ('active','cancelled')),
    "cancelReason" TEXT,
    CONSTRAINT "OrderLine_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "OrderLine_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ItemVariant" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "OrderLine_orderId_idx" ON "OrderLine"("orderId");
