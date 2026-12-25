# Keeping records, pruning live events and old years

| Key        | Value                                                                                                                         |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Module     | Settings and branches (feature plan, Module 7, items 16 and 17)                                                               |
| Build plan | 10.4 `feature/event-pruning`, 10.5 `feature/records-window`, Later `feature/old-records-archive`                              |
| Screens    | Settings, Business: "Financial year starts in" (not in the prototype); date pickers on bill lists; "View old records" (Later) |
| Depends on | [Live updates](everyday-live-updates.md), [Backups](settings-backups.md), [Report totals](reports-summary-totals.md)          |
| Status     | Not built                                                                                                                     |

## What it does

Keeps the shop's database small without losing anything the law or the owner
needs. Live events older than 7 days are removed. The live database keeps the
current financial year and the 7 before it, as a sliding window; screens that
read raw rows stop at the window, while report totals cover every year. Later, a
year that leaves the window becomes one read-only archive file, which only the
owner can open. Decisions 123 to 126.

## User flow

```mermaid
flowchart TD
  s0[["Settings, Business, Financial year starts in"]] --> f1{"Any archive file made yet?"}
  f1 -->|Yes| f2(["App: Locked, shows the month in use and why"])
  f1 -->|No| f3(["Owner picks a month (April by default), the window follows it"])
  s1[["Any bill list or raw-row report"]] --> a1["Pick dates"]
  a1 --> d1{"Before the records window (this financial year and the 7 before)?"}
  d1 -->|Yes| w1["App: Older years are in the archive, and the owner can open them (Later)"]
  d1 -->|No| a2["App: Shows the rows"]
  s2[["View old records (Later, owner only)"]] --> b1["Pick a range of archived years"]
  b1 --> d2{"Archive file on the PC?"}
  d2 -->|No| b2["App: Fetches it from the cloud backup"]
  b2 --> d3{"Fetched?"}
  d3 -->|No| x1(["App: Could not fetch 2018-19, check the internet and try again"])
  d3 -->|Yes| b3
  d2 -->|Yes| b3["App: Banner Viewing 2018-19 to 2019-20, read only; add, edit and delete hidden on this device"]
  b3 --> b4["Look at bills, payslips, reports"]
  b4 --> e1(["Back to live data"])
```

1. **Financial year starts in** (owner): the month the window and the archive
   files count years from, April by default.
2. Bill lists and other raw-row screens cannot pick dates before the window.
   Reports that read totals can, for every year.
3. **(Later) View old records**: the owner picks archived years; only that
   device switches to read only, everyone else keeps billing.

## Data flow

### Pruning live events (nightly)

```mermaid
sequenceDiagram
  autonumber
  participant JOB as Nightly job (main process)
  participant DB as SQLite (Prisma)
  JOB->>DB: Find the cut-off seq: a binary search on seq (the key), reading createdAt at each probe
  JOB->>DB: Delete rows with seq below the cut-off, 5,000 at a time by seq range
  Note over JOB,DB: No device reads old events: a device that reconnects reloads its screens (decision 128)
```

### Moving a year to its archive file (Later, checked monthly)

```mermaid
sequenceDiagram
  autonumber
  participant JOB as Archive job (first night of each month)
  participant W as Worker thread
  participant F as savora-archive-2018-19.db (new)
  participant DB as Live SQLite (main process)
  participant B as Cloud backup
  participant O as Owner
  JOB->>DB: Check every day of 2018-19 has complete, unmarked report totals (rebuild first if not)
  JOB->>W: Copy financial year 2018-19
  W->>DB: Read that year's raw rows, table by table
  W->>F: Write the same tables, plus the schema version
  W-->>JOB: Row counts and a checksum per table
  JOB->>W: Count and checksum the same rows in the live database (read-only, in the worker)
  W-->>JOB: Live counts and checksums; the main process only compares
  alt Any count or checksum differs
    JOB->>O: Notification: archive check failed, nothing deleted (stop)
  else Counts and checksums match
    JOB->>B: Upload the file with the backup
    JOB->>B: Check the uploaded copy (size and checksum)
  end
  alt Upload missing or different
    JOB->>O: Notification: archive upload failed, nothing deleted (stop)
  end
  Note over JOB,DB: Only when every check above passed
  JOB->>DB: Delete that year's raw rows, 5,000 at a time, AuditLog row
  JOB->>DB: Incremental vacuum to take back the disk space
```

### View old records (Later)

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Owner's device (read only)
  participant API as GET /api/v1/archive/:year/...
  participant SVC as archive.service
  participant W as Worker thread
  participant F as savora-archive-2018-19.db (read-only)
  P->>UI: Picks 2018-19 to 2019-20
  UI->>API: Archive routes only (no write routes exist)
  API->>SVC: Check data.archive permission
  SVC->>F: Open read-only, migrate a copy first if its schema is older
  SVC->>W: Heavy reads
  W-->>UI: Bills, payslips, report rows
```

## API

| Method | Path                         | Permission     | Body             | Answer                                                               |
| ------ | ---------------------------- | -------------- | ---------------- | -------------------------------------------------------------------- |
| PUT    | `/settings/financial-year`   | `data.archive` | `{ startMonth }` | `IFinancialYearSetting`; 409 `setting.locked` once an archive exists |
| GET    | `/archive/years` (Later)     | `data.archive` | none             | `IArchiveYear[]`                                                     |
| GET    | `/archive/:year/...` (Later) | `data.archive` | none             | Read-only lists and reports                                          |

Routes that list raw rows answer 400 `range.outside_window` for dates before
the window, except a year that has left the window but is not archived yet
(it waits for the GST limit): its rows stay listable until its archive file
exists.

## Data

| Table or file                      | Reads or writes         | What changes                                                                |
| ---------------------------------- | ----------------------- | --------------------------------------------------------------------------- |
| Event                              | writes                  | Rows older than 7 days removed                                              |
| Setting `records.yearStartMonth`   | writes                  | 1 to 12, 4 (April) by default; locked once an archive file exists           |
| Raw rows (bills, lines, payments)  | writes (Later)          | A year that leaves the window is deleted, only after the checks pass        |
| `savora-archive-<year>.db` (Later) | written once, then read | That financial year's rows, same tables, schema version kept inside         |
| The four total tables              | none                    | Kept forever, never archived                                                |
| AuditLog, Notification             | writes (Later)          | One audit row per archive run; a notification to the owner if a check fails |

## Live events

`setting.changed` (built) when the financial year month changes.

## Permissions

`data.archive` (new key, Owner only by default): change "Financial year starts
in", and open old records (Later).

## Rules and edge cases

- **Events kept 7 days.** A fixed rule, not a setting, only to look into a
  problem afterwards; no device reads old events (decision 128). `SyncOutbox`
  is never pruned this way. Seq only goes up, so the job finds the first event
  newer than 7 days with a binary search on `seq` (the primary key, a few
  dozen reads) and deletes everything below it in batches of 5,000 by `seq`
  range. It never filters on `createdAt`, which has no index, so billing never
  waits. The search assumes the clock only moves forward; a PC clock can jump,
  so the newest 10,000 events are never deleted, whatever the clock says. That
  limits the damage of a wrong clock; a clock set far back for a long time can
  still lose events beyond those 10,000, which only matters for looking into a
  problem.
- **The window** is the current financial year and the 7 before it, with no
  shorter option (GST asks for 72 months from the due date of the annual
  return).
- **Financial year starts in** is an owner setting, April by default. It
  locks once the first archive file exists, because changing it then would
  split years that are already archived. It does not change GST bill numbers,
  which always restart in April (D9), and a year is archived only once every
  bill in it is past the GST limit (72 months from 31 December after its GST
  year ends), so a start month other than April only makes the archive wait.
- **Rows go into the archive year of their business day,** and the GST check
  is made on each bill's own GST year (from its `invoiceDate`): a year is
  archived only when the latest `invoiceDate` among its bills is past the GST
  limit. A bill made after midnight on 1 April, before the cut-off, has its
  business day in the old year but its GST year in the new one, so with an
  April start the year waits until the January after it leaves the window
  (that bill's GST limit ends on 31 December) rather than leave early.
- **Summary rows are kept forever**, so dashboards and year-on-year reports
  cover every year without the archive.
- **(Later) Nothing is deleted until four checks pass:** every day of the year
  has its report totals (a `SalesTotal` row with `gstFilledAt`) and no mark,
  after a rebuild first if needed; row counts and a checksum match between the
  live rows and the archive file; and the uploaded copy is in the cloud
  backup. If any check fails, the live rows stay, the
  owner gets a notification and the job tries again the next night.
- **(Later) The archive worker writes only the new archive file,** never the
  live database; the main process does the deletes. Rows that stay live but
  point into an archived year (a customer's points row, a stock movement's
  source) keep the id as plain text, with no foreign key into archived years,
  and show "archived" when opened.
- **(Later) Stock keeps its opening balance.** Before a year's stock
  movements are deleted, one `opening` movement per material and branch is
  written at the start of the window whose quantity is the sum of the
  movements being deleted (the balance as of the window start, not today's)
  and whose `unitCost` is the average cost at that moment, so stock balances,
  stock on a past date, stock value and average cost all stay the same.
- **(Later) When the job runs:** on the first night of every month it looks
  for a year that has left the window and is past its GST limit, so whatever
  the start month, a year is archived within a month of becoming eligible.
- **(Later) Year labels:** a year that starts in January is labelled by its
  calendar year (`2019`); any other start month gives the two years it spans
  (`2018-19`). The file name, the banner and the `/archive/:year` route all use
  that label.
- **(Later) Deleting** runs in batches of 5,000 rows at night, and then SQLite's
  incremental vacuum gives the disk space back in small steps (this needs
  `PRAGMA auto_vacuum = INCREMENTAL`, which takes effect only after one full
  VACUUM because migrations create the tables first; 10.5 sets it and runs
  that VACUUM once on any database not already incremental, while databases
  are small), so the shop
  never stops.
- **(Later) Read only on one device.** The switch is the owner's device only.
  The server enforces it: archive routes open the file in read-only mode on a
  separate connection, and there are no write routes for it.
- **(Later) Schema changes.** Each archive file keeps its schema version and is
  brought up to date when opened (on a copy, so a failed migration loses
  nothing).
- **(Later) Reports across live and archived years** open both and add the
  results; bill lists show one source at a time.
- **Not done:** moving old data to a cloud server (decision 126).

## Done when

- [ ] Events older than 7 days and outside the newest 10,000 are gone after the
      nightly job; the rest stay.
- [ ] Bill lists refuse dates before the window; reports from totals do not.
- [ ] With the year starting in January, the window and archive years follow
      it; once an archive exists the setting answers 409 `setting.locked`.
- [ ] (Later) A changed row count, a changed checksum or a missing upload leaves
      every live row in place and notifies the owner.
- [ ] (Later) After a good run, the year is gone from the live database, the
      file opens read only and its totals match the summary rows.
- [ ] (Later) An archived year opens read only on the owner's device while
      billing goes on elsewhere, and no route writes to it.

## Open questions

None. Vijay chose a setting for the financial year (Dec 24, 2026).
