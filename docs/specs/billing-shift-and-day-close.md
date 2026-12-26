# Start of shift and day close

| Key        | Value                                                                                                    |
| ---------- | -------------------------------------------------------------------------------------------------------- |
| Module     | Billing (feature plan, Module 1, item 11); Everyday screens item 3                                       |
| Build plan | 4.1a `feature/shift-opening` (opening), 4.9 `feature/shifts-and-day-close` (day close)                   |
| Screens    | Start of shift `common-shift`, Day close `common-close`                                                  |
| Depends on | [Sign in](everyday-sign-in.md), [Payment](billing-payment.md), [Expenses](expenses-add-and-recurring.md) |
| Status     | Part built: opening a shift (4.1a); day close comes with 4.9                                             |

## What it does

Before the first bill, the cashier confirms the cash in the drawer (one tap
when it matches last night's count). At the end of the day they count the
cash by notes, the app shows what should be there (opening cash plus cash
sales minus cash spent), any difference needs a reason, and the summary goes
to the owner.

## User flow

```mermaid
flowchart TD
  a0["Sign in at the counter"] --> d0{"Shift open?"}
  d0 -->|Yes| bill[["Billing (f-bill)"]]
  d0 -->|No| s1[["Start of shift (common-shift)"]]
  s1 --> d1{"Last night's float is in the drawer?"}
  d1 -->|Yes| s2["One tap: Yes, the amount is there"]
  d1 -->|No| s3["Type the amount and what happened"]
  s3 --> s4["App: The owner is told about the difference"]
  s2 --> s5["Start shift"]
  s4 --> s5
  s5 --> bill
  bill --> c0[["Day close (common-close)"]]
  c0 --> d2{"Bills still open or held?"}
  d2 -->|Yes| c1["App: Lists them, close or cancel them first"]
  c1 --> bill
  d2 -->|No| c2["Count each kind of note, coins as one amount"]
  c2 --> c3["App: Opening plus cash sales minus cash spent = cash there should be"]
  c3 --> d3{"Counted matches?"}
  d3 -->|No| c4["Type the reason for the difference"]
  d3 -->|Yes| c5
  c4 --> c5["Pick the float to leave, the rest is for the bank"]
  c5 --> c6["Close the day"]
  c6 --> e1(["Summary prints if asked and goes to the owner, billing locks until the next shift"])
```

**Start of shift**

1. After signing in at the counter with no open shift, the screen asks "How
   much cash is in the drawer? You left ₹4,530 at last night's day close."
2. Tap **Yes, ₹4,530 is there**, or **No, the amount is different**, then type
   the amount and what happened. The owner sees the note.
3. Tap **Start shift**. Billing opens.

Built so far (4.1a): the server opens a shift with the cash and an optional
note. There is no last float until day close exists, so comparing with it,
requiring a note when it differs and telling the owner come with 4.9.

**Day close**

1. Billing, **Day close**. The screen names the counter, the date, who is
   counting and who is checking.
2. Count each kind of note with − and +; coins go in as one amount. The
   counted total shows.
3. The cash check shows opening cash, cash sales, cash spent and "cash there
   should be". A difference needs a reason to close.
4. Pick how much to leave in the drawer for tomorrow (₹5,000, ₹3,000 or
   nothing); the rest shows as "take to the bank".
5. Tap **Close the day**. The summary (sales, UPI and card, bill count) prints
   if asked and goes to the owner.
6. (From 9.2c and 9.2d.) A line then shows "Report totals up to date", or "2 days need refreshing"
   ([Report totals](reports-summary-totals.md)); the status comes in the close
   answer (`IShiftSummary.reportTotals`), so cashiers see it too, and
   **Refresh now** shows only to someone with `report.refresh`.

## Data flow

### Open a shift

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  participant UI as Start of shift (common-shift)
  participant API as POST /api/v1/shifts
  participant SVC as shifts.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Owner phone, other counters
  UI->>API: GET /shifts/current (on sign in)
  API-->>UI: shift null (4.9 adds last close's floatLeftPaise)
  P->>UI: Yes, the amount is there
  UI->>API: openShiftBodySchema (openingCashPaise, note)
  API->>SVC: openShift(staff, body)
  alt A shift is already open
    SVC-->>UI: 409 shift.already_open, screen goes to billing
  end
  SVC->>DB: Transaction: Shift (openedBy, openingCash, expectedCash = openingCash), AuditLog, Event (4.9: Notification if the amount differs)
  SVC-->>UI: 201 IShift
  SVC-)RT: After commit: shift.opened
  RT-)O: Owner today reloads GET /reports/today (4.9: the note reaches the owner as a notification)
```

### Close the day

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  actor C as Checker (manager)
  participant UI as Day close (common-close)
  participant API as POST /api/v1/shifts/:shiftId/close
  participant SVC as shifts.service
  participant DB as SQLite (Prisma)
  participant PR as lib/printing
  participant RT as Socket.IO
  participant O as Owner phone, counters
  UI->>API: GET /shifts/:shiftId/summary
  API-->>UI: opening, cash sales, cash spent, expected, sales by method, bill count
  P->>UI: Counts notes, picks float, types a reason if different
  C->>UI: Checks the count, picks their name, types their PIN
  UI->>API: closeShiftBodySchema (counts, countedCashPaise, floatLeftPaise, reason, checkedById, checkerPin)
  API->>SVC: closeShift(staff, shiftId, body)
  SVC->>DB: Begin one transaction, read open and held orders of the branch inside it
  alt Bills still open or held
    SVC-->>UI: 409 shift.open_bills with the list
  else Checker's PIN wrong (counts toward their lock)
    SVC-->>UI: 401 auth.invalid_pin
  else Counted differs and no reason, or the float is more than the cash counted
    SVC-->>UI: 400 validation.failed
  end
  SVC->>DB: Transaction: Shift closed (counted, float, reason, closedBy, closedAt), Notification to the owner, AuditLog, Event
  SVC-)PR: After commit: print the summary if asked
  SVC-)SVC: After commit (from 9.2c and 9.2d): fill the business day's report totals in a worker (reportTotals.service)
  SVC-->>UI: 200 IShiftSummary
  SVC-)RT: After commit: shift.closed
  RT-)O: Owner today shows the day closed and the difference
```

## API

| Method | Path                       | Permission     | Body                   | Answer          |
| ------ | -------------------------- | -------------- | ---------------------- | --------------- |
| GET    | `/shifts/current`          | `payment.take` | none                   | `ICurrentShift` |
| POST   | `/shifts`                  | `payment.take` | `openShiftBodySchema`  | `201 IShift`    |
| GET    | `/shifts/:shiftId/summary` | `payment.take` | none                   | `IShiftSummary` |
| POST   | `/shifts/:shiftId/close`   | `payment.take` | `closeShiftBodySchema` | `IShiftSummary` |

```ts
openShiftBodySchema = z.object({
  openingCashPaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE),
  note: z.string().max(300).optional(), // from 4.9, required when it differs from last float
});

interface IShift {
  id: string;
  openedAt: string;
  openedBy: { id: string; name: string };
  openingCashPaise: number;
  note: string | null;
}

interface ICurrentShift {
  shift: IShift | null; // 4.9 adds the last close's float
}

closeShiftBodySchema = z.object({
  counts: z.array(
    z.object({
      notePaise: z.number().int().positive().max(MAX_AMOUNT_PAISE),
      count: z.number().int().min(0).max(100000),
    }),
  ),
  coinsPaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE),
  countedCashPaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE), // must equal the counts
  floatLeftPaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE),
  reason: z.string().max(300).optional(), // required when counted differs
  checkedById: z.uuid().optional(),
  checkerPin: z.string().regex(PIN_PATTERN).optional(), // required with checkedById
  printSummary: z.boolean(),
});

interface IShiftSummary {
  shiftId: string;
  openedAt: string;
  openedBy: string;
  openingCashPaise: number;
  cashSalesPaise: number; // cash payments of paid bills in this shift
  cashSpentPaise: number; // cash expenses and cash given back on cancels
  expectedCashPaise: number; // opening + cash sales - cash spent
  countedCashPaise: number | null;
  differencePaise: number | null;
  salesPaise: number;
  byMethod: { method: TPaymentMethod; amountPaise: number }[];
  billCount: number;
  reportTotals?: { upToDate: boolean; daysToRefreshCount: number }; // decision 122, added by 9.2c and 9.2d
  cancelledCount: number;
}
```

## Data

| Table                       | Reads or writes | What changes                                                          |
| --------------------------- | --------------- | --------------------------------------------------------------------- |
| Shift                       | writes          | Opened, `expectedCashPaise` kept up to date, closed with counted cash |
| Payment, Bill               | reads           | Cash sales and sales by method                                        |
| Expense                     | reads           | Cash spent during the shift                                           |
| Order                       | reads           | Open and held orders block the close                                  |
| Notification                | writes          | To the owner: opening difference, day closed, closing difference      |
| AuditLog, Event, SyncOutbox | writes          | One each                                                              |

## Live events

| Event                | Sent when         | Screens that update                              |
| -------------------- | ----------------- | ------------------------------------------------ |
| `shift.opened` (new) | A shift starts    | Owner today, other counters (billing unlocks)    |
| `shift.closed` (new) | The day is closed | Owner today, cash book, counters (billing locks) |

`shift.opened` carries `shiftId` and `openedByName` only, as it reaches every
device. A counter asks `GET /shifts/current` for the cash; Owner today reloads
`GET /reports/today`.

`payment.taken` and `expense.added` move the expected cash on an open Day
close screen in place.

## Permissions

`payment.take` opens and closes a shift. Who may be recorded as the checker
is an open question: no permission key for it exists yet.

## Rules and edge cases

- **Report totals:** closing the business day's last shift fills that day's
  report totals in a worker thread; it never delays the close
  ([Report totals](reports-summary-totals.md)).
- **No shift, no bill:** creating an order without an open shift gives 409
  `shift.not_open` (see [New bill](billing-new-bill.md)).
- **One open shift per branch,** shared by every counter: one cash drawer
  (decision 184).
- **Expected cash** = opening cash + cash parts of payments − cash expenses −
  cash given back on cancels, all in paise, worked out from the rows, not
  only from the running `expectedCashPaise` column.
- **The float can't be more than the cash counted** (400), so "take to the
  bank" is never negative.
- **Counts must add up:** `countedCashPaise` must equal the note counts plus
  coins, or 400.
- **Closing with open bills** is refused, so no bill straddles two days.
- **Offline counter:** opening and closing need the main computer.
- **Cash book:** each closed shift is one day's line in the
  [cash book](reports-cash-book.md).

## Done when

- [x] A second open shift gives 409 `shift.already_open`.
- [ ] An order without an open shift gives 409 `shift.not_open`.
- [ ] Expected cash = opening + cash sales − cash expenses − cash refunds.
- [ ] Close refuses open or held bills (409) and a difference without a
      reason (400).
- [ ] Counts that do not add up to the counted total give 400.
- [ ] A checker is recorded only with their right PIN; a wrong PIN gives 401
      and counts toward their lock.
- [ ] Opening with a different amount notifies the owner with the note.
- [ ] `shift.opened` and `shift.closed` reach the owner phone.

## Open questions

- **Who may check a day close count:** add a permission key (for example
  `shift.check`), rather than reuse `bill.cancel`, which would let anyone who
  may cancel bills sign off a count?
- **Missing columns on Shift:** the opening note is in (4.1a). The closing
  reason, the float left in the drawer, who checked and the note counts are
  still to add in 4.9. (`closedAt` is decided: the open shift is the one with
  no `closedAt`.)
- **Business day after midnight:** decided (D12): bills and tokens belong to
  the day the shop opened, up to a cut-off hour each branch sets (4 AM by
  default). The setting itself is still to be placed in Settings.
- **The float choices** (₹5,000, ₹3,000, nothing) are fixed in the
  prototype; should they be a setting?
