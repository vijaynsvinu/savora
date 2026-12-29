# Discounts

| Key        | Value                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------ |
| Module     | Billing (feature plan, Module 1, item 5)                                                   |
| Build plan | 4.5 `feature/discounts`                                                                    |
| Screens    | Counter `f-bill` (Discount in the row above the totals), discount dialog in `bill-dialogs` |
| Depends on | [New bill](billing-new-bill.md), [Sign in](everyday-sign-in.md) (PIN check)                |
| Status     | Built, server only (4.5)                                                                   |

## What it does

The cashier can take money off one line or the whole bill, as a percentage or
a flat amount, with a reason. Each role has a limit; above it a manager types
their PIN on the same screen to approve. Every discount is recorded with who
gave it and who approved it.

## User flow

```mermaid
flowchart TD
  s1[["Bill panel (f-bill)"]] --> a1["Tap Discount (on a line, or the whole bill)"]
  a1 --> a2["Percent or Flat, value, reason"]
  a2 --> d0{"A flat amount above the dish or bill?"}
  d0 -->|Yes| e0["App: That is more than it comes off"]
  e0 --> a2
  d0 -->|No| d3{"A percent above the cashier's limit on a bill with nothing on it?"}
  d3 -->|Yes| e2["App: There is nothing to discount yet"]
  e2 --> a2
  d3 -->|No| a3["App: Preview of the new totals"]
  a3 --> d1{"All the bill's discounts within the cashier's limit?"}
  d1 -->|Yes| ok1["App: Applies, totals change on every device"]
  d1 -->|No| m1["App: This needs a manager, shows the PIN pad"]
  m1 --> m2["Manager picks their name, types their PIN"]
  m2 --> d2{"PIN right and within the manager's limit?"}
  d2 -->|Wrong PIN| m3["App: Wrong PIN, tries left before the 5 minute lock"]
  m3 --> m2
  d2 -->|Over their limit too| m4["App: Even a manager can't give this much, ask the owner"]
  d2 -->|Yes| ok2["App: Applies with the manager as approver"]
  ok1 --> e1(["Discount shows with a cross to remove it until payment"])
  e1 -.->|Dishes added later| c1["App: Above the cashier's percent, the rupees stay the same"]
  ok2 --> e1
```

1. On an open bill, tap **Discount** (or tap a line, then Discount, for a
   line discount).
2. Pick **Percent** or **Flat**, type the value, and pick or type a reason.
3. If the discount is within the cashier's limit, it applies at once and the
   totals change.
4. If it is above the limit, the dialog says "This needs a manager" and shows
   a PIN pad. A manager picks their name and types their PIN; the discount
   applies with their name as approver.
5. A discount can be removed with the cross beside it, until the bill is
   paid.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  actor M as Manager
  participant UI as Counter (f-bill)
  participant API as POST /api/v1/orders/:orderId/discounts
  participant SVC as discounts.service
  participant AUTH as lib/auth (PIN check)
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Other screens with this bill
  P->>UI: 10 percent off the bill, reason Regular customer
  UI->>UI: Preview with calculateBillTotals
  UI->>API: addDiscountBodySchema (id, lineId?, type, value, reason)
  API->>SVC: addDiscount(staff, orderId, body)
  SVC->>DB: Read Order, lines, discounts, Setting discount.limits for the role
  alt This id is saved already (a resend)
    SVC-->>UI: 200 IOrder, no PIN asked
  else Over the cashier's limit and no approver
    SVC-->>UI: 403 discount.needs_approval with the limit
    UI->>M: Shows the manager PIN pad
    M->>UI: Picks name, types PIN
    UI->>API: Same body plus approverStaffId and approverPin
    API->>SVC: addDiscount(staff, orderId, body)
    SVC->>AUTH: verifyStaffPin(approverStaffId, pin), same lock as sign in
    alt Wrong PIN, or the approver's own limit is too low
      SVC-->>UI: 401 auth.invalid_pin, or 403 discount.over_limit
    end
  end
  SVC->>DB: Transaction: check the bill and limit again, BillDiscount (orderId, approvedById, capPaise for a large percent), AuditLog, Event
  SVC-->>UI: 201 IOrder with new totals
  SVC-)RT: After commit: bill.updated
  RT-)O: Totals change in place
```

## API

| Method | Path                                            | Permission                                             | Body                       | Answer       |
| ------ | ----------------------------------------------- | ------------------------------------------------------ | -------------------------- | ------------ |
| POST   | `/orders/:orderId/discounts`                    | `bill.edit`, then `bill.discount` (caller or approver) | `addDiscountBodySchema`    | `201 IOrder` |
| POST   | `/orders/:orderId/discounts/:discountId/remove` | `bill.edit`, then `bill.discount` (caller or approver) | `removeDiscountBodySchema` | `IOrder`     |

```ts
addDiscountBodySchema = z
  .object({
    id: z.uuid(), // made on the device
    lineId: z.uuid().optional(), // none = whole bill
    type: z.enum(['percent', 'flat']),
    value: z.number().int().positive().max(MAX_AMOUNT_PAISE), // percent: basis points; flat: paise
    reason: z.string().trim().min(1).max(200),
    approverStaffId: z.uuid().optional(),
    approverPin: z.string().regex(PIN_PATTERN).optional(),
  })
  .refine((d) => d.type !== 'percent' || d.value <= 10000, 'At most 100%');

removeDiscountBodySchema = z.object({
  // the person who gave the discount, or anyone with bill.discount, may remove
  // it; anyone else sends a manager's PIN
  approverStaffId: z.uuid().optional(),
  approverPin: z.string().regex(PIN_PATTERN).optional(),
});

interface IOrderDiscount {
  id: string;
  lineId: string | null;
  type: 'percent' | 'flat';
  value: number;
  capPaise: number | null; // a large percent takes off no more than this
  amountPaise: number; // worked out from the lines each time, not stored
  reason: string;
  givenBy: { id: string; name: string };
  approvedBy: { id: string; name: string } | null;
}
```

## Data

| Table            | Reads or writes | What changes                                                    |
| ---------------- | --------------- | --------------------------------------------------------------- |
| BillDiscount     | writes          | One row per discount, with `orderId`, and a large percent's cap |
| Order, OrderLine | reads           | The amounts the discount is taken from                          |
| Setting          | reads           | `discount.limits` per role                                      |
| Staff            | reads, writes   | The approver's PIN hash, wrong-PIN count and lock               |
| AuditLog, Event  | writes          | One each, never the PIN                                         |

## Live events

| Event                | Sent when                      | Screens that update                                   |
| -------------------- | ------------------------------ | ----------------------------------------------------- |
| `bill.updated` (new) | A discount is added or removed | The bill wherever open, open bills strip, owner today |

## Permissions

- `bill.edit` to start a discount (the route). `bill.discount` to give one
  without help: a caller without it gets the manager PIN pad straight away,
  and the service checks `bill.discount` on the approver.
- The route never uses `requirePermission('bill.discount')`, because that
  would refuse the cashier before the manager could approve.
- The limit for each role comes from the `discount.limits` setting (most
  percent and most flat amount). The approver needs `bill.discount` and a
  limit that covers the discount.

## Rules and edge cases

- **The limit covers the bill:** every percent is within the percent limit,
  the flat discounts together are within the flat limit, and all discounts are
  within the percent limit of the subtotal (a paisa of rounding per percent
  discount aside).
- **A flat amount** is never more than the dish, or the bill, it comes off, so
  it can't be given on an empty bill and take effect later. A discount that
  would leave another flat amount partly unused is refused the same way (400
  `discount.too_large`).
- **Dishes added later.** A percent up to the cashier's limit (the smallest
  percent any role may give) covers them too. A percent that is larger, or takes the bill's discounts together past that
  limit, takes off no more than the rupees it took off when it was given (`BillDiscount.capPaise`), and adding
  dishes is never refused; giving it again, with a manager's PIN, covers the
  new total. A larger percent on a bill with nothing to take off is 400
  `discount.too_large`.
- **Changing dishes on a discounted bill** (raising, lowering or removing) is
  refused with 409 `discount.remove_first` if a flat amount would be more than
  what is left, or if the discounts become a bigger share of the bill than the
  person making the change may give. An approval given earlier does not count.
  When a dish is lowered or removed, the other discounts are also compared
  without that dish's own, so it can't hide them. So someone who may give no discount, such as a captain, can't
  make such a change; a cashier within their limit can.
  More of a dish with its own percent may still reach that percent. A
  capped discount is left out of these comparisons, since it can pass neither
  its percent nor its rupees, so a dish added by mistake comes off again. But
  a change is refused if capped discounts together would take a bigger share
  than their approvers may give, and the person making it may not give it. Apart from a flat
  amount left over, a change within that person's limit is allowed. For anyone else, the other
  discounts must not become a bigger share either, even when the total share
  falls. A removed
  dish takes its own discount with it, and the audit log of the removal keeps
  it.
- **Approval** can be typed on any approved device. A password sign-in with no
  device can't take a manager's PIN.
- **Limits are saved** by first-run setup: owner any, manager 50% or ₹1,000,
  cashier 10% or ₹100.
- **Maths:** `calculateDiscountPaise` and `calculateBillTotals` from
  `packages/shared`. Line discounts come off their line first; the bill
  discount is shared over the lines by their amounts; GST is worked out after
  discounts. A discount never takes a line or the bill below zero.
- **Percent values are basis points** (10% = 1000); flat values are paise.
- **One bill discount at a time.** Adding a second bill discount replaces the
  first, and the audit log keeps the old one. Each line may have one line discount.
- **Reason is required**, and the screen offers the last five reasons used.
- **Wrong manager PIN** counts toward that manager's 5 minute lock, the same
  as sign in.
- **A paid bill** can't get a discount (409 `order.closed`); changes after
  payment go through [Bill changes](billing-bill-changes.md).
- **Reports:** discounts by person come from these rows (see
  [Staff reports](reports-stock-and-staff.md)).

## Done when

- [x] Percent and flat discounts on a line and on the bill give the same
      totals as `calculateBillTotals`.
- [x] A discount over the role's limit without an approver gives 403
      `discount.needs_approval`.
- [x] A right manager PIN applies it with `approvedById`; a wrong one gives
      401 and counts toward the lock.
- [x] An approver whose own limit is too low gives 403 `discount.over_limit`.
- [x] A missing reason gives 400; a percent over 10000 or an amount over the
      limit gives 400.
- [x] A cashier without `bill.discount` can give a discount with a manager's
      PIN (the route does not refuse them).
- [x] Removing a discount brings the totals back; the person who gave it, or
      a manager's PIN, can remove it.
- [x] Raising, lowering or removing a dish gives 409 `discount.remove_first`
      when the discounts would become more than the person may give.
- [x] After dishes are added, a percent above the cashier's limit takes off
      no more rupees than before until it is given again; one within it grows.
- [x] Each change writes AuditLog with before and after, and sends
      `bill.updated`.

## Open questions

None. Answered by Vijay on Dec 29, 2026 (decision 194): the limits above, one
limit for all the discounts of a bill, and a manager PIN on any approved
device.
