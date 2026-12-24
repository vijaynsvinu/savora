# Report totals (summary tables) and refreshing them

| Key        | Value                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Expenses and reports (feature plan, Module 6, item 11)                                                                                                                          |
| Build plan | 9.2c `feature/report-summaries`, 9.2d `feature/report-totals-refresh`, W7 (screens)                                                                                             |
| Screens    | Day close `common-close` (a status line), Reports settings (a new "Report totals" card, not in the prototype), dashboard `rep-dash` and owner today `f-owner` ("Totals as of")  |
| Depends on | [Heavy jobs in worker threads](everyday-heavy-jobs.md), [Day close](billing-shift-and-day-close.md), [Bill and tax](billing-bill-and-tax.md), [Attendance](staff-attendance.md) |
| Status     | Not built                                                                                                                                                                       |

## What it does

Reports and dashboards read small tables of daily and monthly totals instead of
every bill, so a year of sales loads in milliseconds, offline, without slowing
billing. The totals are worked out once a day, at day close, and can always be
rebuilt from the bills. A manager or the owner can refresh them when numbers
look off. Decisions 109 to 114.

## User flow

```mermaid
flowchart TD
  s1[["Day close (common-close)"]] --> a1["Close the day"]
  a1 --> a2["App: Fills that day's totals in a worker thread"]
  a2 --> d1{"Any days still need refreshing?"}
  d1 -->|No| e1["App: Report totals up to date"]
  d1 -->|Yes| e2["App: 2 days need refreshing, with Refresh now"]
  s2[["Reports settings, Report totals card"]] --> b1["App: Last day filled, days marked for a rebuild"]
  b1 --> b2["Pick one day or a date range, tap Refresh"]
  e2 --> b3
  b2 --> d2{"Allowed? (permission, own branch, one year at most for a manager)"}
  d2 -->|No| x1["App: Says why, for example: a manager can refresh up to one year"]
  d2 -->|Yes| d3{"Another refresh running?"}
  d3 -->|Yes| q1["App: Waits its turn, shows Queued"]
  d3 -->|No| b3["App: Refreshing 12 of 30 days, live"]
  q1 --> b3
  b3 --> d4{"Did it finish?"}
  d4 -->|Yes| e3(["App: Done; dashboards update by themselves"])
  d4 -->|No, a day failed or took too long| e4(["App: Says which days failed, they stay marked, Try again"])
  s3[["Dashboard (rep-dash), Owner today (f-owner)"]] --> c1["App: Totals as of 24 Dec under the numbers"]
```

1. **Day close**: after the day is closed, a line shows "Report totals up to
   date", or "2 days need refreshing" with **Refresh now**.
2. **Reports settings, Report totals**: the last day filled, the days marked
   for a rebuild, and **Refresh** for one day or a date range. The owner also
   sees **Rebuild all history**.
3. While it runs: "Refreshing 12 of 30 days" fills live. Billing carries on.
   Only one refresh runs at a time; a second one waits.
4. **Dashboards** show a quiet "Totals as of 24 Dec" so nobody mistakes closed
   totals for live ones (today itself is always live).

## Data flow

### Fill a day at day close

```mermaid
sequenceDiagram
  autonumber
  participant SH as shifts.service (closeShift)
  participant SUM as reportTotals.service
  participant W as Worker thread (read-only DB)
  participant DB as SQLite (Prisma, main process)
  participant RT as Socket.IO
  participant O as Dashboards
  SH-)SUM: After commit: the business day's last shift closed
  SUM->>W: buildDay(branchId, businessDay)
  W->>W: Read that day's paid and cancelled bills, lines, payments, attendance
  W-->>SUM: Day rows for sales, items, GST, attendance
  SUM->>DB: Transaction: delete the day's rows, insert the new ones, rebuild the month's rows from its day rows, mark the day clean
  SUM-)RT: After commit: totals.updated
  RT-)O: Dashboards reload the range they show
```

### Read any date range

```mermaid
sequenceDiagram
  autonumber
  participant UI as Any report or dashboard
  participant API as GET /api/v1/reports/...
  participant SVC as reports.service
  participant RNG as readTotals(branchId, from, to)
  participant DB as SQLite (Prisma)
  UI->>API: from, to (business days)
  API->>SVC: salesReport(staff, query)
  SVC->>RNG: Totals for from to to
  RNG->>RNG: Split: whole months, edge days, today
  RNG->>DB: Month rows + day rows + today's live bills
  RNG-->>SVC: Summed totals (BigInt paise)
  SVC-->>UI: ISalesReport
```

### Refresh by hand

```mermaid
sequenceDiagram
  autonumber
  actor P as Manager or owner
  participant UI as Reports settings or Day close
  participant API as POST /api/v1/reports/totals/refresh
  participant SUM as reportTotals.service
  participant W as Worker thread
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  P->>UI: Picks days, taps Refresh
  UI->>API: { from, to } or { all: true }
  API->>SUM: refreshTotals(staff, body)
  alt Not allowed (range too long, other branch, all without branch.all)
    SUM-->>UI: 403 auth.forbidden or 400 report.range_too_long
  end
  SUM->>DB: AuditLog (who, which days)
  SUM-->>UI: 202 { jobId, days }
  loop Each day, in order
    SUM->>W: buildDay
    W-->>SUM: Day rows
    SUM->>DB: Transaction: replace the day's rows, then the month's
    SUM-)RT: totals.progress { jobId, done, total }
  end
  SUM-)RT: totals.updated { from, to }
```

## API

| Method | Path                      | Permission       | Body                              | Answer                    |
| ------ | ------------------------- | ---------------- | --------------------------------- | ------------------------- |
| GET    | `/reports/totals/status`  | `report.view`    | none                              | `IReportTotalsStatus`     |
| POST   | `/reports/totals/refresh` | `report.refresh` | `{ from, to }` or `{ all: true }` | 202 `{ jobId, dayCount }` |

```ts
interface IReportTotalsStatus {
  lastFilledDay: string | null; // business day, 2026-12-24
  daysToRefresh: string[]; // marked for a rebuild, oldest first, at most 50
  daysToRefreshCount: number;
  running: { jobId: string; done: number; total: number } | null;
}
```

Every other report keeps its own route; they read through `readTotals`.

## Data

All money is `BigInt` paise, quantities in thousandths. Every table has `id`,
`branchId`, `grain` (`day` or `month`), `periodStart` (the business day, or the
first day of the month), `createdAt`, `updatedAt`, `deletedAt`.

| Table               | Key (unique)                 | Totals                                                                                                                                                                                                    |
| ------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SalesTotal`        | branchId, grain, periodStart | sales, taxable value, tax, discounts, round-off, bill count, guests, cancelled count and amount, cash, UPI, card, other, sales by order type (table, token, parcel, delivery), first and last bill number |
| `ItemSalesTotal`    | + itemId, variantId          | quantity, sales, discounts, bill count                                                                                                                                                                    |
| `GstTotal`          | + rateBp                     | taxable value, CGST, SGST, bill count                                                                                                                                                                     |
| `AttendanceTotal`   | + staffId                    | day: status, minutes worked, late minutes, overtime; month: present, half, leave and absent days, minutes, overtime                                                                                       |
| `ReportTotalsDirty` | branchId, businessDay        | why (`late_change`, `missed`, `refresh`), markedAt                                                                                                                                                        |

| Table                                  | Reads or writes | What changes                                  |
| -------------------------------------- | --------------- | --------------------------------------------- |
| Bill, OrderLine, Payment, BillDiscount | reads (worker)  | Nothing                                       |
| Attendance                             | reads (worker)  | Nothing                                       |
| The four total tables                  | writes          | A day's rows and its month's rows             |
| ReportTotalsDirty                      | writes          | Marked on a late change, cleared once rebuilt |
| AuditLog                               | writes          | One row per refresh by hand                   |

Salary is not summed here: payroll runs are already one row per month.

## Live events

| Event             | Sent when                     | Payload                              |
| ----------------- | ----------------------------- | ------------------------------------ |
| `totals.progress` | Each day of a refresh is done | `{ jobId, done, total }`             |
| `totals.updated`  | A fill or a refresh ends      | `{ from, to, failedDays: string[] }` |

Both new. Sent to the branch, to devices whose person has `report.view`.

## Permissions

- `report.view` to see the status.
- `report.refresh` (new key; Owner and Manager by default) to refresh.
- Without `branch.all`, a refresh covers the person's own branch and at most
  366 days. With `branch.all` (the Owner), any branch, any range, and
  **Rebuild all history**.

## Rules and edge cases

- **Rebuild, never add on.** A day's rows are deleted and written again from the
  bills, then its month's row is summed again from that month's day rows.
  Running it twice gives the same answer, so a crash halfway or a repeat cannot
  double a number.
- **Business day.** Rows count business days: a bill made after midnight but
  before the cut-off hour belongs to the day the shop opened (same rule as day
  close, open question 6 in the specs index).
- **When it fills.** At the close of the business day's last shift. At the
  cut-off hour, any day still open is filled anyway (and marked as filled
  without a day close). When the server starts, missed days are filled oldest
  first.
- **Late changes.** A refund, cancel or edit on a bill of an earlier day marks
  that day in `ReportTotalsDirty`; the rebuild runs a few seconds later, after
  the change has committed.
- **Not on every bill.** Today always comes from live bills, so the billing
  path writes no totals.
- **Reading a range** (`readTotals`): whole months from month rows, edge days
  from day rows, plus today's live bills if today is in the range. For 3 March
  to 17 August that is 4 month rows and about 44 day rows instead of 168. A
  range never mixes in a day that is marked for a rebuild without saying so:
  the answer carries `staleDays`, and the screen shows "Totals as of".
- **Finer than a day** (hour, cashier, table, one bill): read raw rows in a
  worker, within the "Keep records for" limit.
- **First release.** A one-time backfill fills every past day, in the worker,
  with progress like a refresh.
- **A refresh never changes a bill.** It only rereads them. At worst it uses
  CPU for a few seconds per month of days.
- **One at a time.** A second refresh is queued; a refresh and the day close
  fill never run on the same day at once (the later waits).

## Done when

- [ ] A day's rows equal a hand-checked sum of that day's sample bills, and its
      month row equals the sum of its day rows.
- [ ] Filling the same day twice gives the same rows.
- [ ] A refund on an old bill marks that day, and its day and month rows are
      right a few seconds later.
- [ ] A day not closed by the cut-off hour is filled; days missed while the
      server was off are filled on start.
- [ ] `readTotals` for any range equals the raw-bill sum for that range,
      including today and ranges that start or end mid-month.
- [ ] A bill after midnight and before the cut-off counts on the day before.
- [ ] A manager cannot refresh more than 366 days or another branch; the owner
      can rebuild all history; each refresh writes an audit row.
- [ ] Billing answers stay under 50 ms while a full rebuild runs.

## Open questions

- **Cut-off hour:** 4 AM for every shop, or a setting per branch? It also
  settles open question 6 (business day after midnight).
- **Refresh limits:** one year for a manager and any range for the owner, as
  proposed? And should `report.refresh` be its own key, or part of
  `report.view`?
- **Which totals the dashboards need beyond these four**, such as sales by hour
  of the day for "busiest hours" over a month (a fifth table with an hour
  column), or category totals (today worked out from item rows and each item's
  current category).
