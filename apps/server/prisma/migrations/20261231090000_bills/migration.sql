-- The numbered GST bill (docs/specs/billing-bill-and-tax.md, decision 196).
CREATE TABLE "Bill" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "branchId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "billNo" TEXT NOT NULL,
    "financialYear" TEXT NOT NULL,
    "billSeq" INTEGER NOT NULL CHECK ("billSeq" > 0),
    "businessDay" TEXT NOT NULL,
    "invoiceDate" TEXT NOT NULL,
    "tableLabel" TEXT,
    "subtotalPaise" INTEGER NOT NULL CHECK ("subtotalPaise" >= 0),
    "discountPaise" INTEGER NOT NULL CHECK ("discountPaise" >= 0),
    "taxableValuePaise" INTEGER NOT NULL CHECK ("taxableValuePaise" >= 0),
    "cgstPaise" INTEGER NOT NULL CHECK ("cgstPaise" >= 0),
    "sgstPaise" INTEGER NOT NULL CHECK ("sgstPaise" = "cgstPaise"),
    "roundOffPaise" INTEGER NOT NULL CHECK ("roundOffPaise" BETWEEN -99 AND 99),
    "totalPaise" INTEGER NOT NULL CHECK ("totalPaise" = "taxableValuePaise" + "cgstPaise" + "sgstPaise" + "roundOffPaise"),
    "status" TEXT NOT NULL DEFAULT 'paid' CHECK ("status" IN ('paid', 'cancelled')),
    "printCount" INTEGER NOT NULL DEFAULT 1 CHECK ("printCount" >= 0),
    "issuedAt" DATETIME NOT NULL,
    "issuedById" TEXT NOT NULL,
    "cancelledAt" DATETIME,
    "cancelReason" TEXT,
    "sentOnWhatsAppAt" DATETIME,
    CONSTRAINT "Bill_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Bill_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Bill_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "Staff" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Bill_orderId_key" ON "Bill"("orderId");
CREATE UNIQUE INDEX "Bill_branchId_financialYear_billNo_key" ON "Bill"("branchId", "financialYear", "billNo");
CREATE INDEX "Bill_branchId_billSeq_idx" ON "Bill"("branchId", "billSeq");
CREATE INDEX "Bill_branchId_businessDay_idx" ON "Bill"("branchId", "businessDay");
CREATE INDEX "Bill_branchId_invoiceDate_idx" ON "Bill"("branchId", "invoiceDate");

-- Set when the bill is issued: which bill, and what the discount took off.
ALTER TABLE "BillDiscount" ADD COLUMN "billId" TEXT REFERENCES "Bill" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BillDiscount" ADD COLUMN "amountPaise" INTEGER CHECK ("amountPaise" >= 0);
