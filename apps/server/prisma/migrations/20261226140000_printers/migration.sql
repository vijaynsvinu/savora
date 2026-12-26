-- CreateTable
CREATE TABLE "Printer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "connection" TEXT NOT NULL CHECK ("connection" IN ('usb','network')),
    "address" TEXT NOT NULL,
    "paperWidth" INTEGER NOT NULL CHECK ("paperWidth" IN (58,80)),
    "role" TEXT NOT NULL CHECK ("role" IN ('counter','station')),
    CONSTRAINT "Printer_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Station" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "printerId" TEXT,
    "backupPrinterId" TEXT,
    CONSTRAINT "Station_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Station_printerId_fkey" FOREIGN KEY ("printerId") REFERENCES "Printer" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Station_backupPrinterId_fkey" FOREIGN KEY ("backupPrinterId") REFERENCES "Printer" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Station" ("backupPrinterId", "branchId", "createdAt", "deletedAt", "id", "name", "printerId", "updatedAt") SELECT "backupPrinterId", "branchId", "createdAt", "deletedAt", "id", "name", "printerId", "updatedAt" FROM "Station";
DROP TABLE "Station";
ALTER TABLE "new_Station" RENAME TO "Station";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;


-- AlterTable
ALTER TABLE "Branch" ADD COLUMN "stationVersion" INTEGER NOT NULL DEFAULT 0;
