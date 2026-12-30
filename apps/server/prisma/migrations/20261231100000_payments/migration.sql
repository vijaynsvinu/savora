-- How a bill was paid (docs/specs/billing-payment.md). A row is never changed.
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "billId" TEXT NOT NULL,
    "method" TEXT NOT NULL CHECK ("method" IN ('cash', 'upi', 'card')),
    "amountPaise" INTEGER NOT NULL CHECK ("amountPaise" > 0),
    "tenderedPaise" INTEGER CHECK ("tenderedPaise" IS NULL OR ("method" = 'cash' AND "tenderedPaise" >= "amountPaise")),
    "reference" TEXT,
    CONSTRAINT "Payment_billId_fkey" FOREIGN KEY ("billId") REFERENCES "Bill" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "Payment_billId_idx" ON "Payment"("billId");

-- Where it was paid, for "This bill was paid on Counter 2". Empty for the owner's password sign-in.
ALTER TABLE "Bill" ADD COLUMN "paidOnDeviceId" TEXT REFERENCES "Device" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
