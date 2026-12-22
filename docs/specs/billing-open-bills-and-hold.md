# Open bills, hold and resume

| Key        | Value                                                   |
| ---------- | ------------------------------------------------------- |
| Module     | Billing (feature plan, Module 1, items 2 and 8)         |
| Build plan | 4.2 `feature/orders-open-hold`                          |
| Screens    | Counter `f-bill` (open bills strip), phone `bill-phone` |
| Depends on | [New bill](billing-new-bill.md)                         |
| Status     | Not built                                               |

## What it does

Every running table, token, parcel and delivery bill sits in a strip along
the top of the counter with its amount, and one tap switches between them. A
bill can be parked with **Hold** while the cashier serves the next customer;
it stays in the strip, marked Held, until someone resumes it.

## User flow

```mermaid
flowchart TD
  s1[["Billing, counter (f-bill)"]] --> a1["App: Open bills strip, newest first, with amounts and Held marks"]
  a1 --> a2["Tap a chip"]
  a2 --> a3["App: That bill opens in the bill panel"]
  a3 --> d1{"Hold it?"}
  d1 -->|Yes| h1["Tap Hold"]
  h1 --> h2["App: Marked Held on every device, the panel opens a new New bill"]
  d1 -->|No| a4["Keep working on it"]
  h2 --> r1["Later: tap the Held chip, then Unhold"]
  r1 --> a3
  a3 --> d2{"Changed on another device?"}
  d2 -->|Dishes added| u1["App: Lines and totals update in place"]
  d2 -->|Paid elsewhere| u2["App: Locks the panel: This bill was paid on Counter 2, the chip leaves"]
  a3 --> d3{"Send to kitchen or pay while held?"}
  d3 -->|Yes| u3["App: Refused, Unhold first"]
```

1. The counter opens on the open bills strip, newest on the left. Each chip
   shows the table or token, the amount and a Held mark when held.
2. Tap a chip: that bill opens in the bill panel.
3. Tap **Hold** (in the row above the totals): the bill is marked Held, and
   the panel opens a new empty New bill choice.
4. Tap a Held chip, then **Unhold**: it is open again.
5. When anyone on another device changes a bill, its chip and the panel (if
   open there) update in place.

## Data flow

### Load and keep the strip live

```mermaid
sequenceDiagram
  autonumber
  participant UI as Counter (f-bill)
  participant API as GET /api/v1/orders?status=open,held
  participant SVC as orders.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  UI->>API: On open, and after a catch-up with hasMore
  API->>SVC: listOpenOrders(staff)
  SVC->>DB: Orders of the branch with status open or held, not deleted
  SVC-->>UI: IOrderSummary[] with totals
  RT-)UI: bill.created, bill.item_added, bill.item_changed, bill.updated
  UI->>UI: Replace or add the chip by order id
  RT-)UI: payment.taken, bill.cancelled
  UI->>UI: Remove the chip, lock the panel if that bill is open
```

### Hold and resume

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  participant UI as Counter (f-bill)
  participant API as POST /api/v1/orders/:orderId/hold
  participant SVC as orders.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Other counters and phones
  P->>UI: Taps Hold
  UI->>API: no body
  API->>SVC: holdOrder(staff, orderId)
  SVC->>DB: Read Order
  alt Status is not open
    SVC-->>UI: 409 order.not_open
  end
  SVC->>DB: Transaction: Order.status = held, AuditLog, Event
  SVC-->>UI: 200 IOrder
  SVC-)RT: After commit: bill.updated
  RT-)O: The chip shows Held
```

`POST /orders/:orderId/resume` does the reverse (held to open).

## API

| Method | Path                       | Permission    | Body | Answer            |
| ------ | -------------------------- | ------------- | ---- | ----------------- |
| GET    | `/orders?status=open,held` | `bill.create` | none | `IOrderSummary[]` |
| POST   | `/orders/:orderId/hold`    | `bill.edit`   | none | `IOrder`          |
| POST   | `/orders/:orderId/resume`  | `bill.edit`   | none | `IOrder`          |

```ts
interface IOrderSummary {
  id: string;
  orderType: TOrderType;
  status: 'open' | 'held';
  label: string; // "Table T4", "Token 26", "Delivery, Ravi"
  totalPaise: number;
  itemCount: number;
  unsentCount: number;
  createdAt: string;
  updatedAt: string;
}
```

## Data

| Table                       | Reads or writes | What changes                |
| --------------------------- | --------------- | --------------------------- |
| Order                       | reads, writes   | `status` open and held      |
| AuditLog, Event, SyncOutbox | writes          | One each per hold or resume |

## Live events

| Event                | Sent when                                                                       | Screens that update                           |
| -------------------- | ------------------------------------------------------------------------------- | --------------------------------------------- |
| `bill.updated` (new) | A bill's header changes: hold, resume, discount, customer, guests or order type | Open bills strip, the bill panel, owner today |

The strip also listens to the events in [New bill](billing-new-bill.md),
[Payment](billing-payment.md) and [Bill changes](billing-bill-changes.md).

## Permissions

`bill.create` to see the strip, `bill.edit` to hold and resume.

## Rules and edge cases

- **What is in the strip:** orders with status `open` or `held` in this
  branch, whatever shift they started in. A held bill never drops off by
  itself.
- **Order:** newest first. A chip does not jump when its bill changes, so the
  cashier's eye is not lost.
- **A held bill can still change:** a captain may add to a held table bill;
  the hold is only a mark for the counter. Sending to the kitchen and paying
  are refused while held (409 `order.held`) until it is resumed.
- **Two counters:** both see the same strip. The server applies changes in
  arrival order; a counter whose open bill is paid elsewhere shows "This bill
  was paid on Counter 2" and locks the panel.
- **Offline counter:** the strip keeps its last state and shows Offline. On
  reconnect it asks `events.since`; if `hasMore` is true it reloads the list.
- **Day close** refuses while bills are open or held (see
  [Day close](billing-shift-and-day-close.md)).

## Done when

- [ ] The list holds only open and held orders of the caller's branch.
- [ ] Hold and resume change the status, write an AuditLog row and send
      `bill.updated`.
- [ ] Holding a held or billed order gives 409.
- [ ] Sending to the kitchen or paying a held order gives 409 `order.held`.
- [ ] A second device sees the chip change within a second.
- [ ] A paid order disappears from the strip on every device.

## Open questions

- **Can a captain add to a held bill?** This spec says yes (hold is a counter
  mark only). Confirm.
- **Should a held bill show who held it and when** on the chip? The
  prototype shows only "Held".
