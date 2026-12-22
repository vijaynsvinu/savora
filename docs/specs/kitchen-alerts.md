# Kitchen alerts: late orders and food ready

| Key        | Value                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Module     | Kitchen (feature plan, Module 3, items 7 and 8)                                                                              |
| Build plan | 5.3 `feature/kitchen-alerts`                                                                                                 |
| Screens    | Kitchen `f-kitchen` (Late mark), Tables `f-tables` (late red, food ready green), captain phone, notifications `common-notif` |
| Depends on | [Kitchen screen](kitchen-screen-lanes.md), [Notifications](everyday-notifications.md)                                        |
| Status     | Not built                                                                                                                    |

## What it does

A KOT that waits too long without being ready shows as **Late**: its card
turns black on the kitchen screen and its table turns red. When a KOT is
marked ready, the table turns green, the captain's phone is told, and a token
shows on the token screen. The late time is a kitchen setting.

## User flow

```mermaid
flowchart TD
  j0["App: Every 30 seconds the server checks open KOTs"] --> d1{"A KOT in New or Cooking is older than the late time?"}
  d1 -->|No| j0
  d1 -->|Yes| d2{"Already marked late?"}
  d2 -->|Yes| j0
  d2 -->|No| a1["App: Marks it late"]
  a1 --> a2["App: Kitchen card turns black with Late, the table turns red, the late count goes up"]
  a2 --> a3["App: A kitchen notification for the counter"]
  r0["Cook taps Ready"] --> r1["App: Table turns green, captain's phone buzzes, token shows on the token screen"]
  a3 --> r0
  r1 --> e1(["Late mark clears"])
```

1. The owner sets "Show an order as late after N minutes" in Settings, Staff,
   kitchen and look.
2. When a KOT passes that time in New or Cooking, the kitchen card shows
   "Late, 22 min", the table turns red, and the late count in the Tables band
   goes up.
3. When it is marked ready, the table turns green and the captain's phone
   shows "Table T4 food ready".

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant JOB as Late check (every 30 seconds, in the server)
  participant SVC as kitchenAlerts.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant K as Kitchen screens
  participant O as Tables, captain phones, owner phone
  JOB->>SVC: checkLateKots()
  SVC->>DB: KOTs in new or cooking, created before now minus the late time, not yet marked late
  loop Each KOT that just became late
    SVC->>DB: Transaction: mark the KOT late (lateAt), table status late, Notification (kind kitchen), Event
    SVC-)RT: After commit: kot.status (isLate), table.status
  end
  RT-)K: The card turns black and shows Late
  RT-)O: The table turns red, the late count goes up
```

Food ready alerts are sent by the lane move itself (see
[Kitchen screen](kitchen-screen-lanes.md)).

## API

None of its own. The late time is saved through
[Settings rules](settings-rules-modules-theme.md) (`kitchen.lateMinutes`).

## Data

| Table        | Reads or writes | What changes                             |
| ------------ | --------------- | ---------------------------------------- |
| Kot          | reads, writes   | A late mark (`lateAt`, a column to add)  |
| DiningTable  | writes          | `late`                                   |
| Notification | writes          | Kitchen alerts for the counter and owner |
| Setting      | reads           | `kitchen.lateMinutes`                    |
| Event        | writes          | One per KOT that turns late              |

## Live events

| Event                        | Sent when             | Screens that update             |
| ---------------------------- | --------------------- | ------------------------------- |
| `kot.status`                 | A KOT turns late      | Kitchen screens                 |
| `table.status`               | The table turns late  | Tables, captain phones          |
| `notification.created` (new) | A late or ready alert | Notifications list, owner phone |

## Permissions

None; this runs inside the server.

## Rules and edge cases

- **Late is checked by the server,** not by each screen's clock, so every
  device agrees. Screens show the running minutes from `createdAt`.
- **The job is safe to run twice:** a KOT already marked late is skipped.
- **After a restart** the first check catches up on every KOT that turned late
  while the server was down.
- **Picked up or cancelled KOTs** are never late.

## Done when

- [ ] A KOT older than the late time in new or cooking turns late once.
- [ ] The table turns late, and back to food ready when the KOT is ready.
- [ ] Changing the late time applies to the next check.
- [ ] A late alert creates one notification of kind kitchen.

## Open questions

- **Default late time:** the feature plan and BUILD-NOTES say 20 minutes; the
  prototype's kitchen setting shows 15 minutes. Which default?
- **Late is measured from** the KOT's arrival (this spec) or from Start
  cooking?
- **Should a late order notify the owner's phone,** or only show on the
  screens?
