# Database indexes

The short list of indexes the specs need (decision 133). An index speeds up
one kind of lookup but makes every write slower and the file bigger, so a table
gets only the indexes its real filters use. Reports filter by whole days at the
smallest (decision 120) and read totals, not raw rows, for most ranges, so raw
tables need few indexes.

## Rules

- **Keys first.** Every `@id` and `@@unique` is already an index; don't add a
  second one that starts with the same columns.
- **Day columns, not time columns.** Tables filtered by date keep the
  business day as text (`2026-12-24`, with the branch's cut-off): `businessDay`
  on `Bill` and `StockMovement`, and the `date` that `Expense` and `Attendance`
  already have. A day filter uses that index, never a timestamp scan.
- **A child of a big table gets an index on its parent's id.** Bills, lines
  and KOTs grow every day, so a lookup by `orderId`, `billId`, `lineId` or
  `customerId` must not read the whole table.
- **Small tables get no extra index.** Menu, staff, tables, stations, roles and
  settings hold a few hundred rows at most per shop; a full read takes
  microseconds. Only their unique keys stay.
- **No index for a rare check.** A lookup that only runs when someone deletes
  a setting (is this tax rate still used?) can read the table.
- **A new index needs a reason** in the pull request: which filter in which
  spec uses it.
- **Slow-query warning.** The server logs a warning for any query slower than
  50 ms (timed in the Prisma client, only the statement is logged, never its
  values, and nothing is stored in the database), so a
  missing index shows up in the logs, not as a frozen counter.

## Tables that are already built

| Table                                    | Indexes beyond keys                                 | Used by                                                |
| ---------------------------------------- | --------------------------------------------------- | ------------------------------------------------------ |
| `Event`                                  | `branchId, type` (1.8, in place of `branchId, seq`) | The menu's version number; pruning uses `seq`, the key |
| `AuditLog`                               | `branchId, createdAt`; `entity, entityId`           | Activity log pages; one record's history               |
| `Notification`                           | `branchId, staffId, readAt`                         | A person's unread list                                 |
| `Device`                                 | `branchId, status`                                  | Devices list and approval                              |
| `SyncOutbox`                             | `syncedAt`                                          | The later branch sync                                  |
| `ClientRequest`                          | `branchId, createdAt`                               | Clean-up of old resend records                         |
| `BranchItem`                             | `unavailableUntil`                                  | The one-minute sold-out job                            |
| Menu tables (`MenuItem`, `ItemVariant`…) | the link columns used to load one dish              | Small tables; review the rest when next used           |
| `DiningArea`, `DiningTable`              | `branchId`                                          | Loading a branch's floor plan (small tables)           |

Indexes on small tables that this rule would not add can be dropped in the
next pull request that changes those tables: `MenuItem.stationId`,
`MenuItem.taxRateId`, `Staff (branchId, status)`,
`Category (parentId)`, `MenuItem (code)` and `(categoryId)`. `Translation
(entity, entityId)` repeats the start of its unique key, so it adds nothing.
`DiningArea (branchId)` and `DiningTable (branchId)` (3.1) are also more than
this rule asks, and can be dropped the same way.
`PairingCode (branchId, expiresAt)` stays: it serves the clean-up of expired
pairing codes.

## Tables still to build

| Table                               | Indexes beyond keys                                                                                                               | Used by                                                                                                                                                                    |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Order`                             | `branchId, status`; `customerId`; `shiftId`                                                                                       | Open and held bills, table status; a customer's visits and usual dish; a shift's summary and close                                                                         |
| `OrderLine`                         | `orderId`                                                                                                                         | Loading one bill                                                                                                                                                           |
| `OrderLineAddon`, `OrderLineChoice` | `lineId`                                                                                                                          | Loading one bill's add-ons and combo choices                                                                                                                               |
| `Bill`                              | `branchId, businessDay`; `branchId, invoiceDate`; unique `branchId, financialYear, billNo`; `branchId, billSeq`; unique `orderId` | Bills today, day close, cash book, cashier report; the GST report's bill range and counts; GST's no-repeat rule within a year; Ctrl K by bill number; the bill of an order |
| `Payment`                           | `billId`                                                                                                                          | One bill's payments (days come through `Bill`)                                                                                                                             |
| `BillDiscount`                      | `billId`                                                                                                                          | One bill's discounts                                                                                                                                                       |
| `Kot`                               | `stationId, lane`; `orderId`                                                                                                      | Kitchen lanes for a station; the KOTs of an order                                                                                                                          |
| `KotLine`                           | `kotId`                                                                                                                           | Loading one ticket                                                                                                                                                         |
| `Customer`                          | unique `phone`; `phoneLast4`                                                                                                      | Phone lookup at billing; Ctrl K by last 4 digits                                                                                                                           |
| `CustomerPoints`                    | `customerId`; `billId`                                                                                                            | A customer's points history; reversing a bill's points when it is cancelled                                                                                                |
| `StockMovement`                     | `branchId, materialId, businessDay`; `sourceType, sourceId`                                                                       | Stock of one material in one branch on a past date; a bill's sale movements, to reverse them on cancel. Consumption over a range is a report and reads in a worker         |
| `Expense`                           | `branchId, date`                                                                                                                  | Expenses list, cash book, P and L                                                                                                                                          |
| `Attendance`                        | unique `staffId, date`; `date`                                                                                                    | One person's month; everyone on one day (day screen, totals)                                                                                                               |
| `Shift`                             | none (a few rows a day; about 8,800 in the records window)                                                                        | The open shift is the branch's row with no `closedAt`; reading the table takes about a millisecond                                                                         |
| The four total tables               | the unique key only                                                                                                               | `readTotals` (decision 119)                                                                                                                                                |
| `ReportTotalsDirty`                 | the unique key only                                                                                                               | Days to rebuild                                                                                                                                                            |
