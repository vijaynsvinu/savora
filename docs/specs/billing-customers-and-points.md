# Customers and points

| Key        | Value                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------- |
| Module     | Billing (feature plan, Module 1, item 15)                                                |
| Build plan | 4.4, 4.7 `feature/customer-points`                                                       |
| Screens    | Counter `f-bill` ("Add customer phone for points and a WhatsApp bill" in the bill panel) |
| Depends on | [New bill](billing-new-bill.md), [Payment](billing-payment.md)                           |
| Status     | Built, server only (4.4, 4.7). Reversing a cancelled bill: 4.8                           |

## What it does

The cashier can add a customer's phone number to a bill. The bill then shows
the customer's name, which visit this is, their points balance and their
usual dish. When the bill is paid, the visit is counted and points are
earned. The same phone is what the [WhatsApp bill](billing-whatsapp-bill.md)
goes to.

## User flow

```mermaid
flowchart TD
  s1[["Bill panel (f-bill)"]] --> a1["Add customer phone for points and a WhatsApp bill"]
  a1 --> a2["Type the 10-digit phone"]
  a2 --> d1{"Phone valid?"}
  d1 -->|No| e1["App: Asks for a 10-digit mobile number"]
  e1 --> a2
  d1 -->|Yes| d2{"Known customer?"}
  d2 -->|Yes| k1["App: Name, 6th visit, 120 points, usually Masala dosa"]
  d2 -->|No| k2["Type a name (optional), Save"]
  k1 --> d0{"Bill still open?"}
  k2 --> d0
  d0 -->|No| e2["App: This bill is already closed"]
  d0 -->|Yes| k3["App: Customer line stays on the bill on every device"]
  k3 --> d3{"Remove?"}
  d3 -->|Yes| d5{"A delivery?"}
  d5 -->|Yes| e3["App: A delivery keeps its phone. Change it instead"]
  d5 -->|No| k4(["App: Customer taken off"])
  d3 -->|No| u1{"Use points?"}
  u1 -->|Yes| u2{"Rule on, enough points and bill large enough?"}
  u2 -->|No| e5["App: Says why, nothing changes"]
  u2 -->|Yes| u3["App: Points come off the bill, can be taken off again"]
  e5 --> pay
  u3 --> pay
  u1 -->|No| pay[["Take payment (f-pay)"]]
  pay --> d4{"Points rule on?"}
  d4 -->|Yes| p1["App: Visit counted, points earned"]
  d4 -->|No| p2["App: Visit counted only"]
  p1 --> e4(["WhatsApp bill can go to this phone"])
  p2 --> e4
```

1. In the bill panel, tap **Add customer phone for points and a WhatsApp
   bill**.
2. Type the 10-digit phone number. If the customer is known, their name,
   "6th visit", "120 points" and "usually Masala dosa" show at once. If not,
   type a name (optional) and save.
3. The customer line stays on the bill; **Remove** takes it off.
4. On payment, points are earned and the visit count goes up.
5. With enough points, **Use points** takes them off the bill: all of them, or
   only as many as the bill needs. They can be taken off again until payment.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  participant UI as Counter (f-bill)
  participant API as /api/v1/customers and /orders/:orderId/customer
  participant SVC as customers.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Other screens with this bill
  P->>UI: Types 98xxxxxx10
  UI->>API: GET /customers/lookup?phone=98xxxxxx10
  API->>SVC: lookupCustomer(phone)
  SVC->>DB: Customer by phone, last 10 paid bills for the usual dish
  SVC-->>UI: ICustomerCard or null
  P->>UI: Save (name Arjun K for a new customer)
  UI->>API: PUT /orders/:orderId/customer (phone, name)
  API->>SVC: setOrderCustomer(staff, orderId, body)
  SVC->>DB: Begin one transaction and read the bill
  alt Billed or cancelled
    SVC-->>UI: 409 order.closed
  else This customer is on the bill already (a resend)
    SVC-->>UI: 200 IOrder, nothing written
  else
    SVC->>DB: Customer created if new, Order customer fields, AuditLog, Event, commit
    SVC-->>UI: IOrder with customer
    SVC-)RT: After commit: bill.updated (no phone or name)
    RT-)O: They read the bill again and show the customer line
  end
  Note over SVC,DB: A delivery bill makes its customer in POST /orders. Payment (4.7) counts the visit and the points in its own transaction
  P->>UI: Use points
  UI->>API: PUT /orders/:orderId/points (no body)
  API->>SVC: usePoints(staff, orderId)
  alt No customer, rule off or too few points
    SVC-->>UI: 409 order.no_customer, points.off or points.too_few
  else
    SVC->>DB: Order keeps the balance and point value, AuditLog, Event
    SVC-->>UI: IOrder with totals.pointsUsed
  end
  Note over SVC,DB: On payment, in its transaction: points used are taken off (409 points.too_few if spent elsewhere), one visit, points earned
```

## API

| Method | Path                            | Permission        | Body                         | Answer                             |
| ------ | ------------------------------- | ----------------- | ---------------------------- | ---------------------------------- |
| GET    | `/customers/lookup?phone=`      | `customer.manage` | none                         | `ICustomerCard \| null`            |
| PUT    | `/orders/:orderId/customer`     | `customer.manage` | `setOrderCustomerBodySchema` | `IOrder`                           |
| DELETE | `/orders/:orderId/customer`     | `customer.manage` | none                         | `IOrder`                           |
| PUT    | `/orders/:orderId/points`       | `customer.manage` | none                         | `IOrder`                           |
| DELETE | `/orders/:orderId/points`       | `customer.manage` | none                         | `IOrder`                           |
| GET    | `/customers/:customerId/points` | `customer.manage` | none                         | `ICustomerPointsRow[]` (newest 50) |

```ts
setOrderCustomerBodySchema = z.strictObject({
  phone: phoneSchema, // Indian mobile number
  name: z.string().trim().max(80).optional(),
});

interface ICustomerCard {
  id: string;
  phone: string;
  name: string | null;
  visitCount: number; // paid visits, so this one is the next: "6th visit"
  pointsBalance: number;
  usualDish: string | null; // the dish (any size) on most of their last 10 paid bills
  lastVisitAt: string | null;
}

// On a bill: IOrder.customer
type TOrderCustomer = {
  id: string | null; // none on a delivery opened before 4.4
  name: string | null;
  phone: string;
} | null;
```

## Data

| Table            | Reads or writes | What changes                                                                          |
| ---------------- | --------------- | ------------------------------------------------------------------------------------- |
| Customer         | reads, writes   | New customer (with `phoneLast4` for search); on payment visits, points and last visit |
| CustomerPoints   | writes (4.7)    | One row per earning (plus) or use (minus), with the bill id                           |
| Order            | writes          | `customerId`, `customerName`, `customerPhone`                                         |
| Order, OrderLine | reads           | The usual dish                                                                        |
| Setting          | reads (4.7)     | `customer.points` rules                                                               |
| AuditLog, Event  | writes          | One each, with ids only                                                               |

## Live events

| Event                | Sent when                      | Screens that update          |
| -------------------- | ------------------------------ | ---------------------------- |
| `bill.updated` (new) | A customer is added or removed | The bill wherever it is open |

Points earned on payment are in the `IBill` answer (`pointsEarned`); using or
removing points sends `bill.updated`.

## Permissions

`customer.manage` to look up, add and remove, and to see the customer on a
bill or table. A delivery's name, phone and address also show to
`bill.create`, which opens the bill. Opening a delivery needs no
`customer.manage`.

## Rules and edge cases

- **Phone is the key:** one Customer per phone number, shared by every
  branch (Customer has no `branchId`).
- **Names:** optional. A typed name fills an empty one on the Customer and
  never replaces a saved one. The bill keeps its own name while the phone is
  the same, and a delivery keeps it when its phone is corrected.
- **Delivery:** the phone typed in New bill makes the customer. It can be
  changed, not removed.
- **Privacy:** the phone number is shown in full only on the bill it belongs
  to; lists and reports show the last 4 digits. Events and audit rows carry
  the customer's id only, and request logs leave out the query.
- **Points rule** (off until the owner turns it on): 1 point per ₹100 of the
  total with GST, rounded down; 1 point is ₹1 off, as a discount, from 50
  points.
- **Using points:** all the balance, or only what the bill needs, in whole
  points, after any discount and before GST. They do not count towards a
  discount limit and need no PIN. The minimum is checked when **Use points** is
  tapped. A change of customer takes them off (decision 200).
- **Other running bills:** when points are spent, the customer's other open
  bills drop to what is left, or lose their points, and send `bill.updated`.
- **Who sets the rule:** only the owner (`role.manage`), as points are money
  off with no limit.
- **Points are a ledger:** `pointsBalance` is a cached total of
  `CustomerPoints` rows and can be rebuilt from them.
- **Cancelled bill:** the points it earned (and any it used) are reversed by
  a new `CustomerPoints` row (see [Bill changes](billing-bill-changes.md)).
- **No earning rule on:** no points are earned and the points line is hidden;
  visits still count.

## Left for later

Reversing a cancelled bill's points (4.8).

## Done when

- [x] Lookup by phone returns the card with visits, balance and usual dish.
- [x] A new phone creates one Customer; the same phone twice never makes two.
- [x] A wrong phone format gives 400.
- [x] Payment adds one visit and the points rows, and the balance equals the
      sum of the rows.
- [ ] A cancelled bill reverses its points. (4.8)
- [x] With no points rule, no points rows are written.
- [x] Used points come off before GST, stay out of the discount limits and are
      spent only once.

## Open questions

None. Answered by Vijay on Dec 28, 2026 (decision 193): the points rule above,
and the name is optional.
