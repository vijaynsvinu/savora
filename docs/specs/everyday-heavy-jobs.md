# Heavy jobs in worker threads

| Key        | Value                                                                                         |
| ---------- | --------------------------------------------------------------------------------------------- |
| Module     | Everyday (server), used by reports, exports, payslip and bill PDFs, backups and report totals |
| Build plan | 9.2b `feature/report-workers`                                                                 |
| Screens    | None of its own; report pages show "Waiting for another report" while queued                  |
| Depends on | [Live updates](everyday-live-updates.md)                                                      |
| Status     | Not built                                                                                     |

## What it does

Keeps long work off the one thread that runs billing, the kitchen screen and
every phone. Big reports, PDF and Excel exports, payslip and bill PDFs and the
rebuild of report totals run in a small pool of worker
threads with their own read-only database connection. Decisions 117, 118, 129 and 130.

## User flow

```mermaid
flowchart TD
  s1[["Any report page"]] --> a1["Pick dates, or tap Export"]
  a1 --> d1{"A worker free?"}
  d1 -->|Yes| a2["App: Runs it in a worker, billing carries on"]
  d1 -->|No, queue has room| q1["App: Waiting for another report"]
  d1 -->|No, queue full| x1(["App: The computer is busy with reports, try again in a minute"])
  q1 --> a2
  a2 --> d2{"Finished within its time limit? (30 s; an export 30 s per 10,000 rows)"}
  d2 -->|Yes| e1(["App: Shows the report or downloads the file"])
  d2 -->|No| x2(["App: Took too long, pick a shorter date range"])
  a2 --> d3{"Worker failed or ran out of memory?"}
  d3 -->|Yes| x3(["App: Could not make the report, try again; the server keeps running"])
```

1. The person asks for a report or an export as today.
2. If both workers are busy, the request waits in a short queue and the screen
   says so.
3. A job that runs too long or fails ends with a plain message; nothing else
   in the shop notices.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant UI as Report page
  participant API as GET /api/v1/reports/...
  participant SVC as reports.service
  participant POOL as lib/jobs (pool of 2)
  participant W as Worker thread (read-only connection)
  participant DB as SQLite file
  UI->>API: Query
  API->>SVC: salesReport(staff, query)
  SVC->>POOL: run('salesByCashier', args, { timeoutMs: 30000 })
  alt Queue full
    POOL-->>UI: 503 job.busy (stop)
  end
  POOL->>W: Message: job name and plain arguments
  W->>DB: Reads only (WAL lets it read while the main process writes)
  alt Over its time limit
    POOL->>W: Terminate, start a fresh worker
    POOL-->>UI: 504 job.timeout
  else Worker crashed or out of memory
    POOL->>POOL: Start a fresh worker
    POOL-->>UI: 500 job.failed
  else Finished in time
    W-->>POOL: Result (plain data, or a file in a temp folder)
    POOL-->>SVC: Result
    SVC-->>UI: 200
  end
```

## API

None of its own. Report and export routes may answer `503 job.busy`,
`504 job.timeout` or `500 job.failed` (new error codes in `packages/shared`).

## Data

| Table | Reads or writes | What changes                                                                                                                                       |
| ----- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Any   | reads (worker)  | Nothing in the live database. Workers never write it (the main process saves what must be saved); they may write temp files or a new archive file. |

## Live events

None.

## Permissions

None of its own; each job keeps its route's permission.

## Rules and edge cases

- **One process writes.** The API, Socket.IO and every write stay in the main
  process (SQLite has one writer, and events leave from the process with the
  sockets).
- **What runs here:** long reports, PDF and Excel exports, payslip and bill
  PDFs (decision 130) and the report totals rebuild. Backup compression runs
  in its own worker like the backup check (decision 129).
- **Jobs that run in a worker of their own, outside the pool:** the backup
  check, backup compression and the yearly archive copy (decision 129, no
  30-second limit), and a bill PDF when both pool workers stay busy for more
  than 500 ms. Each spawns its worker and ends it when done, so it never
  waits behind a report or holds a pool slot. At most one bill PDF worker runs
  at a time.
- **Pool of 2.** One heavy job and one other job (a short report, an export of
  up to 10,000 rows or a totals rebuild) can run side by side; a third job
  waits. Queue length 4, then `job.busy`.
- **Report totals jobs are never refused.** The day-close fill, the cut-off
  rebuild, catch-up on start, a late-change rebuild and each day of a refresh
  wait in a line of their own, outside the queue of 4, and take a pool slot
  when one frees, one totals job at a time. So a full queue never stops a fill
  or a refresh; it only makes it wait.
- **Bills first.** A bill PDF for a customer at the counter goes to the front
  of the queue and is never refused with `job.busy`; if both workers stay busy
  for more than 500 ms it is made in a short-lived worker of its own. There
  is only one such extra worker: while it is busy, further bill PDFs wait in
  front of everything else and go to it, or to the first pool slot that frees,
  in turn. A bill PDF takes well under a second, so a rush of 8 waits a few
  seconds at most. The long file jobs also have the 512 MB limit, read and
  write their files in parts, and run one after another, never side by side,
  so at most 4 workers are up at once. The worst case is the main process
  (about 1 GB at the busiest) plus 4 workers at 512 MB, about 3 GB of the 8
  GB. Only
  reports, exports and payslip runs can wait or be refused.
- **Heavy jobs one at a time.** A long report (over about 90 days of raw rows)
  and a big export (over 10,000 rows) are both heavy jobs, and only one heavy
  job runs at a time: a second one waits rather than taking the other worker,
  so a short report or a totals rebuild still has room.
- **Limits.** 30 seconds per pool job (an export: 30 seconds per 10,000 rows it
  writes; a totals rebuild: 30 seconds per day it rebuilds); the long file jobs (backup check, backup compression, the yearly
  archive copy) run in their own spawned worker with no time limit, ended only
  if they make no progress for a minute (decision 129); a memory limit per
  worker (`resourceLimits`, about 512 MB).
- **Exports stream.** An Excel or CSV export reads its rows in pages of 1,000
  and writes each page to the temp file before reading the next, so memory
  stays flat. Up to 200,000 rows per Excel export (a busy year of bill-wise
  rows at 500 bills a day), and up to 10,000 rows per PDF. An export may run 30
  seconds for each 10,000 rows it writes. A bigger export asks for a shorter
  date range.
- **Read-only connection.** Each worker opens the SQLite file in read-only mode
  through the same Prisma adapter, so a bug in a job cannot write.
- **Plain data only** crosses between threads (no Prisma objects, no
  functions); a file result is written to a temp folder and streamed by the
  main process.
- **Shutdown.** On stop, queued jobs are refused and running ones are ended
  before the database closes.
- **Settings.** Pool size and the time limit are defaults that tests can
  change, not new `.env` settings.

## Done when

- [ ] A job that loops forever is ended at the time limit and the next billing
      request answers normally.
- [ ] A job that throws or runs out of memory gives `job.failed`, and the pool
      starts a fresh worker.
- [ ] While a heavy job and another job run, adding a dish to a bill still answers within
      50 ms.
- [ ] With both workers busy, four more jobs wait and the next one gets
      `job.busy`.
- [ ] A worker's connection refuses a write.
- [ ] A bill PDF answers within 2 seconds while both pool workers are busy and the
      queue is full.

## Open questions

- **Pool size:** 2 workers for the i7 and 8 GB target PC, as proposed. A
  smaller PC might want 1; make it follow the CPU count?
