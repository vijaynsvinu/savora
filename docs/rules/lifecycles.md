# Status lifecycles

Every record that has a status, what each status means, and what moves it to
the next. The same rules are code in
[`packages/shared/src/rules/lifecycles.ts`](../../packages/shared/src/rules/lifecycles.ts):
a service calls `canMove(from, to)` before it saves, and answers **409** when
the move is not allowed. That is what stops a paid table staying "occupied",
or two screens pushing a ticket backwards.

Rules for all of them:

- **The server decides.** A screen asks for a change; the server checks the
  move, saves it with its audit row and live event in one transaction, and
  every screen redraws from the event. A screen never sets a status, or a
  colour, by itself.
- **A move that is no longer possible** (someone else got there first) gets
  409 with the current status, and the screen shows it.
- **Final means final.** A final status never changes again. Corrections are
  new records (a cancelled bill and a new bill, a reversing stock movement).
- **Worked-out statuses** (table colour, token board, purchase paid) are not
  set by a tap at all: the server works them out from other records each time
  one of those records changes.

## Order (the working cart)

```mermaid
stateDiagram-v2
  [*] --> open: New bill, or a captain seats a table
  open --> held: Hold (counter)
  held --> open: Resume
  open --> billed: Payment issues the bill
  open --> cancelled: Cancel order (reason)
  held --> cancelled: Cancel order (reason)
  billed --> [*]
  cancelled --> [*]
```

| Status    | Means                                                    | Allowed while in it                                                                       |
| --------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| open      | Dishes are being added; it shows in the open bills strip | Add, change, send to kitchen, discount, pre-bill, pay                                     |
| held      | Parked at the counter; still in the strip, marked Held   | A captain may still add dishes. Send and pay are refused (409 `order.held`) until resumed |
| billed    | Paid; a numbered Bill exists. Final                      | Nothing. Changes after payment cancel the Bill                                            |
| cancelled | Thrown away before payment, with a reason. Final         | Nothing. A token number is kept (tokens are not invoices)                                 |

- One open or held order per table.
- Day close is refused while any order is open or held, so no order straddles
  two days.
- Any change to a billed or cancelled order gets 409 `order.closed`
  ("This bill was paid on Counter 2").

## Order line

```mermaid
stateDiagram-v2
  [*] --> waiting: Added (sentQuantity 0)
  waiting --> sent: Send to kitchen (sentQuantity = quantity)
  sent --> waiting: More added (quantity > sentQuantity)
  waiting --> [*]: Removed before sending (no reason)
  sent --> cancelled: Every sent dish cancelled (reason, Cancelled KOT)
  cancelled --> [*]
```

The stored status is only `active` or `cancelled`. "Waiting" and "sent" come
from the numbers: `quantity − sentQuantity` dishes are waiting for the next
KOT. A line's quantity can't go below its `sentQuantity`; taking off a sent
dish is a cancel with a reason (and a manager PIN when
`billing.rules.sentDishCancelNeedsApproval` is on).

## KOT (kitchen ticket)

```mermaid
stateDiagram-v2
  [*] --> new: Send to kitchen (one KOT per station)
  new --> cooking: Start cooking
  new --> ready: Ready (a quick dish)
  cooking --> ready: Ready (ticks every dish)
  ready --> picked_up: Picked up
  picked_up --> ready: Recall last
  picked_up --> [*]
```

- Types: `new` (first send), `additional` (only the dishes added since),
  `cancel` (tells the station to stop). A **Cancelled KOT** shows in New with
  a red mark and can only be dismissed: New straight to Picked up
  (`canMoveKotLane`).
- Late: a KOT past `kitchen.rules.lateMinutes` and not ready is marked late by
  the server's check, not by each screen's clock. Picked up or cancelled KOTs
  are never late.
- Two cooks tapping one ticket: moves apply in arrival order; a move that is
  no longer the next lane gets 409.

## Table (worked out)

```mermaid
stateDiagram-v2
  [*] --> free
  free --> ordering: Seated (order opened)
  ordering --> eating: First KOT sent
  eating --> food_ready: A KOT is Ready
  food_ready --> eating: Served (picked up), or more dishes sent
  eating --> wants_bill: Pre-bill printed
  food_ready --> wants_bill: Pre-bill printed
  wants_bill --> eating: More dishes sent after the pre-bill
  ordering --> late: A KOT passes the late time
  eating --> late: A KOT passes the late time
  late --> food_ready: The late KOT is Ready
  wants_bill --> free: Paid
  eating --> free: Paid, cancelled, or the party moved away
  food_ready --> free: Paid
  late --> free: Paid or cancelled
  ordering --> free: The party moved away (also from any other busy colour)
  free --> ordering: A party moved here (takes the colour it had)
```

`deriveTableStatus` works the colour out, strongest first: **late, wants bill,
food ready, eating, ordering, free**. It runs in the transaction of whatever
changed (a seat, a send, a KOT move, a pre-bill, a payment) and saves the
result on `DiningTable.status` so the plan loads fast. A move carries the
colour over to the new table. Every path back to
free goes through payment, an order cancel, or a move, so a paid table can't
stay occupied.

## Token (worked out, for the customer screen)

```mermaid
stateDiagram-v2
  [*] --> preparing: Token KOT(s) sent
  preparing --> ready: Every KOT of the token is Ready
  ready --> collected: Every KOT picked up
  ready --> gone: 10 minutes after ready
  collected --> [*]
  gone --> [*]
```

A token with dishes at two stations has two KOTs and is ready only when both
are (`deriveTokenBoardStatus`). The next number is one after the last, or
`service.style.tokens.firstNumber` if that is higher; with restart daily on,
the count starts again each business day. With pay first on, the KOT is sent when
the token is paid.

## Bill (the numbered invoice)

```mermaid
stateDiagram-v2
  [*] --> paid: Payment (number taken in the same transaction)
  paid --> cancelled: Cancel (reason, bill.cancel or a manager PIN)
  cancelled --> [*]
```

- There is no "unpaid bill". Before payment there is only the order and an
  unnumbered **pre-bill** that says "Not a tax invoice", so an unpaid pre-bill
  leaves no gap in the numbers.
- A paid bill is never edited or deleted. Reprints only raise `printCount`
  and print "Duplicate". WhatsApp only sets `sentOnWhatsAppAt`.
- A cancelled bill keeps its number, totals and payments; it is left out of
  sales, GST and cash totals; its stock is reversed and its points taken back.
  How far back a bill may be cancelled is `billing.rules.billCancelMaxDaysBack`.

## Payment

A payment row is never changed. A payment is saved with its bill in one
transaction, or not at all; a second "pay" for the same order gets 409
`order.closed`. Money given back on a cancel is recorded against the
**current** shift (see [clashes and failures](clashes-and-failures.md)).

## Shift (cash drawer and day close)

```mermaid
stateDiagram-v2
  [*] --> open: Start of shift (opening cash counted)
  open --> closed: Day close (cash counted, no open bills)
  closed --> [*]
```

No order can be made without an open shift (409 `shift.not_open`). One open
shift per branch in V1. Expected cash = opening cash + cash parts of payments
− cash expenses − cash given back on cancels.

## Device

```mermaid
stateDiagram-v2
  [*] --> pending: Phone scans the pairing QR
  pending --> approved: Owner or manager approves
  pending --> blocked: Refused
  approved --> blocked: Lost or stolen
  blocked --> approved: Found again
```

A blocked device is cut off at once: its sockets are closed and every request
gets `device.not_approved`.

## Staff

`active` and `inactive`, both ways. An inactive person can't sign in or check
in, keeps their history, and is left out of payroll after their exit date.
Deactivating cuts their open sessions at once.

## Leave request

```mermaid
stateDiagram-v2
  [*] --> pending: Staff asks
  pending --> approved: Manager approves
  pending --> rejected: Manager refuses
  pending --> withdrawn: Staff withdraws
  approved --> cancelled: Cancelled before the leave starts
  rejected --> [*]
  withdrawn --> [*]
  cancelled --> [*]
```

Approving marks the days on attendance as leave; cancelling gives the days
back and clears those marks. Overlapping requests for one person are refused.
Leave over the balance is allowed with a warning and counts as unpaid.

## Payroll run

```mermaid
stateDiagram-v2
  [*] --> draft: Run for a month
  draft --> final: Finalise (salary recorded as an expense)
  final --> paid: Mark paid
  paid --> [*]
```

A draft can be worked out again as often as needed. A final run never
changes: a mistake is fixed with an adjustment line next month.

## Stock count

`draft` (counting, can be saved and continued) then `applied` (the
differences are written once as adjustment movements). Final.

## Purchase (worked out)

`unpaid`, `part_paid` or `paid`, worked out from the purchase total and the
supplier payments against it (`derivePaymentStatus`). Never stored on its
own, so it can't disagree with the payments.

## Notification

Unread, then read (per person). A read mark never goes back.
