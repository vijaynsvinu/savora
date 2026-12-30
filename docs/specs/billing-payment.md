# Take payment

| Key        | Value                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------- |
| Module     | Billing (feature plan, Module 1, item 7)                                                             |
| Build plan | 4.7 `feature/payments`                                                                               |
| Screens    | Take payment `f-pay` (opens inside billing), split dialog in `bill-dialogs`, phone `bill-sheet`      |
| Depends on | [Bill, GST and numbering](billing-bill-and-tax.md), [Start of shift](billing-shift-and-day-close.md) |
| Status     | Paying is built (4.7). Visits and points, pay-first KOT, stock, printing and WhatsApp not built      |

## What it does

Payment happens inside billing, not on a separate page. The cashier picks UPI,
cash, card or a split of cash and UPI. Cash shows the change. On success the
bill is issued with its number, printed, optionally sent on WhatsApp, the
table turns free, a pay-first token goes to the kitchen, and every screen
sees the bill close at once.

## User flow

Starts from BUILD-NOTES "Flow: New bill and payment", second half, with the branches it leaves out.

```mermaid
flowchart TD
  n13[["Take payment, inside billing (f-pay)"]]
  c1{"Counter online?"}
  n13 --> c1
  c2["App: Pay is disabled and says why: payment needs the main computer"]
  c1 -->|No| c2
  n14["Pick UPI, cash, card or split. Cash shows the change."]
  c1 -->|Yes| n14
  w1["Print, WhatsApp, or both"]
  n14 --> w1
  w2["Done"]
  w1 --> w2
  d1{"Server checks"}
  w2 --> d1
  e1["App: Paid on another counter, panel locks"]
  d1 -->|Already paid| e1
  e2["App: Total changed a moment ago, shows the new total"]
  d1 -->|Total differs| e2
  e2 --> n14
  e3["App: Amounts do not add up"]
  d1 -->|Sum wrong| e3
  e3 --> n14
  n15["App: Bill numbered, payments saved, table free, pay-first token sent to the kitchen"]
  d1 -->|All good| n15
  pr{"Printer answers?"}
  n15 --> pr
  pr1["App: Backup printer or alert, payment stays saved"]
  pr -->|No| pr1
  wa["App: Opens WhatsApp if asked"]
  pr -->|Yes| wa
  pr1 --> wa
  n16(["Table is free again, today's sales go up, the next bill opens"])
  wa --> n16
```

1. On an open bill, tap the pay button (the total is on it).
2. The payment panel opens over the bill: pick **UPI** (shows the QR code with
   the amount), **Cash** (type or tap the amount given; the change shows),
   **Card** (type the last digits or reference if wanted), or **Split** (type
   the cash part; the rest goes to UPI).
3. Choose whether to print, send on WhatsApp, or both (WhatsApp needs a
   customer phone, see [Customers](billing-customers-and-points.md)).
4. Tap **Done**. The bill prints, the panel opens the next New bill, and the
   paid bill leaves the open bills strip on every device.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  participant UI as Take payment (f-pay)
  participant API as POST /api/v1/orders/:orderId/pay
  participant SVC as payments.service
  participant BILL as bills.service
  participant DB as SQLite (Prisma)
  participant PR as lib/printing
  participant RT as Socket.IO
  participant O as Every other device
  P->>UI: Cash, given 500 for a 420 bill, Done
  UI->>API: payOrderBodySchema (payments, print, sendWhatsApp, expectedTotalPaise)
  API->>SVC: payOrder(staff, orderId, body)
  SVC->>DB: Begin one transaction (every step below is inside it)
  SVC->>DB: First: is this paymentId already used? (runOnce) Then the order in this branch, and the open Shift
  alt paymentId already used (a resend after a lost reply)
    SVC-->>UI: 200 the saved IBill, nothing new written
  else A bill exists (paid on another counter)
    SVC-->>UI: 409 order.closed with who paid and where, rolled back
  else No open shift
    SVC-->>UI: 409 shift.not_open, rolled back
  end
  SVC->>BILL: issueBill(tx, staff, orderId), which sets the order to billed
  alt Cancelled, held or empty order, dishes not sent (except pay first), or no FSSAI number
    BILL-->>UI: 409, rolled back
  else Payments do not add up, or expectedTotalPaise differs
    SVC-->>UI: 409 payment.amount_mismatch with the total, rolled back (bill number not used)
  else All good
    SVC->>DB: Payment rows, Shift.expectedCash, Bill.paidOnDevice, table free, AuditLog, Events (token KOT if pay first: 5.1)
    DB-->>SVC: Committed
    SVC-->>UI: 201 IBill with changePaise on the cash payment
  end
  SVC-)PR: After commit: print the bill (and the token KOT)
  SVC-)RT: After commit: payment.taken, table.status, kot.created
  RT-)O: Bill locks and leaves open bills, table turns free, owner today and cash book go up, kitchen gets the token
```

## API

| Method | Path                   | Permission     | Body                 | Answer      |
| ------ | ---------------------- | -------------- | -------------------- | ----------- |
| POST   | `/orders/:orderId/pay` | `payment.take` | `payOrderBodySchema` | `201 IBill` |

A resend of the same `paymentId` answers `200` with the same bill. `print` and
`sendWhatsApp` are accepted and do nothing until printing and WhatsApp are built.

```ts
payOrderBodySchema = z
  .object({
    paymentId: z.uuid(), // made on the device: a resend returns the saved bill
    payments: z
      .array(
        z.object({
          method: paymentMethodSchema, // cash, upi, card
          amountPaise: z.number().int().positive().max(MAX_AMOUNT_PAISE), // what goes against the bill
          tenderedPaise: z
            .number()
            .int()
            .positive()
            .max(MAX_AMOUNT_PAISE)
            .optional(), // cash given
          reference: z.string().max(60).optional(), // UPI or card reference
        }),
      )
      .max(2), // empty only for a bill whose total is 0
    expectedTotalPaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE), // the total the cashier saw
    print: z.boolean(),
    sendWhatsApp: z.boolean(),
  })
  .refine(
    (b) => b.payments.length > 0 || b.expectedTotalPaise === 0,
    'Add a payment',
  )
  .refine(
    (b) =>
      b.payments.every(
        (p) =>
          p.tenderedPaise === undefined ||
          (p.method === 'cash' && p.tenderedPaise >= p.amountPaise),
      ),
    'Cash given is only for cash, and at least the amount',
  )
  .refine(
    (b) =>
      b.payments.length < 2 ||
      (new Set(b.payments.map((p) => p.method)).size === 2 &&
        b.payments.some((p) => p.method === 'cash') &&
        b.payments.some((p) => p.method === 'upi')),
    'A split is cash plus UPI',
  );

interface IPayment {
  id: string;
  method: TPaymentMethod;
  amountPaise: number;
  tenderedPaise: number | null;
  changePaise: number; // cash only: tendered minus amount
  reference: string | null;
}
```

## Data

| Table                       | Reads or writes | What changes                                                  |
| --------------------------- | --------------- | ------------------------------------------------------------- |
| Bill                        | writes          | Issued (see the bill spec)                                    |
| Payment                     | writes          | One row per method                                            |
| Order                       | writes          | `status` billed                                               |
| Shift                       | writes          | `expectedCashPaise` goes up by the cash part                  |
| DiningTable                 | writes          | `status` free, `currentOrderId` cleared                       |
| Kot, KotLine                | writes          | Token and parcel orders with "pay first": the KOT is made now |
| Customer, CustomerPoints    | writes          | Visit count and points (see the customers spec)               |
| StockMovement, StockBalance | writes          | Recipe deduction (see the recipes spec)                       |
| AuditLog, Event, SyncOutbox | writes          | One each                                                      |

## Live events

| Event           | Sent when                     | Screens that update                                                                                                                        |
| --------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `payment.taken` | A bill is paid                | Open bills (removed), any screen with this bill (locks: "This bill was paid on Counter 2"), owner today, cash book, day close, bills today |
| `table.status`  | The table is freed            | Tables floor plan and list, New bill table picker, captain phones                                                                          |
| `kot.created`   | A pay-first token KOT is made | Kitchen New lane with sound, token screen ("being made")                                                                                   |

## Permissions

`payment.take`. Without it the pay button is hidden and the bill can only be
printed as a pre-bill.

## Rules and edge cases

- **Sent to the kitchen first:** every dish must be sent before payment (409
  `order.unsent_items`), except on a token or parcel with pay first on, which
  goes to the kitchen at payment (decision 199).
- **Card reference:** 13 to 19 digits in a row are refused (400), so a whole
  card number is never stored. References show only with `payment.take`.
- **A ₹0 bill** (100% discount) is paid with no payment rows: the panel shows
  "Nothing to pay" and Done issues the bill.
- **The sum must match:** the payments' `amountPaise` add up to exactly the
  bill total. Cash `tenderedPaise` may be more; the change is tendered minus
  amount and is never stored as income.
- **The total the cashier saw:** `expectedTotalPaise` must equal the total the
  server works out. If another device changed the bill a moment ago, the
  payment is refused (409) and the panel shows the new total, so nobody is
  charged a total they did not see.
- **One transaction:** issuing the bill, payments, table, shift, stock,
  points, KOT, audit and events are one transaction. If any part fails,
  nothing is saved and the bill number is not used.
- **Paid on two counters at once:** the second gets 409 `order.closed` with
  "This bill was paid on Counter 2"; it never makes a second bill.
- **UPI:** V1 shows a QR code for the amount (the UPI id comes from Business
  settings) and the cashier taps Done when the money arrives; there is no
  payment gateway check.
- **Split** is cash plus UPI in V1 (the prototype: "Type the cash part on the
  keypad. The rest goes to UPI").
- **Printer down:** the payment still saves; the print failure goes to the
  backup printer or raises an alert (see [Printing](everyday-printing.md)).
- **WhatsApp** opens after the save (see
  [WhatsApp bill](billing-whatsapp-bill.md)); a failure there never undoes the
  payment.
- **Offline counter:** payment needs the main computer, because the bill
  number and the "paid once" rule live there. The pay button is disabled and
  says why while Offline.

## Done when

- [x] Cash, UPI, card and cash plus UPI payments each issue one bill and the
      right Payment rows.
- [x] A bill with a total of 0 is issued with no payments.
- [x] Payments that do not add up give 409 and save nothing, and the bill
      number is not used.
- [x] A changed total since the cashier looked gives 409 with the new total.
- [x] Two payments of one order at the same moment make one bill.
- [x] Resending the same `paymentId` after a lost reply returns the same bill.
- [x] Cash given below the amount, cash given on UPI or card, and a split
      other than cash plus UPI give 400.
- [x] A payment with no open shift gives 409 `shift.not_open`.
- [x] The table turns free and `currentOrderId` is cleared.
- [x] The shift's expected cash goes up by the cash part only.
- [ ] A pay-first token makes its KOT in the same transaction.
- [ ] `payment.taken`, `table.status` and `kot.created` reach other devices.
- [ ] A forced failure halfway (stock posting) rolls everything back.

## Open questions

None. Answered by Vijay on Dec 30, 2026 (decision 199): a card reference is
optional, a split is cash plus UPI only (no split by guests), and a refund is
only a [bill cancel](billing-bill-changes.md).
