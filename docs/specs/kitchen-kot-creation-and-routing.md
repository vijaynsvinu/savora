# KOT creation and routing by station

| Key        | Value                                                                                                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Kitchen (feature plan, Module 3, items 1 to 5)                                                                                          |
| Build plan | 5.1 `feature/kot-create`                                                                                                                |
| Screens    | Counter `f-bill` (Send to kitchen), printed KOT `common-prints`, kitchen `f-kitchen`                                                    |
| Depends on | [New bill](billing-new-bill.md), [Stations and printers](everyday-printing.md), [Menu](menu-items-and-categories.md) (station per dish) |
| Status     | Not built                                                                                                                               |

## What it does

Sending an order to the kitchen makes a KOT (kitchen order ticket) for each
cooking station that has dishes in it: main kitchen, tandoor, juice counter.
Each KOT prints on its station's printer and appears on the kitchen screen.
Dishes added later go on a new KOT marked "Additional" with only the new
dishes; dishes taken off after sending go on a "Cancelled" KOT.

## User flow

```mermaid
flowchart TD
  s1[["Bill panel (f-bill) or captain phone"]] --> d0{"How does this order reach the kitchen?"}
  d0 -->|Table, or pay-after token| a1["Tap Send to kitchen (shows N items waiting)"]
  d0 -->|Pay-first token or parcel| a2["App: KOT is made at payment"]
  a1 --> d1{"Anything waiting?"}
  d1 -->|No| e1["App: Nothing to send"]
  d1 -->|Yes| a3["App: Splits the waiting dishes by station"]
  a2 --> a3
  a3 --> d2{"First send for this order?"}
  d2 -->|Yes| k1["App: New KOT per station"]
  d2 -->|No| k2["App: Additional KOT per station, only the new dishes"]
  k1 --> p1
  k2 --> p1["App: Prints on each station's printer, shows in the kitchen New lane"]
  p1 --> d3{"Printer answers?"}
  d3 -->|No| p2["App: Backup printer, alert to the counter"]
  d3 -->|Yes| p3(["Not-sent dots clear"])
  p2 --> p3
  x1["Take a sent dish off, with a reason"] --> x2["App: Cancelled KOT to that dish's station"]
```

1. On a table bill (or a pay-after token), tap **Send to kitchen**. It shows
   how many items are waiting.
2. One KOT per station prints and appears in the kitchen's New lane. The
   amber "not sent" dots go away.
3. Add more dishes and send again: an **Additional** KOT with only the new
   dishes.
4. Take a sent dish off (with a reason): a **Cancelled** KOT goes to that
   station.
5. Pay-first tokens and parcels skip the button: their KOT is made at
   payment (see [Payment](billing-payment.md)).

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier or captain
  participant UI as Counter (f-bill)
  participant API as POST /api/v1/orders/:orderId/send-to-kitchen
  participant SVC as kot.service
  participant NUM as lib/numbering
  participant DB as SQLite (Prisma)
  participant PR as lib/printing
  participant RT as Socket.IO
  participant K as Kitchen screens
  participant O as Counter, Tables, captain phones
  P->>UI: Send to kitchen (4 items waiting)
  UI->>API: sendToKitchenBodySchema (requestId)
  API->>SVC: sendToKitchen(staff, orderId, body)
  SVC->>DB: First: is this requestId already saved?
  alt requestId already saved (a resend)
    SVC-->>UI: 200 the saved result, nothing new written
  else Order held or closed
    SVC-->>UI: 409 order.held or order.closed
  else Nothing waiting
    SVC-->>UI: 409 order.nothing_to_send
  end
  SVC->>DB: Read lines where quantity > sentQuantity, each dish's station
  SVC->>SVC: Group waiting quantities by station, type new (first) or additional
  loop Each station
    SVC->>NUM: nextKotNumber(tx, branchId, businessDate)
    SVC->>DB: Kot (lane new) and KotLines (quantity = waiting)
  end
  SVC->>DB: OrderLine.sentQuantity = quantity, table status eating, AuditLog, Events
  SVC-->>UI: 201 IOrder and IKot list
  SVC-)PR: After commit: print each KOT on its station printer
  SVC-)RT: After commit: kot.created (one per KOT), bill.item_changed, table.status
  RT-)K: Each station's ticket slides into New
  RT-)O: Not-sent marks clear, the table turns white
```

The KOTs are made by one function, `createKotsForWaitingLines(tx, staff,
order)` in `kot.service`. The captain's one-tap send
(`POST /orders/:orderId/send`, see [Captain orders](tables-captain-orders.md))
adds its lines and calls the same function in the same transaction, so there
is one place that makes KOTs.

Cancelling a sent dish (`POST /orders/:orderId/lines/:lineId/cancel`) runs the
same way with type `cancel`: the line keeps its original `quantity`, its
`cancelledQuantity` goes up, one `OrderLineCancel` row records the quantity,
reason, who and the KOT, and a Cancelled KOT with that quantity is made for
the dish's station. The line is fully cancelled when `cancelledQuantity`
equals `quantity`. Billing counts `quantity - cancelledQuantity`.

## API

| Method | Path                                    | Permission  | Body                        | Answer                                |
| ------ | --------------------------------------- | ----------- | --------------------------- | ------------------------------------- |
| POST   | `/orders/:orderId/send-to-kitchen`      | `bill.edit` | `sendToKitchenBodySchema`   | `201 { order: IOrder; kots: IKot[] }` |
| POST   | `/orders/:orderId/lines/:lineId/cancel` | `bill.edit` | `cancelOrderLineBodySchema` | `{ order: IOrder; kots: IKot[] }`     |

```ts
sendToKitchenBodySchema = z.object({ requestId: z.uuid() }); // safe resend

cancelOrderLineBodySchema = z.object({
  requestId: z.uuid(),
  quantity: z.number().int().min(1).max(999), // how many of the sent dishes to cancel
  reason: z.string().trim().min(1).max(200),
});

interface IKot {
  id: string;
  kotNo: string; // like K-118
  orderId: string;
  type: TKotType; // new, additional, cancel
  lane: TKotLane; // new, cooking, ready, picked_up
  station: { id: string; name: string };
  label: string; // "Table 6", "Token 26"
  orderType: TOrderType;
  guests: number | null;
  payFirst: boolean;
  createdBy: string; // captain or cashier name
  lines: {
    id: string;
    name: string;
    quantity: number;
    note: string | null;
    addons: string[];
    isDone: boolean;
  }[];
  createdAt: string;
  startedAt: string | null;
  readyAt: string | null;
  pickedUpAt: string | null;
  isLate: boolean;
  orderAllReady: boolean; // every KOT of this order is ready (token screen, food ready)
}
```

## Data

| Table                       | Reads or writes | What changes                                                                                                   |
| --------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------- |
| Kot, KotLine                | writes          | One KOT per station, lines with the waiting quantity                                                           |
| OrderLine, OrderLineCancel  | writes          | `sentQuantity`; on cancel `cancelledQuantity` goes up and one OrderLineCancel row (quantity, reason, who, KOT) |
| NumberSequence              | writes          | `kot` series (restarts per setting: every day, each shift or never)                                            |
| MenuItem, Station           | reads           | The station each dish goes to                                                                                  |
| DiningTable                 | writes          | Status eating                                                                                                  |
| AuditLog, Event, SyncOutbox | writes          | One each                                                                                                       |

## Live events

| Event               | Sent when              | Screens that update                                                                           |
| ------------------- | ---------------------- | --------------------------------------------------------------------------------------------- |
| `kot.created`       | Each KOT is made       | Kitchen New lane (with sound if on), token screen, pop-up "Imran K sent KOT 118 for table T6" |
| `bill.item_changed` | Sent quantities change | The bill (not-sent marks clear)                                                               |
| `table.status`      | The table turns eating | Tables, captain phones                                                                        |

## Permissions

`bill.edit` to send and to cancel a sent dish.

## Rules and edge cases

- **Only the waiting part is sent:** a line with quantity 3 and sentQuantity 1
  sends 2 on an Additional KOT.
- **Station:** from the dish's `stationId`. A dish with no station goes to the
  branch's first station (this spec's proposal).
- **Combos:** a combo's fixed parts and picked options each go to their own
  dish's station.
- **KOT numbers** are short ("K-118") and restart per the numbering setting;
  they need not be unique for ever, only within their period.
- **Printer down:** the KOT is still saved and shows on the kitchen screen;
  printing goes to the backup printer and the counter gets an alert (see
  [Printing](everyday-printing.md)).
- **Resend:** a repeated `requestId` answers the saved result. The route wraps
  the send in `runOnce` (`lib/clientRequests.ts`), which keeps the id and the
  answer in `ClientRequest`; the same id for another change is 409
  `request.id_reused`.
- **Cancelling a dish that is already cooking:** allowed, with a reason; the
  Cancelled KOT tells the station to stop. If it was already cooked, stock
  treats it as wastage when the order is billed or cancelled.

## Done when

- [ ] Dishes for two stations make two KOTs with their own numbers.
- [ ] A second send makes Additional KOTs with only the new quantities.
- [ ] Nothing waiting gives 409 `order.nothing_to_send`.
- [ ] Cancelling a sent dish needs a reason and makes a Cancelled KOT.
- [ ] Two partial cancels of one line keep both quantities and both reasons,
      and billing counts `quantity - cancelledQuantity`.
- [ ] KOT numbers restart as the setting says and never repeat within it.
- [ ] A repeated `requestId` makes no second KOT.
- [ ] `kot.created` reaches the kitchen screen; a printer failure does not
      stop the save.

## Open questions

- **New columns:** `OrderLine.cancelledQuantity` and an `OrderLineCancel`
  table (line, quantity, reason, staff, KOT) are not in the data model; this
  spec needs them so partial cancels, cancels by person and wastage are
  right.
- **A dish with no station:** first station of the branch, or refuse to save
  the dish without one (see [Menu](menu-items-and-categories.md))?
- **Cancelling a sent dish:** does it need a manager PIN? (Also asked in
  [Bill changes](billing-bill-changes.md).)
