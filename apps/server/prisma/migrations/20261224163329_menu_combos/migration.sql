-- The CHECK lines are written by hand: Prisma does not see CHECK constraints, and tests/lib/menuCombosSchema.test.ts checks them.
-- CreateTable
CREATE TABLE "ComboComponent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "comboItemId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL CHECK ("quantity" >= 1),
    "sortOrder" INTEGER NOT NULL DEFAULT 0 CHECK ("sortOrder" >= 0),
    CONSTRAINT "ComboComponent_comboItemId_fkey" FOREIGN KEY ("comboItemId") REFERENCES "MenuItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ComboComponent_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ItemVariant" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ComboChoiceGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "comboItemId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minPick" INTEGER NOT NULL CHECK ("minPick" >= 0),
    "maxPick" INTEGER NOT NULL CHECK ("maxPick" >= 1),
    "sortOrder" INTEGER NOT NULL DEFAULT 0 CHECK ("sortOrder" >= 0),
    CHECK ("minPick" <= "maxPick"),
    CONSTRAINT "ComboChoiceGroup_comboItemId_fkey" FOREIGN KEY ("comboItemId") REFERENCES "MenuItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ComboChoiceOption" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "groupId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "extraPricePaise" INTEGER NOT NULL DEFAULT 0 CHECK ("extraPricePaise" >= 0),
    "sortOrder" INTEGER NOT NULL DEFAULT 0 CHECK ("sortOrder" >= 0),
    CONSTRAINT "ComboChoiceOption_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ComboChoiceGroup" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ComboChoiceOption_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ItemVariant" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- AlterTable
-- Written by hand instead of the table rebuild Prisma suggests, so the CHECK on MenuItem.foodType stays
ALTER TABLE "MenuItem" ADD COLUMN "isOnSale" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE INDEX "ComboComponent_variantId_idx" ON "ComboComponent"("variantId");

-- CreateIndex
CREATE UNIQUE INDEX "ComboComponent_comboItemId_variantId_key" ON "ComboComponent"("comboItemId", "variantId");

-- CreateIndex
CREATE INDEX "ComboChoiceGroup_comboItemId_idx" ON "ComboChoiceGroup"("comboItemId");

-- CreateIndex
CREATE INDEX "ComboChoiceOption_groupId_idx" ON "ComboChoiceOption"("groupId");

-- CreateIndex
CREATE INDEX "ComboChoiceOption_variantId_idx" ON "ComboChoiceOption"("variantId");
