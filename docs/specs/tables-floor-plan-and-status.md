# Tables: floor plan, status and moving a party

| Key        | Value                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Module     | Billing (feature plan, Module 1, item 12)                                                                                    |
| Build plan | 4.3 `feature/tables-status`                                                                                                  |
| Screens    | Tables `f-tables` (floor plan and list), New bill table picker, captain table picker in `f-captain`                          |
| Depends on | [Floor plan editor](tables-floor-plan-editor.md), [New bill](billing-new-bill.md), [Kitchen screen](kitchen-screen-lanes.md) |
| Status     | Not built                                                                                                                    |

## What it does

Shows every table by area on the floor plan (or as a list on phones), with
seats used ("3 of 4") and a status colour that changes by itself as the order
moves: free, ordering, eating, food ready, wants the bill, late. Staff seat
guests, open the table's bill, move a party to another table, and mark food
as served. A sage band on top counts free tables, eating, wanting the bill,
late orders and seats used.

## User flow

Starts from BUILD-NOTES "Flow: Table service with a captain", first steps, with the branches it leaves out.

```mermaid
flowchart TD
  n0["Guests arrive"]
  n1[["Tables, floor plan (f-tables)"]]
  n0 --> n1
  sv{"Service style has tables?"}
  n1 --> sv
  sv0["App: Tables are turned off, link to Service style"]
  sv -->|No| sv0
  n2["Find the table by search, or tap it"]
  sv -->|Yes| n2
  d1{"Free?"}
  n2 --> d1
  n3["Set guests, then Seat"]
  d1 -->|Yes| n3
  d2{"Another device seated it a moment ago?"}
  n3 --> d2
  n4["App: Opens that bill instead"]
  d2 -->|Yes| n4
  n5["App: Table turns sage, its bill opens (or the captain's order screen)"]
  d2 -->|No| n5
  b1["Side panel: bill, amount, Open bill, Print bill, Move, Served"]
  d1 -->|No| b1
  m1["Move: pick a free table"]
  b1 --> m1
  m2["App: Bill and guests move, both tables change on every device"]
  m1 --> m2
  c1["App: Colours change by themselves: eating, food ready, wants bill, late, free when paid"]
  n5 --> c1
  b1 --> c1
```

1. Billing, **Tables**. Pick the area tab (Main hall, Garden, AC room).
2. Find a table by tapping it, or by the search icon on the list heading
   (table, guest name or captain).
3. Tap a free table, set guests, **Seat**: the table turns sage (ordering) and
   its bill opens (or the captain's order screen on a phone).
4. Tap a busy table: the side panel shows its bill and amount, with **Open
   bill**, **Print bill**, **Move** and, when food is ready, **Served**.
5. **Move:** pick a free table; the bill and guests move there.

### Status colours and what changes them

```mermaid
stateDiagram-v2
  [*] --> free
  free --> ordering: Seat, or a table bill opens
  ordering --> eating: First KOT sent to the kitchen
  eating --> food_ready: A KOT is marked Ready
  food_ready --> eating: Served, or KOT picked up
  eating --> wants_bill: Print bill (pre-bill)
  food_ready --> wants_bill: Print bill
  wants_bill --> eating: More dishes sent
  ordering --> late: A KOT waits past the late time
  eating --> late: A KOT waits past the late time
  late --> food_ready: The late KOT is marked Ready
  wants_bill --> free: Paid
  ordering --> free: Paid
  eating --> free: Paid (no pre-bill printed)
  food_ready --> free: Paid
  late --> free: Paid
  late --> wants_bill: Print bill
  ordering --> free: Bill cancelled
  eating --> free: Bill cancelled
```

## Data flow

### Load the floor plan and keep it live

```mermaid
sequenceDiagram
  autonumber
  participant UI as Tables (f-tables)
  participant API as GET /api/v1/tables
  participant SVC as tables.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  UI->>API: On open
  API->>SVC: listTables(staff)
  SVC->>DB: DiningArea, DiningTable, each table's open Order (guests, amount, captain)
  SVC-->>UI: IFloorPlanView
  RT-)UI: table.status, table.seated, table.moved
  UI->>UI: Recolour or move that table in place
  RT-)UI: layout.saved
  UI->>UI: Reload the plan (tables added, moved or removed)
```

### Move a party

```mermaid
sequenceDiagram
  autonumber
  actor P as Captain or cashier
  participant UI as Tables (f-tables)
  participant API as POST /api/v1/orders/:orderId/move
  participant SVC as tables.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Every other device
  P->>UI: Move T4 to T9
  UI->>API: moveOrderBodySchema (toTableId)
  API->>SVC: moveOrder(staff, orderId, body)
  SVC->>DB: Begin one transaction: claim T9 with a conditional update (only where status is free and no current order)
  alt No row changed: T9 is not free (or was just taken)
    SVC-->>UI: 409 table.occupied, rolled back
  else T9 claimed
    SVC->>DB: Order.tableId = T9, T9 takes the status and currentOrderId, T4 free and currentOrderId cleared, AuditLog, Event, commit
  end
  SVC-->>UI: 200 IOrder
  SVC-)RT: After commit: table.moved
  RT-)O: T4 turns free and T9 shows the party, open KOTs show T9
```

## API

| Method | Path                      | Permission                       | Body                  | Answer           |
| ------ | ------------------------- | -------------------------------- | --------------------- | ---------------- |
| GET    | `/tables`                 | `bill.create`                    | none                  | `IFloorPlanView` |
| POST   | `/tables/:tableId/seat`   | `table.manage` and `bill.create` | `seatTableBodySchema` | `201 IOrder`     |
| POST   | `/orders/:orderId/move`   | `table.manage`                   | `moveOrderBodySchema` | `IOrder`         |
| POST   | `/tables/:tableId/served` | `table.manage`                   | none                  | `ITableView`     |

`seat` is a short form of `POST /orders` with `orderType: table` (see
[New bill](billing-new-bill.md)): it takes the same device-made order id,
needs the same `bill.create`, and runs the same checks (resend first, then
`shift.not_open`, then `table.occupied`).

```ts
seatTableBodySchema = z.object({
  orderId: z.uuid(), // made on the device
  guests: z.number().int().min(1).max(99),
});
moveOrderBodySchema = z.object({ toTableId: z.uuid() });

interface ITableView {
  id: string;
  areaId: string;
  label: string;
  seats: number;
  shape: 'square' | 'round' | 'long';
  x: number;
  y: number;
  width: number;
  height: number; // plan units
  status: TTableStatus;
  order: {
    id: string;
    guests: number;
    totalPaise: number;
    captainName: string;
    openedAt: string;
    lateSince: string | null;
  } | null;
}

interface IFloorPlanView {
  areas: {
    id: string;
    name: string;
    sortOrder: number;
    tables: ITableView[];
  }[];
  counts: {
    free: number;
    busy: number;
    wantsBill: number;
    late: number;
    seatsUsed: number;
    seats: number;
  };
}
```

## Data

| Table                       | Reads or writes | What changes                      |
| --------------------------- | --------------- | --------------------------------- |
| DiningTable                 | reads, writes   | `status`, `currentOrderId`        |
| DiningArea                  | reads           | Area tabs                         |
| Order                       | reads, writes   | `tableId` on move, `guests`       |
| Kot                         | reads           | Food ready and late               |
| AuditLog, Event, SyncOutbox | writes          | One each per seat, move or served |

## Live events

| Event          | Sent when                                                      | Screens that update                                          |
| -------------- | -------------------------------------------------------------- | ------------------------------------------------------------ |
| `table.seated` | Guests are seated                                              | Tables, New bill table picker, captain phones                |
| `table.status` | Any status change (sent by orders, kitchen, bills and payment) | Tables floor plan and list, captain phones, counter          |
| `table.moved`  | A party moves                                                  | Tables, open bills strip label, kitchen tickets (table name) |

## Permissions

`table.manage` to seat, move and mark served. Anyone with `bill.create` can
see the plan.

## Rules and edge cases

- **Focus mode** (decision 134): the table map can take the whole display, for a
  host stand or a captain's tablet; Exit or Esc brings the menu back. See [Focus
  mode](everyday-focus-mode.md).
- **Status is worked out by the server** from the order and its KOTs, in the
  same transaction as the change that caused it, and saved on
  `DiningTable.status` so the plan loads fast. Screens never set a colour
  themselves.
- **Late wins:** a table shows late while any of its KOTs is past the late
  time and not ready (see [Kitchen alerts](kitchen-alerts.md)).
- **Seats used** counts guests against seats ("3 of 4"); more guests than
  seats is allowed and shows "5 of 4".
- **Move** only to a free table. Merging two tables' bills is not in V1.
- **Search** matches table label, guest (customer) name and captain name.
- **Service style counter and token:** the screen says "Tables are turned
  off" with a link to Service style, and the menu hides it.
- **Two captains seat the same table:** the second gets 409 `table.occupied`
  and the phone opens the existing order.

## Done when

- [ ] Each transition in the diagram happens from the action named, and from
      no other.
- [ ] Late shows when a KOT passes the late time and clears when it is ready.
- [ ] Move to a busy table gives 409; move to a free one frees the old table.
- [ ] Two moves to the same free table at the same moment: one wins, the other
      gets 409.
- [ ] Payment frees the table from any busy status, with or without a pre-bill.
- [ ] Two seats of one table at the same moment make one order.
- [ ] `table.*` events reach other devices and the counts band matches.

## Open questions

- **When a table turns eating:** this spec says on the first KOT sent. The
  live updates flow says "Table turns to Eating" when the captain sends. Same
  thing? Confirm.
- **Does Served exist as a button?** The prototype shows it for ready and late
  tables; the plan does not mention it. This spec keeps it.
- **Joining tables** for a big party: not in V1?
