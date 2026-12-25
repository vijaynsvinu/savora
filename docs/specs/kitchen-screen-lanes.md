# Kitchen screen (three lanes)

| Key        | Value                                                |
| ---------- | ---------------------------------------------------- |
| Module     | Kitchen (feature plan, Module 3, item 6)             |
| Build plan | 5.2 `feature/kot-lanes`, W4 (screen), M2 (phone)     |
| Screens    | Kitchen screen `f-kitchen` (tablet or TV, and phone) |
| Depends on | [KOT creation](kitchen-kot-creation-and-routing.md)  |
| Status     | Not built                                            |

## What it does

Every KOT stays in view from arrival to pick up, in three lanes: **New**,
**Cooking** and **Ready to serve**. Cooks tick each dish as it is done, filter
by station, and see a "make now" total of every dish still to cook. Each move
updates the tables, the token screen and the captain's phone at once.

## User flow

Starts from BUILD-NOTES "Flow: Kitchen ticket", with the branches it leaves out.

```mermaid
flowchart TD
  n0["App: A KOT arrives in New"]
  n1{"Waiting past the late time?"}
  n0 --> n1
  n2["App: Card turns black and shows Late"]
  n1 -->|Yes| n2
  n3["App: Normal card"]
  n1 -->|No| n3
  cx{"Cancelled KOT?"}
  n2 --> cx
  n3 --> cx
  cx1["App: Red Cancelled mark, only Picked up to dismiss"]
  cx -->|Yes| cx1
  n4["Start cooking moves it to Cooking"]
  cx -->|No| n4
  n5["Tap dishes to tick them off"]
  n4 --> n5
  ask{"Ask before marking ready is on?"}
  n5 --> ask
  ask1["App: Asks to confirm"]
  ask -->|Yes| ask1
  n6["Ready moves it to Ready to serve"]
  ask -->|No| n6
  ask1 --> n6
  n7{"Token or table?"}
  n6 --> n7
  n8["App: Number shows on the token screen"]
  n7 -->|Token| n8
  n9["App: Table shows Food ready, the captain is told"]
  n7 -->|Table| n9
  n10["Picked up removes it"]
  n8 --> n10
  n9 --> n10
  n11(["Recall last brings back a ticket picked up by mistake"])
  n10 --> n11
```

1. A KOT arrives in **New** (with a sound when the setting is on). A KOT
   waiting past the late time turns black and shows "Late".
2. **Start cooking** moves it to **Cooking**.
3. Tap dishes to tick them off as they are done.
4. **Ready** moves it to **Ready to serve**: a token number shows on the token
   screen; a table shows Food ready and its captain is told.
5. **Picked up** removes it. **Recall last** brings back a ticket picked up by
   mistake.
6. The station filter at the top shows only that station's tickets. **Make
   now** lists each dish still to cook with its total, by station.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor C as Cook
  participant UI as Kitchen screen (f-kitchen)
  participant API as POST /api/v1/kots/:kotId/lane
  participant SVC as kot.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Tables, token screen, captain phones, counter, other kitchen screens
  UI->>API: GET /kots?lanes=new,cooking,ready&stationId= on open
  API-->>UI: IKot list and make-now totals
  C->>UI: Ready on KOT K-118
  UI->>API: moveKotBodySchema (lane ready)
  API->>SVC: moveKot(staff, kotId, body)
  SVC->>DB: Read Kot, its order, other KOTs of the order
  alt Not the next lane (or recall of a ticket older than the last one)
    SVC-->>UI: 409 kot.bad_move
  end
  alt Move to cooking
    SVC->>DB: Transaction: Kot.lane cooking and startedAt, AuditLog, Event
    SVC-)RT: After commit: kot.status
  else Move to ready, and other KOTs of the order still open
    SVC->>DB: Transaction: Kot.lane ready and readyAt, all its lines done, AuditLog, Event
    SVC-)RT: After commit: kot.status
  else Move to ready, and every KOT of the order is ready
    SVC->>DB: Transaction: Kot ready, lines done, table status food_ready, Notification to the captain, AuditLog, Events
    SVC-)RT: After commit: kot.status, table.status, notification.created
  else Move to picked up
    SVC->>DB: Transaction: Kot.lane picked_up and pickedUpAt, table back to eating when none is ready, AuditLog, Events
    SVC-)RT: After commit: kot.status, table.status
  end
  SVC-->>UI: 200 IKot
  RT-)O: Card moves lanes everywhere, and on the last ready KOT the table turns green, the token shows and the captain's phone buzzes
```

Ticking a dish (`PATCH /kots/:kotId/lines/:kotLineId`) sends `kot.status`
with the updated KOT, so every kitchen screen shows the tick.

## API

| Method | Path                            | Permission   | Body                    | Answer          |
| ------ | ------------------------------- | ------------ | ----------------------- | --------------- |
| GET    | `/kots?lanes=&stationId=`       | `kot.view`   | none                    | `IKitchenBoard` |
| POST   | `/kots/:kotId/lane`             | `kot.update` | `moveKotBodySchema`     | `IKot`          |
| PATCH  | `/kots/:kotId/lines/:kotLineId` | `kot.update` | `markKotLineBodySchema` | `IKot`          |
| POST   | `/kots/recall-last`             | `kot.update` | `recallKotBodySchema`   | `IKot`          |
| POST   | `/kots/:kotId/reprint`          | `kot.view`   | none                    | `IKot`          |

```ts
moveKotBodySchema = z.object({
  lane: z.enum(['cooking', 'ready', 'picked_up']),
});
markKotLineBodySchema = z.object({ isDone: z.boolean() });
recallKotBodySchema = z.object({ stationId: z.uuid().optional() });

interface IKitchenBoard {
  kots: IKot[]; // see the KOT creation spec
  makeNow: { stationId: string; dishName: string; quantity: number }[];
  lateCount: number;
}
```

## Data

| Table                       | Reads or writes | What changes                                                             |
| --------------------------- | --------------- | ------------------------------------------------------------------------ |
| Kot                         | writes          | `lane`, `startedAt`, `readyAt`, `pickedUpAt`                             |
| KotLine                     | writes          | `isDone`                                                                 |
| DiningTable                 | writes          | `food_ready` when all the order's KOTs are ready; `eating` after pick up |
| Notification                | writes          | "Table T4 food ready" for the captain                                    |
| Station, Setting            | reads           | Station filter, late time, "ask before marking ready", sound             |
| AuditLog, Event, SyncOutbox | writes          | One each                                                                 |

## Live events

| Event                        | Sent when                     | Screens that update                                         |
| ---------------------------- | ----------------------------- | ----------------------------------------------------------- |
| `kot.status`                 | A lane change or a dish tick  | Other kitchen screens, token screen, captain phone, counter |
| `table.status`               | Food ready, or back to eating | Tables, captain phones                                      |
| `notification.created` (new) | Food ready for a table        | The captain's phone, notifications lists                    |

The screen listens to `kot.created` (new tickets slide in), `table.moved`
(the ticket's table name changes) and `bill.cancelled` (the ticket shows
Cancelled).

## Permissions

`kot.view` to see the screen, `kot.update` to move tickets and tick dishes
(the cook role).

## Rules and edge cases

- **Focus mode** (decision 134): a kitchen device starts in focus mode by
  default, and leaving it needs a 2-second press on Exit and a manager's PIN.
  See [Focus mode](everyday-focus-mode.md).
- **Lanes only go forward** (new, cooking, ready, picked up). Ready straight
  from New is allowed (a quick dish). The only way back is **Recall last**,
  which brings the most recently picked-up KOT of that station back to Ready.
- **Ready ticks every dish** that was not ticked yet.
- **"Ask before marking ready"** (a kitchen setting, off by default) shows a
  confirm before Ready.
- **Cancelled KOTs** show in New with a red Cancelled mark and only a Picked
  up (dismiss) button. For a KOT of type `cancel`, New straight to Picked up
  is allowed (it is the one other skip besides New to Ready).
- **Make now** adds up dishes in KOTs that are not ready and not ticked, per
  station, biggest first.
- **Two cooks tap the same ticket:** moves apply in arrival order; a move that
  is no longer the next lane gets 409 and the screen shows the current lane.
- **Offline kitchen screen:** shows Offline; taps wait in its outbox and send
  in order on reconnect, then the screen reloads its tickets. Printed KOTs keep the
  kitchen going meanwhile.

## Done when

- [ ] Lane moves go forward only; a wrong move gives 409 `kot.bad_move`.
- [ ] A Cancelled KOT goes from New to Picked up; a normal KOT can't.
- [ ] Ready sets `readyAt`, ticks all dishes and, when all of the order's
      KOTs are ready, turns the table food ready.
- [ ] Recall last brings back only the last picked-up KOT of the station.
- [ ] The station filter returns only that station's KOTs.
- [ ] Make-now totals match the unticked dishes of KOTs not ready.
- [ ] `kot.status` reaches the token screen and the captain's phone.

## Open questions

- **Sound for a new ticket:** BUILD-NOTES says a new ticket arrives "with a
  sound", but the prototype's kitchen settings have "Sound for a new order"
  off by default. Which default?
- **Recall last:** per station, or the last ticket of the whole kitchen?
