# Database indexes

The short list of indexes the specs need (decision 125). An index speeds up
one kind of lookup but makes every write slower and the file bigger, so a table
gets only the indexes its real filters use. Reports filter by whole days at the
smallest (decision 112) and read totals, not raw rows, for most ranges, so raw
tables need few indexes.

## Rules

- **Keys first.** Every `@id` and `@@unique` is already an index; don't add a
  second one that starts with the same columns.
- **Day columns, not time columns.** Tables filtered by date keep a
  `businessDay` text column (`2026-12-24`, the branch's business day with its
  cut-off) and index that, so a day filter never scans by timestamp.
- **Small tables get no extra index.** Menu, staff, tables, stations, roles and
  settings hold a few hundred rows at most per shop; a full read takes
  microseconds. Only their unique keys stay.
- **No index for a rare check.** A lookup that only runs when someone deletes
  a setting (is this tax rate still used?) can read the table.
- **A new index needs a reason** in the pull request: which filter in which
  spec uses it.
- **Slow-query warning.** The server logs a warning for any query slower than
  50 ms (timed in the Prisma client, nothing stored in the database), so a
  missing index shows up in the logs, not as a frozen counter.

## Tables that are already built

| Table                                    | Indexes beyond keys                       | Used by                                      |
| ---------------------------------------- | ----------------------------------------- | -------------------------------------------- |
| `Event`                                  | none once decision 120 is built           | Pruning reads by `seq`, the primary key      |
| `AuditLog`                               | `branchId, createdAt`; `entity, entityId` | Activity log pages; one record's history     |
| `Notification`                           | `branchId, staffId, readAt`               | A person's unread list                       |
| `Device`                                 | `branchId, status`                        | Devices list and approval                    |
| `SyncOutbox`                             | `syncedAt`                                | The later branch sync                        |
| `ClientRequest`                          | `branchId, createdAt`                     | Clean-up of old resend records               |
| `BranchItem`                             | `unavailableUntil`                        | The one-minute sold-out job                  |
| Menu tables (`MenuItem`, `ItemVariant`…) | the link columns used to load one dish    | Small tables; review the rest when next used |

Indexes on the menu tables that only serve a rare check (for example
`MenuItem.stationId` and `MenuItem.taxRateId`) can be dropped in the next
pull request that changes those tables.

## Tables still to build

| Table                 | Indexes beyond keys                                | Used by                                                                                 |
| --------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `Order`               | `branchId, status`                                 | Open and held bills, table status                                                       |
| `OrderLine`           | `orderId`                                          | Loading one bill                                                                        |
| `Bill`                | `branchId, businessDay`; unique `branchId, billNo` | Bills today, day close, cash book, cashier report; Ctrl K by bill number (prefix match) |
| `Payment`             | `billId`                                           | One bill's payments (days come through `Bill`)                                          |
| `Kot`                 | `branchId, status`                                 | Kitchen lanes                                                                           |
| `KotLine`             | `kotId`                                            | Loading one ticket                                                                      |
| `Customer`            | unique `businessId, phone`; `phoneLast4`           | Phone lookup at billing; Ctrl K by last 4 digits                                        |
| `StockMovement`       | `materialId, businessDay`                          | Stock on a past date, consumption                                                       |
| `Expense`             | `branchId, businessDay`                            | Expenses list, cash book, P and L                                                       |
| `Attendance`          | unique `staffId, businessDay`                      | Day and month attendance                                                                |
| `Shift`               | `branchId, status`                                 | The open shift                                                                          |
| The four total tables | the unique key only                                | `readTotals` (decision 111)                                                             |
| `ReportTotalsDirty`   | the unique key only                                | Days to rebuild                                                                         |
