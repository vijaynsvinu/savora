# Cash book

| Key        | Value                                                                                                                 |
| ---------- | --------------------------------------------------------------------------------------------------------------------- |
| Module     | Expenses and reports (feature plan, Module 6, item 3)                                                                 |
| Build plan | 9.2 `feature/cash-book`, W7 and M3 (screens)                                                                          |
| Screens    | Cash book `rep-cash`, phone cash `rep-ph-cash`                                                                        |
| Depends on | [Payment](billing-payment.md), [Expenses](expenses-add-and-recurring.md), [Day close](billing-shift-and-day-close.md) |
| Status     | Not built                                                                                                             |

## What it does

For each day: opening cash, cash sales, cash spent and closing cash, matched
against the day close count, with any difference and its reason. It is a
report built from payments, expenses and shifts, with no table of its own.

## User flow

```mermaid
flowchart TD
  s1[["Reports, Cash book (rep-cash)"]] --> a1["Pick a date range (this week by default)"]
  a1 --> a2["App: One line per day: opening, cash sales, cash spent, should be, counted, difference"]
  a2 --> d1{"Day closed?"}
  d1 -->|No, today| a3["App: Shows live numbers, marked Not closed yet"]
  d1 -->|Yes| d2{"Difference?"}
  d2 -->|Yes| a4["App: Shows the difference in red with the reason"]
  d2 -->|No| a5["App: Matches"]
  a3 --> a6["Open a day: every cash payment and cash expense"]
  a4 --> a6
  a5 --> a6
  a6 --> e1(["Export as PDF or Excel"])
```

1. Reports, **Cash book**. Pick the dates.
2. One line per day: opening cash, cash sales, cash spent, cash there should
   be, counted at day close, difference (with its reason).
3. Today shows live numbers, marked "Not closed yet".
4. Open a day to see each cash payment and cash expense.
5. Export as PDF or Excel (see [Export](reports-export.md)).

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant UI as Cash book (rep-cash)
  participant API as GET /api/v1/reports/cash-book?from=&to=
  participant SVC as reports.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  UI->>API: from, to
  API->>SVC: cashBook(staff, query)
  SVC->>DB: Shifts in the range, cash Payments of paid bills, cash Expenses, cash given back on cancels
  SVC->>SVC: Per business day: opening, sales, spent, expected, counted, difference
  SVC-->>UI: ICashBook
  RT-)UI: payment.taken, expense.added, shift.closed
  UI->>UI: Reload today's line
```

## API

| Method | Path                           | Permission    | Body | Answer      |
| ------ | ------------------------------ | ------------- | ---- | ----------- |
| GET    | `/reports/cash-book?from=&to=` | `report.view` | none | `ICashBook` |
| GET    | `/reports/cash-book/:date`     | `report.view` | none | `ICashDay`  |

```ts
interface ICashBookDay {
  date: string; // business date
  openingPaise: number;
  cashSalesPaise: number;
  cashSpentPaise: number;
  expectedPaise: number;
  countedPaise: number | null;
  differencePaise: number | null;
  reason: string | null;
  isClosed: boolean;
}
interface ICashBook {
  days: ICashBookDay[];
  totals: Omit<ICashBookDay, 'date' | 'reason' | 'isClosed'>;
}
```

## Data

| Table                         | Reads or writes | What changes     |
| ----------------------------- | --------------- | ---------------- |
| Shift, Payment, Bill, Expense | reads           | Everything shown |

## Live events

Listens to `payment.taken`, `expense.added`, `expense.changed`,
`bill.cancelled`, `shift.opened` and `shift.closed`; sends none.

## Permissions

`report.view` (owner and manager).

## Rules and edge cases

- **The same sums as day close:** the cash book and the day close use one
  shared function, so they can never disagree.
- **Cancelled bills** are left out of cash sales; cash given back counts as
  spent on the day it was given.
- **A day** is a business day (see the open question on days after midnight
  in [Day close](billing-shift-and-day-close.md)).

## Done when

- [ ] Each day's numbers equal that day's shift summary.
- [ ] Opening cash equals the previous day's float left in the drawer (or the
      amount typed with a note).
- [ ] Today updates live after a cash payment or expense.

## Open questions

- **Bank deposits:** day close shows "take to the bank"; should the cash book
  record the deposit?
