# Cancel or change a bill

| Key        | Value                                                                                                                                  |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Billing (feature plan, Module 1, item 9); Staff item 10 (activity log)                                                                 |
| Build plan | 4.8 `feature/bill-changes`                                                                                                             |
| Screens    | Bills today `bill-today` (Cancel, Cancel and copy), counter `f-bill` (Cancel bill), manager PIN card in `common-states`                |
| Depends on | [Payment](billing-payment.md), [Sign in](everyday-sign-in.md) (PIN check), [Recipes and deduction](inventory-recipes-and-deduction.md) |
| Status     | Built                                                                                                                                  |

## What it does

A paid bill is never edited or deleted. When it is wrong, a manager cancels
it with their PIN and a reason; it keeps its number, prints and reports as
cancelled, and its stock and points are put back. "Cancel and copy" opens a
new bill with the same dishes, so the cashier fixes it and takes payment
again. An open (unpaid) bill can also be cancelled with a reason. Everything
lands in the audit log.

## User flow

```mermaid
flowchart TD
  s1[["Bills today (bill-today)"]] --> a1["Open a paid bill"]
  a1 --> d1{"Cancel, or Cancel and copy?"}
  d1 --> a2["Pick a reason, add a note"]
  a2 --> d2{"Cashier has bill.cancel?"}
  d2 -->|No| m1["Manager picks name, types PIN"]
  m1 --> d3{"PIN right and manager allowed?"}
  d3 -->|No| m2["App: Refused, tries left before the lock"]
  m2 --> m1
  d3 -->|Yes| c1
  d2 -->|Yes| c1["App: Bill marked Cancelled, keeps its number, points put back (stock with 7.3), audit row"]
  c1 --> d4{"Copy?"}
  d4 -->|Yes| c2["App: New open bill with the same dishes, not sent to the kitchen again"]
  c2 --> c3["Fix it and take payment again"]
  d4 -->|No| c4(["Done: reports and cash book leave the bill out"])
  c3 --> c4
  o1[["Bill panel, an open bill (f-bill)"]] --> o2["Cancel bill, reason"]
  o2 --> o3["App: table free (Cancelled KOT and wastage with 5.1)"]
```

1. In **Bills today**, open the bill and tap **Cancel** or **Cancel and
   copy**.
2. Pick a reason from the owner's list (billing rules); "Other" needs a note.
3. If the cashier lacks `bill.cancel`, the card "Cancelling a bill needs a
   manager" shows a PIN pad; a manager picks their name and types their PIN.
4. The bill shows **Cancelled** everywhere. With Cancel and copy, a new open
   bill opens in billing with the same lines, not sent to the kitchen again.
5. For an open bill, **Cancel bill** in the bill panel does the same (dishes
   already cooked are recorded as wastage).

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  actor M as Manager
  participant UI as Bills today (bill-today)
  participant API as POST /api/v1/bills/:billId/cancel
  participant SVC as billChanges.service
  participant AUTH as lib/auth (PIN check)
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Every other device
  P->>UI: Cancel and copy, reason Wrong item entered
  UI->>M: Manager PIN pad (cashier lacks bill.cancel)
  M->>UI: Name and PIN
  UI->>API: cancelBillBodySchema (requestId, reason, note, copy, approverStaffId, approverPin, newOrderId)
  API->>SVC: cancelBill(staff, billId, body)
  SVC->>AUTH: verifyStaffPin, approver must hold bill.cancel
  alt Wrong PIN or no permission
    SVC-->>UI: 401 auth.invalid_pin or 403 auth.forbidden
  else Already cancelled
    SVC-->>UI: 409 bill.already_cancelled
  end
  SVC->>DB: Transaction: Bill.status cancelled + reason, reverse StockMovement rows (with 7.3), reverse CustomerPoints, Shift.expectedCash down by the cash paid, AuditLog (before and after)
  opt copy is true
    SVC->>DB: New Order (newOrderId) with copied lines, sentQuantity = quantity
  end
  SVC->>DB: Event rows
  SVC-->>UI: 200 cancelled IBill and the new IOrder
  SVC-)RT: After commit: bill.cancelled, bill.created
  RT-)O: Bills today shows Cancelled, reports and cash book drop it, the copy shows in open bills
```

Cancelling an open order (`POST /orders/:orderId/cancel`) follows the same
path without the bill: the order turns `cancelled`, a "Cancelled" KOT goes to
each station that had its dishes, cooked dishes become wastage, and the table
turns free.

## API

| Method | Path                      | Permission                                           | Body                    | Answer                                  |
| ------ | ------------------------- | ---------------------------------------------------- | ----------------------- | --------------------------------------- |
| POST   | `/bills/:billId/cancel`   | `bill.edit`, then `bill.cancel` (caller or approver) | `cancelBillBodySchema`  | `{ bill: IBill, copy: IOrder \| null }` |
| POST   | `/orders/:orderId/cancel` | `bill.edit`, then `bill.cancel` (caller or approver) | `cancelOrderBodySchema` | `IOrder`                                |

The route needs only `bill.edit`, so a cashier can start the action. The
service checks `bill.cancel` on the caller, or, when the caller lacks it, on
the manager whose PIN comes in the body. The route never uses
`requirePermission('bill.cancel')`, because that would refuse the cashier
before the manager could approve.

```ts
cancelOrderBodySchema = z.strictObject({
  requestId: z.uuid(), // made on the device: a resend cancels once
  reason: z.string().max(60), // one of billing.rules.cancelReasons
  note: z.string().max(200).optional(), // required when reason is Other
  approverStaffId: z.uuid().optional(), // when the caller lacks bill.cancel
  approverPin: z.string().regex(PIN_PATTERN).optional(),
});

cancelBillBodySchema = cancelOrderBodySchema and {
  copy: z.boolean(),
  newOrderId: z.uuid().optional(), // made on the device; required with copy
};
```

Errors: 403 `cancel.needs_approval` (no manager sent), 400
`cancel.reason_unknown`, 409 `bill.already_cancelled`, 409 `shift.not_open`
(copy with no open shift; nothing is cancelled).

## Data

| Table                       | Reads or writes | What changes                                                          |
| --------------------------- | --------------- | --------------------------------------------------------------------- |
| Bill                        | writes          | `status` cancelled, `cancelReason`; number and totals untouched       |
| Order, OrderLine            | writes          | Open order: `cancelled`; copy: a new order with copied lines          |
| Kot, KotLine                | writes          | "Cancelled" KOTs for an open order's sent dishes                      |
| StockMovement, StockBalance | writes          | Opposite `sale` movements; cooked dishes as `wastage`                 |
| Customer, CustomerPoints    | writes          | Points earned by the bill taken back, visit count down                |
| Shift                       | writes          | `expectedCashPaise` down by the cash paid (only if the shift is open) |
| DiningTable                 | writes          | Freed when an open table order is cancelled                           |
| AuditLog                    | writes          | Action, reason, approver, before and after                            |
| Event, SyncOutbox           | writes          | One each                                                              |

## Live events

| Event                  | Sent when                              | Screens that update                                                 |
| ---------------------- | -------------------------------------- | ------------------------------------------------------------------- |
| `bill.cancelled` (new) | A paid bill or open order is cancelled | Bills today, open bills, owner today, cash book, day close, reports |
| `bill.created`         | Cancel and copy makes the new order    | Open bills strip, the counter that asked                            |
| `kot.created`          | A Cancelled KOT is made                | Kitchen lanes (the ticket shows Cancelled)                          |
| `table.status`         | A table is freed                       | Tables, captain phones                                              |

## Permissions

`bill.edit` to start (the route). `bill.cancel`, held by the caller or by the
manager who types their PIN, checked in the service.

## Rules and edge cases

- **Never edit, never delete.** The cancelled bill keeps its number, totals
  and payments, so GST numbers stay unique and in order.
- **Reports:** cancelled bills count in no sales, GST or cash total, and are
  listed in "discounts and cancels by person".
- **Money** is always given back the way it came (cash leaves the open
  shift's drawer). The copy is paid again in the normal way.
- **Copy:** same dishes, prices and tax settings, marked as sent; no
  discounts or points. A table bill whose table is taken or removed, or when
  tables are turned off, is copied as a parcel with a new token. Copying also
  needs `bill.create`.
- **Not built yet:** Cancelled KOTs, wastage and taking a sent dish off a copy
  come with the kitchen (5.1); stock reversal with 7.3; reports with 9.x.
- **A bill from an earlier, closed shift** can be cancelled, but its shift's
  numbers are not changed; the cash given back goes against the current
  shift.
- **Stock:** the sale movements are reversed. For a cancelled open order,
  dishes whose KOT was already marked cooking or ready become wastage with
  the reason "Cancelled after cooking".
- **Late-night cancels** after day close are still allowed and audited.

## Done when

- [ ] A paid bill cancels with a manager PIN and keeps its number.
- [ ] A wrong PIN gives 401 and counts toward that manager's lock.
- [ ] An approver without `bill.cancel` gives 403.
- [ ] A cashier without `bill.cancel` can cancel with a manager's PIN (the
      route does not refuse them).
- [ ] Cancelling twice gives 409 `bill.already_cancelled`.
- [ ] Stock movements and points are reversed exactly.
- [ ] Cancel and copy makes a new open order with the same lines and no new
      KOT.
- [ ] Cancelling an open order sends Cancelled KOTs and frees the table.
- [ ] Every cancel writes one AuditLog row with reason, approver, before and
      after.
- [ ] Sales and GST reports leave cancelled bills out.

## Open questions

None. Answered in decision 201; a sent dish is taken off with a manager PIN
when `billing.rules.sentDishCancelNeedsApproval` is on (built in 5.1).
