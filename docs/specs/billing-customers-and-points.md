# Customers and points

| Key        | Value                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------- |
| Module     | Billing (feature plan, Module 1, item 15)                                                |
| Build plan | 4.4 `feature/customers-and-points`                                                       |
| Screens    | Counter `f-bill` ("Add customer phone for points and a WhatsApp bill" in the bill panel) |
| Depends on | [New bill](billing-new-bill.md), [Payment](billing-payment.md)                           |
| Status     | Not built                                                                                |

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
  k1 --> k3["App: Customer line stays on the bill on every device"]
  k2 --> k3
  k3 --> d3{"Remove?"}
  d3 -->|Yes| k4(["App: Customer taken off"])
  d3 -->|No| pay[["Take payment (f-pay)"]]
  pay --> d4{"Points rule set?"}
  d4 -->|Yes| p1["App: Visit counted, points earned"]
  d4 -->|No| p2["App: Visit counted only"]
  p1 --> e2(["WhatsApp bill can go to this phone"])
  p2 --> e2
```

1. In the bill panel, tap **Add customer phone for points and a WhatsApp
   bill**.
2. Type the 10-digit phone number. If the customer is known, their name,
   "6th visit", "120 points" and "usually Masala dosa" show at once. If not,
   type a name (optional) and save.
3. The customer line stays on the bill; **Remove** takes it off.
4. On payment, points are earned and the visit count goes up.
5. If points can be used, a **Use points** option shows in payment (see open
   questions).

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
  API->>SVC: lookupCustomer(staff, phone)
  SVC->>DB: Customer by phone, last bills for the usual dish
  SVC-->>UI: ICustomerCard or null
  P->>UI: Save (name Arjun K for a new customer)
  UI->>API: PUT /orders/:orderId/customer (phone, name)
  API->>SVC: setOrderCustomer(staff, orderId, body)
  SVC->>DB: Transaction: Customer created if new, Order.customerId, customerName, customerPhone, AuditLog, Event
  SVC-->>UI: IOrder with customer
  SVC-)RT: After commit: bill.updated
  RT-)O: The customer line shows on the bill
  Note over SVC,DB: On payment, inside the payment transaction: Customer.visitCount + 1, lastVisitAt, CustomerPoints row (+ points earned), pointsBalance
```

## API

| Method | Path                            | Permission        | Body                         | Answer                  |
| ------ | ------------------------------- | ----------------- | ---------------------------- | ----------------------- |
| GET    | `/customers/lookup?phone=`      | `customer.manage` | none                         | `ICustomerCard \| null` |
| PUT    | `/orders/:orderId/customer`     | `customer.manage` | `setOrderCustomerBodySchema` | `IOrder`                |
| DELETE | `/orders/:orderId/customer`     | `customer.manage` | none                         | `IOrder`                |
| GET    | `/customers/:customerId/points` | `customer.manage` | none                         | `ICustomerPointsRow[]`  |

```ts
setOrderCustomerBodySchema = z.object({
  phone: z.string().regex(/^[6-9]\d{9}$/), // Indian mobile number
  name: z.string().trim().max(80).optional(),
});

interface ICustomerCard {
  id: string;
  phone: string;
  name: string | null;
  visitCount: number; // shown as the next visit: "6th visit"
  pointsBalance: number;
  usualDish: string | null; // the dish on most of their last 10 bills
  lastVisitAt: string | null;
}

type IOrderCustomer = ICustomerCard;
```

## Data

| Table                       | Reads or writes | What changes                                                                                         |
| --------------------------- | --------------- | ---------------------------------------------------------------------------------------------------- |
| Customer                    | reads, writes   | New customer (with `phoneLast4` for search); on payment `visitCount`, `lastVisitAt`, `pointsBalance` |
| CustomerPoints              | writes          | One row per earning (plus) or use (minus), with the bill id                                          |
| Order                       | writes          | `customerId`, `customerName`, `customerPhone`                                                        |
| Bill, OrderLine             | reads           | The usual dish                                                                                       |
| Setting                     | reads           | `customer.points` rules                                                                              |
| AuditLog, Event, SyncOutbox | writes          | One each                                                                                             |

## Live events

| Event                | Sent when                      | Screens that update          |
| -------------------- | ------------------------------ | ---------------------------- |
| `bill.updated` (new) | A customer is added or removed | The bill wherever it is open |

Points earned on payment travel inside `payment.taken`.

## Permissions

`customer.manage`. Without it the customer line is hidden.

## Rules and edge cases

- **Phone is the key:** one Customer per phone number, shared by every
  branch (Customer has no `branchId`).
- **Privacy:** the phone number is shown in full only on the bill it belongs
  to; lists and reports show the last 4 digits.
- **Points are a ledger:** `pointsBalance` is a cached total of
  `CustomerPoints` rows and can be rebuilt from them.
- **Cancelled bill:** the points it earned (and any it used) are reversed by
  a new `CustomerPoints` row (see [Bill changes](billing-bill-changes.md)).
- **No earning rule set:** until the `customer.points` setting holds a rule,
  no points are earned and the points line is hidden; visits still count.
- **Delivery orders** use the phone typed in New bill as the customer.

## Done when

- [ ] Lookup by phone returns the card with the next visit number, balance and
      usual dish.
- [ ] A new phone creates one Customer; the same phone twice never makes two.
- [ ] A wrong phone format gives 400.
- [ ] Payment adds one visit and one points row, and the balance equals the
      sum of the rows.
- [ ] A cancelled bill reverses its points.
- [ ] With no points rule, no points rows are written.

## Open questions

- **How customers earn and use points** (this is the open item from the plan):
  for example, 1 point per ₹100 spent, and 1 point worth ₹1 off, used from a
  set balance. The `customer.points` setting holds whatever is chosen.
- **Using points:** is it a discount line, a payment method, or not in V1?
- **Does a points earning count on the GST total or the amount before tax?**
- **Is the customer's name required** for a new phone?
