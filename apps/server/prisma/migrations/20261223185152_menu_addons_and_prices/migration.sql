-- The CHECK lines are written by hand: Prisma does not see CHECK constraints, and tests/lib/menuPricingSchema.test.ts checks them.
-- CreateTable
CREATE TABLE "AddonGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "name" TEXT NOT NULL,
    "minPick" INTEGER NOT NULL CHECK ("minPick" >= 0),
    "maxPick" INTEGER NOT NULL CHECK ("maxPick" >= 1),
    CHECK ("minPick" <= "maxPick")
);

-- CreateTable
CREATE TABLE "Addon" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "groupId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "pricePaise" INTEGER NOT NULL CHECK ("pricePaise" >= 0),
    "sortOrder" INTEGER NOT NULL DEFAULT 0 CHECK ("sortOrder" >= 0),
    CONSTRAINT "Addon_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "AddonGroup" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ItemAddonGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "itemId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0 CHECK ("sortOrder" >= 0),
    CONSTRAINT "ItemAddonGroup_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "MenuItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ItemAddonGroup_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "AddonGroup" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PriceOverride" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "variantId" TEXT NOT NULL,
    "branchId" TEXT,
    "orderType" TEXT CHECK ("orderType" IS NULL OR "orderType" IN ('table','token','parcel','delivery')),
    "pricePaise" INTEGER NOT NULL CHECK ("pricePaise" >= 0),
    CHECK ("branchId" IS NOT NULL OR "orderType" IS NOT NULL),
    CONSTRAINT "PriceOverride_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ItemVariant" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PriceOverride_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BranchItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "branchId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "unavailableUntil" DATETIME,
    "isHidden" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "BranchItem_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BranchItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "MenuItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Addon_groupId_idx" ON "Addon"("groupId");

-- CreateIndex
CREATE INDEX "ItemAddonGroup_groupId_idx" ON "ItemAddonGroup"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "ItemAddonGroup_itemId_groupId_key" ON "ItemAddonGroup"("itemId", "groupId");

-- CreateIndex
CREATE INDEX "PriceOverride_variantId_idx" ON "PriceOverride"("variantId");

-- CreateIndex
CREATE INDEX "BranchItem_itemId_idx" ON "BranchItem"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "BranchItem_branchId_itemId_key" ON "BranchItem"("branchId", "itemId");
