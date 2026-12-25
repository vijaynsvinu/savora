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
  e2 --> d2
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
  SUM->>DB: Before the day's cut-off: add a kind cutoff mark (kept until the cut-off rebuild). After it: add a kind business mark instead
  SUM->>W: buildDay(branchId, businessDay), waiting for a free slot if the pool is busy
  alt The job fails or times out
    SUM->>DB: Add a kind business mark (why missed); it is tried again a minute later
  end
  W->>W: Read that day's paid and cancelled bills, lines, payments, attendance
  W-->>SUM: Day rows for sales, items and attendance (GST rows come from the cut-off rebuild by invoice date)
  SUM->>DB: Transaction: delete the day's rows, insert the new ones, rebuild the month's rows from its day rows; the cutoff mark stays
  SUM->>DB: Transaction: saveAndEmitEvent totals.updated { from, to, failedDays }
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
  RNG->>DB: Month rows + day rows, and today's live bills (one day, read here)
  RNG->>RNG: Past days with no row yet: worked out from their bills in a worker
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
  UI->>API: { from, to }, { days } (Refresh now) or { all: true }
  API->>SUM: refreshTotals(staff, body)
  alt Not allowed (range too long, other branch, all without branch.all)
    SUM-->>UI: 403 auth.forbidden or 400 report.range_too_long
  end
  SUM->>DB: AuditLog (who, which days)
  SUM-->>UI: 202 { jobId, dayCount }
  loop Each day, in order
    SUM->>W: buildDay (waits for a free slot if the pool is busy; never counted as failed for that)
    W-->>SUM: Day rows
    SUM->>DB: Transaction: replace the day's rows and its GST rows by invoice date, then the month's; remove both kinds of mark if not newer than the read
    SUM-)RT: totals.progress { jobId, done, total } to the person who asked only, not saved
  end
  SUM->>DB: Transaction: saveAndEmitEvent totals.updated { from, to, failedDays }
```

## API

| Method | Path                      | Permission       | Body                                                                           | Answer                    |
| ------ | ------------------------- | ---------------- | ------------------------------------------------------------------------------ | ------------------------- |
| GET    | `/reports/totals/status`  | `report.view`    | none                                                                           | `IReportTotalsStatus`     |
| POST   | `/reports/totals/refresh` | `report.refresh` | `{ branchId?, from, to }`, `{ branchId?, days }` or `{ branchId?, all: true }` | 202 `{ jobId, dayCount }` |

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
first day of the month; for `GstTotal` the invoice date, or the first day of
that invoice month), `createdAt`, `updatedAt` and `deletedAt`, which is
never set: a rebuild deletes and rewrites rows (decision 113), so `deletedAt` is
not in the unique key and `readTotals` does not filter on it.

| Table               | Key (unique)                                        | Totals                                                                                                                                                                                                                                  |
| ------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SalesTotal`        | branchId, grain, periodStart                        | gstFilledAt (when the GST rows of this date were filled), sales, taxable value, tax, discounts, round-off, bill count, guests, cancelled count and amount, cash, UPI, card, other, sales by order type (table, token, parcel, delivery) |
| `ItemSalesTotal`    | + itemId, variantId, categoryId                     | quantity, sales, discounts, bill count                                                                                                                                                                                                  |
| `GstTotal`          | + rateBp                                            | taxable value, CGST, SGST, bill count                                                                                                                                                                                                   |
| `AttendanceTotal`   | + staffId                                           | day: status, minutes worked, late minutes, overtime; month: present, half, leave and absent days, minutes, overtime                                                                                                                     |
| `ReportTotalsDirty` | branchId, kind (`business`, `gst` or `cutoff`), day | why (`late_change`, `missed`, `refresh`; a `cutoff` mark needs none), markedAt; plus the usual `id`, `createdAt`, `updatedAt` and `deletedAt` (never set; a mark is removed once rebuilt)                                               |

| Table                                  | Reads or writes | What changes                                  |
| -------------------------------------- | --------------- | --------------------------------------------- |
| Bill, OrderLine, Payment, BillDiscount | reads (worker)  | Nothing                                       |
| Attendance                             | reads (worker)  | Nothing                                       |
| The four total tables                  | writes          | A day's rows and its month's rows             |
| ReportTotalsDirty                      | writes          | Marked on a late change, cleared once rebuilt |
| AuditLog                               | writes          | One row per refresh by hand                   |

Salary is not summed here: payroll runs are already one row per month.

## Live events

| Event            | Sent when                | Payload                              |
| ---------------- | ------------------------ | ------------------------------------ |
| `totals.updated` | A fill or a refresh ends | `{ from, to, failedDays: string[] }` |

New. Saved and sent to the branch room like every event; the payload carries
only dates, never a total, so a kitchen or captain device learns
nothing from them, and only screens with `report.view` reload.

`totals.progress` is not an event: like `presence`, it is sent only to the
socket of the person who started the refresh and never saved, so a rebuild of
all history does not push thousands of messages to every device.

## Permissions

- `report.view` to see the status.
- `report.refresh` (new key; Owner and Manager by default) to refresh.
- `branchId` defaults to the person's own branch. Without `branch.all`, a
  refresh covers that branch only and at most
  366 days, counted as days refreshed, not as the span between them. **Refresh
  now** on day close sends the marked days as `days`, so two marked days a
  year apart are still one refresh. With `branch.all` (the Owner), any branch, any range, and
  **Rebuild all history**.

## Rules and edge cases

- **Rebuild, never add on.** A day's rows are deleted and written again from the
  bills, then its month's row is summed again from that month's day rows.
  Running it twice gives the same answer, so a crash halfway or a repeat cannot
  double a number.
- **Business day.** Rows count business days: a bill made after midnight but
  before the branch's cut-off hour belongs to the day the shop opened. The
  cut-off is a branch setting, `business.dayCutoff`, 04:00 by default, and day
  close and token numbers use the same day.
- **GST counts by invoice date.** `GstTotal` rows are keyed by the bill's
  invoice date (its calendar date in India time, `Bill.invoiceDate`), not the
  business day, because GST months and years follow invoice dates. Only for a
  bill between midnight and the cut-off do the two differ. The GST report's
  first and last bill number and counts are read from that month's bills in a
  worker.
- **A day is the smallest step.** No report or filter works by the hour.
- **A bill's business day comes from the clock.** A bill made before the
  branch's cut-off hour belongs to the day before; it is saved once as
  `Bill.businessDay` and never worked out again. Day close counts by shift, so
  a shift that runs past the cut-off covers bills of two business days; its
  summary says so, and the totals split them by day.
- **The current business day is always live.** Until the cut-off hour passes,
  today (the current business day) is read from live bills, even after day
  close has filled it, so a late shift or a bill after day close is never
  missed.
- **When it fills.** At the close of the business day's last open shift (a
  quick first fill, which adds a `cutoff` mark), and again
  at the cut-off hour, when the day is over: the
  server rebuilds the day that just ended whether or not it was closed, which
  also picks up anything made after day close. When the server starts, missed
  days and days with any mark (`cutoff`, `business` or `gst`) are filled
  oldest first, both kinds: the business-day rows and the GST
  rows of each missed invoice date. A shift that closes after the cut-off
  marks every business day its bills fall on. A shift left open past the cut-off gets the
  owner a notification; its later bills already take the new business day.
- **Late changes.** A refund, cancel or edit on a bill of an earlier day, or an
  attendance row added or fixed for an earlier day, marks
  that day in `ReportTotalsDirty`; the rebuild runs a few seconds later, after
  the change has committed.
- **Marking is an upsert that always sets `markedAt` to now** (and `why`), so
  marking a day that is already marked moves its time forward.
- **Day close shows the status without `report.view`** (added by 9.2c and
  9.2d; until then 4.9's answer has no `reportTotals`). The day close answer
  (`IShiftSummary`) carries `reportTotals: { upToDate, daysToRefreshCount }`,
  so a cashier sees the line; **Refresh now** shows only to someone with
  `report.refresh`. `GET /reports/totals/status` stays for the Reports
  settings card.
- **A close after the cut-off gets no `cutoff` mark.** If the business day's
  last shift closes after that day's cut-off (its cut-off rebuild has already
  run), day close adds a `business` mark instead, which the fill clears like
  any rebuild. Otherwise a `cutoff` mark would stay with no rebuild left to
  remove it.
- **A `cutoff` mark is its own kind, not a problem to show.** It only reminds
  the server to rebuild the day at the cut-off (or on start after a power
  cut), so other marks never overwrite it, only the cut-off rebuild removes
  it, and the day close line and `daysToRefreshCount` leave it out: after a
  good close the line says "Report totals up to date".
- **A failed GST rebuild is marked.** If the cut-off GST rebuild of an invoice
  date fails or times out, that date gets a `gst` mark (why `missed`) and is
  tried again a minute later, like a failed day-close fill.
- **A late change rebuilds GST too.** The rebuild that runs a few seconds
  after a late change also rebuilds the GST rows of the bill's invoice date
  and clears its `gst` mark with the same check.
- **A mark is cleared only if it is older than the rebuild's read.** The
  rebuild notes when its worker started reading; at commit it removes the mark
  only if `markedAt` is not later than that. A refund that lands while the
  worker reads keeps its mark, and the day is rebuilt again.
- **GST rows rebuild by invoice date.** A changed bill marks both its business
  day and its invoice date (`kind` `gst`). The cut-off rebuild of business day
  D also rebuilds the GST rows of invoice date D, which is complete by then.
  The day-close fill writes no GST rows, because that invoice date can still
  get bills.
- **A refresh by hand covers GST too.** For each day it rebuilds the business
  day's rows and the GST rows of the same invoice date, and removes both kinds
  of mark with the same "not newer than the read" check, so the day close
  line clears when it ends.
- **A refresh waits for the pool.** Each day is its own job; when the pool is
  busy the refresh waits for a free slot and holds at most one, so reports and
  exports keep running. A day counts as failed only if its job fails or times
  out.
- **Not on every bill.** Today always comes from live bills, so the billing
  path writes no totals.
- **Today's live part is a grouped sum, not a row read.** It is one `groupBy`
  sum per table on the `branchId, businessDay` index, run in the main process
  because it is one day. It has to stay under the 50 ms slow-query warning on
  a 500-bill day; 9.2c measures it, and if it does not, today's part moves to
  a worker too.
- **Reading a range** (`readTotals`): whole months from month rows, edge days
  from day rows, plus today's live bills if today is in the range. For 3 March
  to 17 August that is 4 month rows and 46 day rows instead of 168. A
  range never mixes in a day that is marked for a rebuild without saying so:
  the answer carries `staleDays`, and the screen shows "Totals as of".
  A past day with no day row (the server was off and catch-up has not run)
  is never left out: it is worked out from its bills in a worker (today itself is one
  day and is read in the main process),
  and listed in `staleDays` too. Every filled day writes a row, even a zero one,
  so a missing row always means "not filled yet". Only `SalesTotal` has a row
  for every filled day, so it is the marker: the keyed tables (items, GST,
  attendance) can have no rows on a filled day. GST days are marked filled by
  `gstFilledAt` on the `SalesTotal` day row of the same date. A
  business-day rebuild reads that value before it deletes the row and writes
  it back, so rebuilding sales never wipes the GST marker; only a GST rebuild
  of that date sets it. The invoice dates
  that the GST rebuild has not reached yet (today, and the day before until the
  cut-off) are read live, not counted as stale; any earlier date whose
  `gstFilledAt` is still empty is stale and read from its bills.
  A month row is used only when every past day of that month has its day row
  and none is marked for a rebuild (and, for a `GstTotal` month row, every
  past day of that month has `gstFilledAt`); otherwise that month is read from its day
  rows, and the missing days from their bills. The current business day is
  only ever read live: its own day row is never used, and the month holding
  today is read from its other days' rows plus today's live bills, so today is
  never counted twice. Days before the branch's first business day (the
  earlier of its first bill and its first attendance row, saved once in the
  `reports.firstBusinessDay` setting when it is first seen, and never worked
  out again from raw rows, so archiving old years cannot move it) and days after today count as zero, never stale and never sent to a
  worker.
- **A `cutoff` mark still makes a past day stale for reading.** Once the
  business day has ended, a day that still has its `cutoff` mark (the cut-off
  rebuild has not run yet, for example after a power cut) holds only the
  day-close fill, which can miss bills made after the close. So `readTotals`
  treats it like any other marked day: it skips that day's month row, works
  the day out from its bills and lists it in `staleDays`. Only the day close
  line and `daysToRefreshCount` leave `cutoff` marks out.
- **Groupings the totals do not hold** (cashier, table, one bill): read raw
  rows in a worker, within the records window (this financial year and the 7
  before).
- **First release.** A one-time backfill fills every past day from the
  branch's first business day, in the worker, newest day first, with progress like a
  refresh.
- **While the first backfill runs, reports do not read years of raw bills.**
  `readTotals` works out from bills only when a range has 31 or fewer unfilled
  past days. For a longer range it answers with the days already filled plus
  `building: { filledDays, totalDays }`, and the screen shows "Report totals
  are being built (120 of 900 days)" instead of totals that leave days out.
  Because the newest days fill first, this month and last month are right
  within minutes. After the backfill ends this limit no longer applies.
- **A refresh never touches a day that can still get bills.** It skips the
  current business day (always read live) and every invoice date from it on,
  whose GST rows the cut-off rebuild writes. A range that reaches today stops
  at the last day whose cut-off has passed, so a refresh can never leave an
  open day with a row and no mark.
- **Only days not yet archived can be refreshed.** That is the records window
  plus any year still waiting for its GST limit. Once a year is archived its
  bills are no longer in the live database, so a rebuild would turn its kept
  totals to zero. A refresh or **Rebuild all history** skips archived days and
  says so (decision 116). `readTotals` never works out an archived day from
  live bills: a missing archived day is an error in the answer, not a zero.
- **Category comes from the bill line,** not the dish's current category: the
  line keeps a snapshot of its category, so moving a dish to another category
  later never moves its old sales.
- **A refresh never changes a bill.** It only rereads them. At worst it uses
  CPU for a few seconds per month of days.
- **A fill that cannot run is not lost.** The day gets its `cutoff` mark
  before the worker is asked, so day close shows "Report totals up to date"
  while the fill runs. A busy pool only makes the fill wait for a slot, like a
  refresh. Only a job that fails or times out adds a `business` mark (`missed`),
  and only then does day close show "1 day needs refreshing".
- **One at a time.** A second refresh is queued; a refresh and the day close
  fill never run on the same day at once (the later waits).

## Done when

- [ ] A day's rows equal a hand-checked sum of that day's sample bills, and its
      month row equals the sum of its day rows.
- [ ] Filling the same day twice gives the same rows.
- [ ] A refund on an old bill marks that day, and its day and month rows are
      right a few seconds later.
- [ ] At the cut-off hour the day that just ended is rebuilt, closed or not;
      days missed while the server was off are filled on start.
- [ ] `readTotals` for any range equals the raw-bill sum for that range,
      including today and ranges that start or end mid-month.
- [ ] A bill after midnight and before the branch's cut-off counts on the day
      before; changing the cut-off setting applies from the next day.
- [ ] GST month rows follow the bill's invoice date: a bill at 00:40 on 1
      April counts in April and in the new GST year.
- [ ] A manager cannot refresh more than 366 days or another branch; the owner
      can rebuild all history; each refresh writes an audit row.
- [ ] A refresh never touches an archived day's totals.
- [ ] A refund that commits while a rebuild of its day is reading keeps the
      day marked, and the day is rebuilt again.
- [ ] A dish moved to another category keeps its earlier sales under the old
      category.
- [ ] Billing answers stay under 50 ms while a full rebuild runs.

## Open questions

None. Vijay answered them on Dec 24, 2026: the cut-off hour is a branch
setting (4 AM by default), the refresh limits stand and `report.refresh` is its
own key, and the dashboards need no totals beyond these four (a day is the
smallest step).
