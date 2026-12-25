-- Nothing reads events by number since devices reload on reconnect (decision 128). The menu still
-- asks for the number of a branch's last menu change, which the new index answers at once.
DROP INDEX IF EXISTS "Event_branchId_seq_idx";
CREATE INDEX "Event_branchId_type_idx" ON "Event"("branchId", "type");
