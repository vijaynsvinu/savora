# Wastage and stock count

| Key        | Value                                                                                         |
| ---------- | --------------------------------------------------------------------------------------------- |
| Module     | Inventory (feature plan, Module 4, items 6, 7 and 8 phone screens)                            |
| Build plan | 7.4 `feature/wastage-and-count`, W5 and M3 (screens)                                          |
| Screens    | Count and wastage `inv-count`, phone wastage `inv-ph-waste`, phone stock count `inv-ph-count` |
| Depends on | [Materials and stock](inventory-materials-and-stock.md)                                       |
| Status     | Not built                                                                                     |

## What it does

Records stock thrown away (spoiled, spilled, expired) with a reason and the
value lost. The evening count compares what is on the shelf with what the
system says, shows each difference and its value, and posting it sets stock
to what was counted, recording each difference in the stock history.

## User flow

```mermaid
flowchart TD
  w0[["Record wastage (inv-count or inv-ph-waste)"]] --> w1["Material, quantity, reason"]
  w1 --> w2["App: Shows the value lost"]
  w2 --> w3(["Save: stock goes down, shows in Wasted this week"])
  c0[["Stock count (inv-count or inv-ph-count)"]] --> d0{"A count already open?"}
  d0 -->|Yes| c1["App: Continue that count"]
  d0 -->|No| c2["App: Starts a count, notes what the system says now"]
  c1 --> c3
  c2 --> c3["Type the counted amount for each material"]
  c3 --> c4["App: Difference and value per row, N of M counted"]
  c4 --> d1{"Finish now?"}
  d1 -->|Later| c5(["Save and finish later, also from the phone"])
  d1 -->|Post| c6["App: Allows for sales made during the count"]
  c6 --> c7(["Stock set to what was counted, each difference in the history"])
```

**Wastage**

1. Stock, **Count and wastage** (or the phone's **Wastage**): pick the
   material, the quantity, and the reason (spoiled, spilled, expired, other).
   The value lost shows.
2. **Save**. "Wasted this week" lists it with its value.

**Stock count**

1. **Stock count** (desk table or phone, one material at a time): each row
   shows "System says 18 kg"; type the counted amount.
2. The difference and its value show per row, with "12 of 20 counted" and the
   net value.
3. **Save and finish later**, or **Post 4 changes**. Posting sets stock to what
   was counted.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Manager
  participant UI as Stock count (inv-count or inv-ph-count)
  participant API as /api/v1/stock/counts
  participant SVC as stockCount.service
  participant POST as lib/stockPosting
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Stock screens, owner phone
  P->>UI: Start the evening count
  UI->>API: POST /stock/counts (id)
  API->>SVC: startCount(staff, body)
  SVC->>DB: StockCount and one StockCountLine per material with systemQuantityMilli now
  SVC-->>UI: 201 IStockCount
  P->>UI: Types counted amounts, Post 4 changes
  UI->>API: POST /stock/counts/:countId/post (lines with countedQuantityMilli)
  API->>SVC: postCount(staff, countId, body)
  SVC->>DB: Read movements since the count started for each material
  SVC->>SVC: Difference = counted - (system at start + movements since)
  SVC->>POST: postStockMovements (type adjustment, reason Stock count, one per changed material)
  SVC->>DB: Transaction: count lines, count posted, AuditLog, Event
  SVC-->>UI: 200 IStockCount with differences and value
  SVC-)RT: After commit: stock.changed
  RT-)O: Stock shows the counted amounts
```

Wastage (`POST /stock/wastage`) posts one `wastage` movement with the reason
and sends `stock.changed` the same way.

## API

| Method | Path                           | Permission         | Body                       | Answer            |
| ------ | ------------------------------ | ------------------ | -------------------------- | ----------------- |
| POST   | `/stock/wastage`               | `inventory.manage` | `recordWastageBodySchema`  | `201 IWastage`    |
| GET    | `/stock/wastage?from=&to=`     | `inventory.view`   | none                       | `IWastage[]`      |
| POST   | `/stock/counts`                | `inventory.manage` | `{ id }`                   | `201 IStockCount` |
| GET    | `/stock/counts/:countId`       | `inventory.view`   | none                       | `IStockCount`     |
| PUT    | `/stock/counts/:countId/lines` | `inventory.manage` | `saveCountLinesBodySchema` | `IStockCount`     |
| POST   | `/stock/counts/:countId/post`  | `inventory.manage` | `saveCountLinesBodySchema` | `IStockCount`     |

```ts
recordWastageBodySchema = z.object({
  id: z.uuid(),
  materialId: z.uuid(),
  quantityMilli: z.number().int().positive().max(MAX_QUANTITY_MILLI),
  reason: z.enum(['spoiled', 'spilled', 'expired', 'other']),
  note: z.string().max(200).optional(),
});

saveCountLinesBodySchema = z.object({
  lines: z.array(
    z.object({
      materialId: z.uuid(),
      countedQuantityMilli: z.number().int().min(0).max(MAX_QUANTITY_MILLI),
    }),
  ),
});
```

## Data

| Table                       | Reads or writes | What changes                         |
| --------------------------- | --------------- | ------------------------------------ |
| StockCount, StockCountLine  | writes          | The count and each counted line      |
| StockMovement, StockBalance | writes          | `wastage` and `adjustment` movements |
| AuditLog, Event, SyncOutbox | writes          | One each                             |

## Live events

| Event                 | Sent when                             | Screens that update           |
| --------------------- | ------------------------------------- | ----------------------------- |
| `stock.changed` (new) | Wastage is saved or a count is posted | Stock, low stock, owner today |

## Permissions

`inventory.manage` to record; `inventory.view` to see.

## Rules and edge cases

- **Sales during the count:** the restaurant may still be billing. The
  difference counts movements made after the count started, so a dish sold
  mid-count does not show as missing.
- **Only changed lines** become adjustments; uncounted lines are left as they
  are.
- **Value** of wastage and differences uses the average cost at that moment.
- **One open count per branch** at a time (409 `count.already_open`).
- **Offline phone:** typed counts stay on the phone and are saved with "Save
  and finish later" when back.

## Done when

- [ ] Wastage posts one movement with the reason and value.
- [ ] A posted count makes one adjustment per changed material.
- [ ] Sales during the count do not show as differences.
- [ ] Uncounted materials are untouched.
- [ ] A second open count gives 409.

## Open questions

- **Wastage reasons:** the list here is a proposal.
- **Wastage of dishes** (cooked food thrown away, not raw material): record it
  by dish (its recipe's materials) or only by material?
