# Shifts and weekly roster

| Key        | Value                                         |
| ---------- | --------------------------------------------- |
| Module     | Staff (feature plan, Module 5, item 4)        |
| Build plan | 8.2 `feature/shifts-and-roster`, W6           |
| Screens    | Shifts and roster `staff-roster`              |
| Depends on | [Staff profiles](staff-profiles-and-roles.md) |
| Status     | Not built                                     |

## What it does

The manager defines shift types (Morning 7 AM to 3 PM, Evening, General,
Split) and plans who works which shift each day of the week. The roster is
what attendance compares against for late marks, and staff see it on their
phones once it is published.

## User flow

```mermaid
flowchart TD
  s1[["Shifts and roster (staff-roster)"]] --> t1["Shift templates: add or change times"]
  s1 --> w1["Week table: tap a cell, pick a shift, Week off or Leave"]
  w1 --> w2["App: On duty count per day"]
  s1 --> c1["Copy last week"]
  c1 --> w2
  w2 --> d1{"Publish now?"}
  d1 -->|No| w3(["Saved, staff do not see it yet"])
  d1 -->|Yes| w4["Publish roster"]
  w4 --> w5(["Staff see their own week on the phone, attendance uses it for late marks"])
```

1. Staff, **Shifts and roster**. **Shift templates** shows each shift with its
   times and hours; **New shift** adds one.
2. The week table has one row per person and one column per day. Tap a cell
   to pick a shift, Week off or Leave. The last row counts who is on duty
   each day.
3. **Copy last week** fills the week from the one before.
4. **Publish roster**: staff see it on their phones. **Share roster** gives a
   picture or PDF to share.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Manager
  participant UI as Shifts and roster (staff-roster)
  participant API as PUT /api/v1/roster/:weekStart
  participant SVC as roster.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Staff phones, team and attendance screens
  P->>UI: Changes cells, Publish roster
  UI->>API: saveRosterBodySchema (entries, publish true)
  API->>SVC: saveRoster(staff, weekStart, body)
  SVC->>DB: Read shift templates and staff of the branch
  SVC->>DB: Transaction: replace RosterEntry rows for the week, AuditLog, Event
  SVC-->>UI: 200 IRosterWeek
  SVC-)RT: After commit: roster.published
  RT-)O: Phones show the new week, the team screen shows shift today
```

## API

| Method | Path                               | Permission          | Body                          | Answer               |
| ------ | ---------------------------------- | ------------------- | ----------------------------- | -------------------- |
| GET    | `/shift-templates`                 | `staff.view`        | none                          | `IShiftTemplate[]`   |
| POST   | `/shift-templates`                 | `attendance.manage` | `saveShiftTemplateBodySchema` | `201 IShiftTemplate` |
| PUT    | `/shift-templates/:id`             | `attendance.manage` | `saveShiftTemplateBodySchema` | `IShiftTemplate`     |
| GET    | `/roster/:weekStart`               | `staff.view`        | none                          | `IRosterWeek`        |
| PUT    | `/roster/:weekStart`               | `attendance.manage` | `saveRosterBodySchema`        | `IRosterWeek`        |
| POST   | `/roster/:weekStart/copy-previous` | `attendance.manage` | none                          | `IRosterWeek`        |
| GET    | `/me/roster`                       | none (own)          | none                          | `IRosterWeek`        |

```ts
saveShiftTemplateBodySchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(30),
  parts: z
    .array(
      z.object({
        start: z.string().regex(/^\d{2}:\d{2}$/),
        end: z.string().regex(/^\d{2}:\d{2}$/),
      }),
    )
    .min(1)
    .max(2), // Split has two
  breakMinutes: z.number().int().min(0),
});

saveRosterBodySchema = z.object({
  entries: z.array(
    z.object({
      staffId: z.uuid(),
      date: z.string(),
      kind: z.enum(['shift', 'week_off', 'leave']),
      shiftTemplateId: z.uuid().optional(),
    }),
  ),
  publish: z.boolean(),
});
```

## Data

| Table                       | Reads or writes | What changes                       |
| --------------------------- | --------------- | ---------------------------------- |
| ShiftTemplate               | writes          | Shift names and times              |
| RosterEntry                 | writes          | Staff, date and shift for the week |
| AuditLog, Event, SyncOutbox | writes          | One each                           |

## Live events

| Event                    | Sent when             | Screens that update                        |
| ------------------------ | --------------------- | ------------------------------------------ |
| `roster.published` (new) | The week is published | Staff phones (my roster), team, attendance |

## Permissions

`attendance.manage` to plan; everyone can see their own roster.

## Rules and edge cases

- **Times are the branch's local times** ("07:00"), stored as text; a shift
  that ends after midnight belongs to the day it started.
- **Leave in the roster** is only a plan mark; approved leave comes from
  [Leave](staff-leave.md) and wins over the roster.
- **Unpublished changes** are saved but not shown on phones.

## Done when

- [ ] Templates save with one or two parts.
- [ ] A week saves and replaces its entries; on-duty counts are right.
- [ ] Copy last week copies every entry to the next dates.
- [ ] Publish sends `roster.published`; staff see only their own row.

## Open questions

- **Week off and Leave as roster cells:** `RosterEntry` has a shift id only.
  Add a `kind` column (shift, week_off, leave)?
- **Split shifts** need two time parts; `ShiftTemplate` has one start and end.
- **Publishing:** the data model has no published mark; add `publishedAt` per
  week?
