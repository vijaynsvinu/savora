# Bill, GST and numbering

| Key        | Value                                                                                                                               |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Billing (feature plan, Module 1, items 6 and 10); Settings items 7 and 9                                                            |
| Build plan | 1.6 `feature/audit-and-numbering`, 4.6 `feature/bills-and-tax`                                                                      |
| Screens    | Counter `f-bill` (totals), Take payment `f-pay` (Print bill), Tables `f-tables` (Print bill), printed bill `common-prints`          |
| Depends on | [New bill](billing-new-bill.md), [Discounts](billing-discounts.md), [Business and tax settings](settings-business-tax-numbering.md) |
| Status     | Issue, read, reprint and pre-bill built. Printing not built (6.1)                                                                   |

## What it does

Turns a running order into a numbered GST bill: subtotal, discounts, CGST and
SGST for each rate, round-off and total, with a bill number that never repeats
or skips within a financial year. Before payment the guest can be handed a
printed bill to check (a "pre-bill"); the numbered tax bill is issued when it
is paid. An issued bill is locked forever: a mistake is cancelled and a new
bill issued.

## User flow

```mermaid
flowchart TD
  s1[["Bill panel (f-bill)"]] --> a1["App: Subtotal, discount, CGST, SGST, round-off, total, worked out live"]
  a1 --> d1{"Table bill, guest wants to check it?"}
  d1 -->|Yes| p1["Print bill"]
  p1 --> d2{"Dishes not sent (and not pay first)?"}
  d2 -->|Yes| p2["App: Send to kitchen first"]
  p2 --> p1
  d2 -->|No| p3["App: Pre-bill prints, no bill number, UPI QR, table turns yellow"]
  d1 -->|No| pay
  p3 --> pay[["Take payment (f-pay)"]]
  pay --> d4{"Dishes on it, not on hold, FSSAI number set?"}
  d4 -->|No| e4(["App: Says what is missing, nothing is billed"])
  d4 -->|Yes| b1["App: Bill number given, totals saved, tax bill prints"]
  b1 --> d3{"Printer down?"}
  d3 -->|Yes| b2["App: Bill is still saved, backup printer or alert"]
  d3 -->|No| b3(["Bill is locked: reprint (Duplicate) or cancel only"])
  b2 --> b3
```

1. While the bill is open, the bill panel shows the subtotal, discount, CGST,
   SGST, round-off and total, worked out live.
2. At a table, the captain or cashier taps **Print bill**: a pre-bill prints
   with the totals and a UPI QR code, and the table turns yellow (wants the
   bill).
3. The cashier takes payment (see [Payment](billing-payment.md)). At that
   moment the bill gets its number, the totals are saved, and the printed tax
   bill comes out.
4. From then on the bill can't be edited, only reprinted (marked
   "Duplicate") or cancelled with a manager PIN (see
   [Bill changes](billing-bill-changes.md)).

## Data flow

### Print a pre-bill (table wants the bill)

```mermaid
sequenceDiagram
  autonumber
  actor P as Captain or cashier
  participant UI as Tables (f-tables) or Counter (f-bill)
  participant API as POST /api/v1/orders/:orderId/pre-bill
  participant SVC as bills.service
  participant PR as lib/printing
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Tables, captain phones, counters
  P->>UI: Print bill
  UI->>API: no body
  API->>SVC: printPreBill(staff, orderId)
  SVC->>DB: Read Order (with its saved tax setup), lines, discounts
  alt Held, closed or empty order, or lines not sent to the kitchen (except pay first)
    SVC-->>UI: 409, nothing saved (order.unsent_items offers Send to kitchen first)
  end
  SVC->>SVC: calculateBillTotals
  alt Table order
    SVC->>DB: Transaction: DiningTable.status = wants_bill, AuditLog, Event
  else Token, parcel or delivery (no table)
    SVC->>DB: Transaction: AuditLog only (no table, no table event)
  end
  SVC-)PR: After commit: print the pre-bill (6.1; no bill number, UPI QR)
  SVC-->>UI: 200 IOrder
  SVC-)RT: After commit: table.status, only if the colour changed
  RT-)O: The table turns yellow
```

### Issue the numbered bill (inside the payment transaction)

```mermaid
sequenceDiagram
  autonumber
  participant PAY as payments.service
  participant SVC as bills.service
  participant NUM as lib/numbering
  participant DB as SQLite (Prisma)
  PAY->>SVC: issueBill(tx, staff, orderId)
  SVC->>DB: Read Order (with the tax settings saved when it was opened), active lines, discounts, FSSAI number
  alt Held, closed or empty order, dishes not sent (except pay first), no FSSAI number, or number too long
    SVC-->>PAY: 409, nothing saved
  end
  SVC->>SVC: calculateBillTotals (same helper as the screen)
  SVC->>NUM: takeNextNumber(tx, branchId, series bill, getPeriodKey(restart, invoiceDate))
  NUM->>DB: NumberSequence for that period: lastNumber + 1 (one statement)
  NUM-->>SVC: 18343
  SVC->>SVC: formatBillNumber(format, invoiceDate, 18343) = MN/26-27/18343
  SVC->>DB: BillDiscount.amountPaise, AuditLog bill.issue
  SVC->>DB: Bill (billNo, financialYear (GST, April to March), billSeq, businessDay, invoiceDate, subtotal, discount, CGST, SGST, roundOff, total)
  SVC->>DB: BillDiscount.billId set, Order.status = billed
  SVC->>DB: Stock deduction and customer points (their own specs)
  SVC-->>PAY: IBill
```

The pre-bill and the issue both use `calculateBillTotals` from
`packages/shared`, so the guest's pre-bill total and the tax bill total are
the same.

## API

| Method | Path                        | Permission     | Body                                  | Answer   |
| ------ | --------------------------- | -------------- | ------------------------------------- | -------- |
| POST   | `/orders/:orderId/pre-bill` | `bill.create`  | none                                  | `IOrder` |
| GET    | `/bills/:billId`            | `bill.create`  | none                                  | `IBill`  |
| POST   | `/bills/:billId/reprint`    | `bill.reprint` | `reprintBillBodySchema` (`requestId`) | `IBill`  |

There is no "create bill" route of its own: a bill is issued by
[payment](billing-payment.md), in the same transaction, so a numbered bill
always has its payments.

```ts
interface IBill {
  id: string;
  orderId: string;
  billNo: string; // formatted, like MN/26-27/18343
  status: 'paid' | 'cancelled';
  orderType: TOrderType;
  tableLabel: string | null;
  tokenNo: number | null;
  lines: IOrderLine[]; // the active lines, as snapshotted
  totals: IBillTotals; // with gstByRate for the tax lines
  discounts: IOrderDiscount[];
  payments: IPayment[]; // see the payment spec
  customer: TOrderCustomer;
  pointsEarned: number; // points the customer earned on this bill
  printCount: number;
  invoiceDate: string; // calendar date in India
  businessDay: string; // the day it counts in
  issuedAt: string;
  issuedBy: { id: string; name: string };
}
```

## Data

| Table                       | Reads or writes | What changes                                                  |
| --------------------------- | --------------- | ------------------------------------------------------------- |
| Bill                        | writes          | New row with every total in paise, `printCount`               |
| NumberSequence              | writes          | `bill` series, period = financial year (or none, per setting) |
| Order                       | writes          | `status` billed                                               |
| BillDiscount                | writes          | `billId` filled in                                            |
| DiningTable                 | writes          | `wants_bill` on pre-bill                                      |
| Setting                     | reads           | Tax mode, round-off, numbering format, bill design            |
| AuditLog, Event, SyncOutbox | writes          | One each                                                      |

## Live events

| Event           | Sent when                                 | Screens that update                        |
| --------------- | ----------------------------------------- | ------------------------------------------ |
| `table.status`  | A pre-bill is printed (table wants bill)  | Tables floor plan and list, captain phones |
| `payment.taken` | The bill is issued and paid (see Payment) | Everything in the Payment spec             |

## Permissions

`bill.create` to print a pre-bill, `bill.reprint` to reprint an issued bill.

## Rules and edge cases

- **Money:** every amount is integer paise. Tax rates are basis points. GST
  is split equally into CGST and SGST for each rate (`calculateGst`). The odd
  paisa rule is the shared helper's, never re-written here.
- **Order of the totals:** line discounts, the bill discount, then the
  customer's points, then GST for each rate, then round-off. The points are in
  `pointsPaise`, not `discountPaise`.
- **Prices with or without tax** and **round-off** (none, or nearest rupee)
  are the tax setup saved on the order when it was opened.
- **Refused:** a held order (409 `order.held`), one with no dishes (409
  `order.empty`), a billed or cancelled one (409 `order.closed`), one with
  dishes not yet sent, unless paid first (409 `order.unsent_items`), a bill
  number that no longer fits (409
  `bill.number_too_long`) and a branch with no FSSAI number (409
  `branch.fssai_missing`).
- **Pre-bill refused:** a held order (409 `order.held`), one with no dishes
  (409 `order.empty`), a billed or cancelled one (409 `order.closed`) and one
  with dishes not yet sent (409 `order.unsent_items`), except a token or parcel
  with pay first on, which goes to the kitchen when paid (decision 199). It
  needs no FSSAI
  number. A late table stays red, as late shows before wants bill. Printing it
  again writes another audit row and no event.
- **Business day** (D12): a bill before 4 AM counts in the day before. The
  hour becomes a branch setting with day close (4.9).
- **Bill numbers:** from `lib/numbering`, increased inside the payment
  transaction, never `count + 1`. They restart on 1 April when the setting
  says so (GST needs bill numbers unique within a financial year, so they
  never restart daily). A failed payment rolls the number back with
  everything else, so there are no gaps from failures.
- **Two dates on a bill.** The invoice date is the calendar date in India
  (UTC + 5:30) when the bill is issued; the bill number's period, the year in
  the printed number and `Bill.financialYear` (GST, April to March) all come
  from it, so a bill at 00:40 on 1 April starts the new GST year. The business
  day (the calendar date, with a 4 AM cut-off, D12) is saved as `Bill.businessDay` and is used only for day close and
  report totals.
- **Locked:** an issued bill and its lines are never updated or deleted. The
  only later changes are `printCount`, `sentOnWhatsAppAt` and cancelling.
- **Reprints** increase `printCount` and print "Duplicate" at the top.
- **No GST registration:** when the business has no GSTIN, the bill prints no
  tax lines and says "Bill of supply" (rates are then 0).
- **Pre-bill:** has no bill number and says "Not a tax invoice", so a
  pre-bill that is never paid leaves no gap in the numbers.
- **Printer down:** the bill is still issued and saved; printing failure only
  raises an alert (see [Printing](everyday-printing.md)).

## Done when

- [x] Bill numbers count up with no gaps or repeats, including 20 payments
      at the same moment and a payment that fails halfway.
- [x] The series restarts on 1 April when set to, and never otherwise.
- [x] Saved totals equal `calculateBillTotals` for the same lines, for
      inclusive and exclusive prices and both round-off modes.
- [x] CGST plus SGST equals the GST for each rate.
- [x] An issued bill refuses every edit.
- [ ] A reprint increases `printCount` and the print says "Duplicate".
- [x] A pre-bill with unsent lines, other than a pay-first one, gives 409 `order.unsent_items`.
- [x] A pre-bill turns the table `wants_bill` and sends `table.status`.
- [x] A pre-bill of a token, parcel or delivery order touches no table (its
      print comes with 6.1).

## Open questions

Answered by Vijay (decision 196): the number is given at payment, and all
order types share one series.

- **Pre-bill wording and UPI QR.** Is "Not a tax invoice" on the pre-bill
  right, and should the UPI QR only appear on the pre-bill?
- **Bill of supply** for a business without a GSTIN is this spec's
  assumption; confirm the wording.
