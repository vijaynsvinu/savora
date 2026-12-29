-- A large percent discount takes off no more than it did when it was given (decision 195).
ALTER TABLE "BillDiscount" ADD COLUMN "capPaise" INTEGER CHECK ("capPaise" >= 0);
