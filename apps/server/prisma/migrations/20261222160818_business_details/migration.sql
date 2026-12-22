-- AlterTable
ALTER TABLE "Branch" ADD COLUMN "city" TEXT;
ALTER TABLE "Branch" ADD COLUMN "email" TEXT;
ALTER TABLE "Branch" ADD COLUMN "phone" TEXT;
ALTER TABLE "Branch" ADD COLUMN "pinCode" TEXT;
ALTER TABLE "Branch" ADD COLUMN "state" TEXT;
ALTER TABLE "Branch" ADD COLUMN "upiId" TEXT;

-- AlterTable
ALTER TABLE "Business" ADD COLUMN "nameOnBills" TEXT;
