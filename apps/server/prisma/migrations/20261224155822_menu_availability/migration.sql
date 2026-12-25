-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_BranchItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "branchId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "unavailableUntil" DATETIME,
    "isHidden" BOOLEAN NOT NULL DEFAULT false,
    "availabilityChangedAt" DATETIME,
    "availabilityChangedById" TEXT,
    CONSTRAINT "BranchItem_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BranchItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "MenuItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BranchItem_availabilityChangedById_fkey" FOREIGN KEY ("availabilityChangedById") REFERENCES "Staff" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_BranchItem" ("branchId", "createdAt", "deletedAt", "id", "isAvailable", "isHidden", "itemId", "unavailableUntil", "updatedAt") SELECT "branchId", "createdAt", "deletedAt", "id", "isAvailable", "isHidden", "itemId", "unavailableUntil", "updatedAt" FROM "BranchItem";
DROP TABLE "BranchItem";
ALTER TABLE "new_BranchItem" RENAME TO "BranchItem";
CREATE INDEX "BranchItem_itemId_idx" ON "BranchItem"("itemId");
CREATE INDEX "BranchItem_unavailableUntil_idx" ON "BranchItem"("unavailableUntil");
CREATE UNIQUE INDEX "BranchItem_branchId_itemId_key" ON "BranchItem"("branchId", "itemId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
