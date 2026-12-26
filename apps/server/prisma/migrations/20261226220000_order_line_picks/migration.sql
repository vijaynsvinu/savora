-- CreateTable
CREATE TABLE "OrderLineAddon" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "lineId" TEXT NOT NULL,
    "addonId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL CHECK ("quantity" BETWEEN 1 AND 999),
    "name" TEXT NOT NULL,
    "pricePaise" INTEGER NOT NULL CHECK ("pricePaise" >= 0),
    CONSTRAINT "OrderLineAddon_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "OrderLine" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "OrderLineAddon_addonId_fkey" FOREIGN KEY ("addonId") REFERENCES "Addon" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OrderLineChoice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "lineId" TEXT NOT NULL,
    "comboChoiceOptionId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "extraPricePaise" INTEGER NOT NULL CHECK ("extraPricePaise" >= 0),
    CONSTRAINT "OrderLineChoice_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "OrderLine" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "OrderLineChoice_comboChoiceOptionId_fkey" FOREIGN KEY ("comboChoiceOptionId") REFERENCES "ComboChoiceOption" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "OrderLineChoice_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ItemVariant" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "OrderLineAddon_lineId_idx" ON "OrderLineAddon"("lineId");

-- CreateIndex
CREATE INDEX "OrderLineChoice_lineId_idx" ON "OrderLineChoice"("lineId");
