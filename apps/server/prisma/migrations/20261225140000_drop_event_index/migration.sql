-- Nothing reads events by number since devices reload on reconnect (decision 128)
DROP INDEX "Event_branchId_seq_idx";
