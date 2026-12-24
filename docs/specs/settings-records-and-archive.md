# Keeping records, pruning live events and old years

| Key        | Value                                                                                                                       |
| ---------- | --------------------------------------------------------------------------------------------------------------------------- |
| Module     | Settings and branches (feature plan, Module 7, items 16 and 17)                                                             |
| Build plan | 10.4 `feature/event-pruning`, 10.5 `feature/records-retention`, Later `feature/old-records-archive`                         |
| Screens    | Settings, Backups `set-backups` (a "Keep records for" card, not in the prototype); "View old records" (Later, not designed) |
| Depends on | [Live updates](everyday-live-updates.md), [Backups](settings-backups.md), [Report totals](reports-summary-totals.md)        |
| Status     | Not built                                                                                                                   |

## What it does

Keeps the shop's database small without losing anything the law or the owner
needs. Live events older than 30 days are removed. The owner sets how long
records stay on the mini PC (7 years by default); screens that read raw rows
stop at that date, while report totals cover every year. Later, years older than
that move to one read-only archive file per year, which only the owner can open.
Decisions 115 to 118.

## User flow

```mermaid
flowchart TD
  s1[["Settings, Backups, Keep records for"]] --> a1["Owner picks the years (default 7)"]
  a1 --> d1{"Less than 7 years?"}
  d1 -->|Yes| w1["App: Warns that GST asks for about 7 years of records"]
  d1 -->|No| a2["App: Saves; date pickers stop at the new limit"]
  w1 --> a2
  s2[["View old records (Later, owner only)"]] --> b1["Pick a range of archived years"]
  b1 --> d2{"Archive file on the PC?"}
  d2 -->|No| b2["App: Fetches it from the cloud backup"]
  b2 --> d3{"Fetched?"}
  d3 -->|No| x1(["App: Could not fetch 2019, check the internet and try again"])
  d3 -->|Yes| b3
  d2 -->|Yes| b3["App: Banner Viewing 2019 to 2020, read only; add, edit and delete hidden on this device"]
  b3 --> b4["Look at bills, payslips, reports"]
  b4 --> e1(["Back to live data"])
```

1. **Keep records for** (owner): years to keep on the mini PC, 7 by default.
2. Bill lists and other raw-row screens cannot pick dates before the limit.
   Reports that read totals can.
3. **(Later) View old records**: the owner picks archived years; only that
   device switches to read only, everyone else keeps billing.

## Data flow

### Pruning live events (nightly)

```mermaid
sequenceDiagram
  autonumber
  participant JOB as Nightly job (main process)
  participant DB as SQLite (Prisma)
  participant D as A device back after 40 days
  participant API as events.since
  JOB->>DB: Delete Event rows older than 30 days, 5,000 at a time
  D->>API: events.since(lastSeq)
  API->>DB: Is lastSeq older than the oldest kept event?
  API-->>D: { events: [], hasMore: true, latestSeq }
  D->>D: Reloads its screens fresh (as for hasMore today)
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
  participant F as savora-archive-2019.db (read-only)
  P->>UI: Picks 2019 to 2020
  UI->>API: Archive routes only (no write routes exist)
  API->>SVC: Check data.archive permission
  SVC->>F: Open read-only, migrate a copy first if its schema is older
  SVC->>W: Heavy reads
  W-->>UI: Bills, payslips, report rows
```

## API

| Method | Path                         | Permission     | Body            | Answer                      |
| ------ | ---------------------------- | -------------- | --------------- | --------------------------- |
| PUT    | `/settings/records`          | `data.archive` | `{ keepYears }` | `IRecordsSetting`           |
| GET    | `/archive/years` (Later)     | `data.archive` | none            | `IArchiveYear[]`            |
| GET    | `/archive/:year/...` (Later) | `data.archive` | none            | Read-only lists and reports |

## Data

| Table or file                      | Reads or writes             | What changes                                                               |
| ---------------------------------- | --------------------------- | -------------------------------------------------------------------------- |
| Event                              | writes                      | Rows older than 30 days removed                                            |
| Setting `records.keepYears`        | writes                      | The limit, 7 by default                                                    |
| `savora-archive-<year>.db` (Later) | writes once, then read only | Closed years older than the limit, same tables, schema version kept inside |
| The four total tables              | none                        | Kept forever, never archived                                               |

## Live events

`setting.changed` (built) when the limit changes. The archive sends none.

## Permissions

`data.archive` (new key, Owner only by default): change "Keep records for" and
open old records.

## Rules and edge cases

- **Events kept 30 days.** A fixed rule, not a setting. `SyncOutbox` is never
  pruned this way. Deleting runs in small batches so billing never waits.
- **A device away longer than 30 days** gets `hasMore: true` with no events and
  reloads, which the client hook already does.
- **"Keep records for"** is between 5 and 20 years. Below 7 the app warns
  (GST: 72 months from the due date of that year's annual return). In version
  1 nothing is moved: a shop reaches the limit only 7 years after it starts.
- **Summary rows are kept forever**, so dashboards and year-on-year reports
  cover every year without the archive.
- **(Later) Archiving** runs once a year, for closed years older than the
  limit: copy the rows to the year's file, check the copy, add it to the cloud
  backup, then delete the rows from the live database.
- **(Later) Read only on one device.** The switch is the owner's device only.
  The server enforces it: archive routes open the file in read-only mode on a
  separate connection, and there are no write routes for it.
- **(Later) Schema changes.** Each archive file keeps its schema version and is
  brought up to date when opened (on a copy, so a failed migration loses
  nothing).
- **(Later) Reports across live and archived years** open both and add the
  results; bill lists show one source at a time.
- **Not done:** moving old data to a cloud server (decision 118).

## Done when

- [ ] Events older than 30 days are gone after the nightly job; newer ones stay.
- [ ] A device whose last seq is older than the oldest kept event reloads.
- [ ] Only `data.archive` can change "Keep records for"; below 7 years the
      warning shows.
- [ ] Bill lists refuse dates before the limit; reports from totals do not.
- [ ] (Later) An archived year opens read only on the owner's device while
      billing goes on elsewhere, and no route writes to it.

## Open questions

- **Lowest limit:** allow 5 years (with the warning), or never below 7?
- **Where "Keep records for" lives:** the Backups settings page, as proposed,
  or its own card?
