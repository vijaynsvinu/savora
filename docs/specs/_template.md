# Feature name

<!-- Copy this file to docs/specs/<module>-<feature>.md. Keep every heading,
and write "None" under a heading that has nothing, so a reader knows it was
thought about. -->

| Key        | Value                                                    |
| ---------- | -------------------------------------------------------- |
| Module     | Module name (feature plan, Module N, items x to y)       |
| Build plan | Item number and branch, like 4.1 `feature/orders-core`   |
| Screens    | Prototype screen ids, like `f-bill` (counter), phone ids |
| Depends on | Other specs that must be built first                     |
| Status     | Not built, In progress, or Built (with the PR number)    |

## What it does

Two or three plain sentences: who uses it, what they get done, and why.

## User flow

What the person does and what the app does, as a Mermaid flowchart with every
choice and every way it can go wrong (refused, offline, printer down,
cancelled). When BUILD-NOTES has a flow for this feature, start from it and
keep its steps; add the branches it leaves out. Use these shapes so every
spec reads the same way:

- `[["Screen name (screen-id)"]]` for a screen,
- `["Step"]` for something the person does,
- `["App: ..."]` for something the app does by itself,
- `{"Question?"}` for a choice,
- `(["End"])` for where the flow ends.

```mermaid
flowchart TD
  s1[["Screen (screen-id)"]] --> a1["Person taps the button"]
  a1 --> d1{"Allowed?"}
  d1 -->|No| e1["App: Shows why, and the way through"]
  d1 -->|Yes| a2["App: Saves and tells every device"]
  a2 --> end1(["Done"])
```

Then the same steps in words, numbered:

1. Step.
2. Step.

## Data flow

What happens behind the screen, from the tap to every other screen that
changes. One Mermaid sequence diagram per main action. Use these participant
names so every spec reads the same way:

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  participant UI as Counter (f-bill)
  participant API as POST /api/v1/things
  participant SVC as things.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Other screens
  P->>UI: Taps the button
  UI->>API: thingBodySchema
  API->>SVC: createThing(staff, body)
  SVC->>DB: Transaction: write Thing, AuditLog, Event
  DB-->>SVC: Saved
  SVC-->>API: IThing
  API-->>UI: 201 IThing
  SVC-)RT: After commit: thing.created
  RT-)O: thing.created, screens update in place
```

## API

All routes are under `/api/v1`, need a signed-in staff token (and an approved
device), and use schemas from `packages/shared`.

| Method | Path      | Permission  | Body           | Answer   |
| ------ | --------- | ----------- | -------------- | -------- |
| POST   | `/things` | `thing.add` | `thingBody...` | `IThing` |

Request and answer shapes, written as TypeScript, for the main routes.

## Data

| Table | Reads or writes | What changes |
| ----- | --------------- | ------------ |
| Thing | writes          | A new row    |

## Live events

| Event           | Sent when   | Screens that update |
| --------------- | ----------- | ------------------- |
| `thing.created` | A thing ... | ...                 |

## Permissions

Which permission keys allow each action, and what the screen shows to someone
who does not have them.

## Rules and edge cases

- Money in paise, quantities in thousandths, tax in basis points, times in
  UTC.
- Offline phone, printer down, two people at once, day close, as they apply.

## Done when

Each line becomes at least one automated test.

- [ ] ...

## Open questions

Things the docs do not decide. Do not build a guess: ask Vijay, write the
answer in `docs/decisions.md`, and update this spec.

- None.
