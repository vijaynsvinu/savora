# Sold out and time-limited dishes

| Key        | Value                                                                                                    |
| ---------- | -------------------------------------------------------------------------------------------------------- |
| Module     | Menu (feature plan, Module 2, item 4)                                                                    |
| Build plan | 2.4 `feature/menu-availability`, M3 (phone screen)                                                       |
| Screens    | Sold out items `f-soldout` (phone), Available switch in `menu-items`, Availability card in `menu-editor` |
| Depends on | [Menu items](menu-items-and-categories.md)                                                               |
| Status     | Built: sold out (2.4) and serving times (2.5b)                                                           |

## What it does

Anyone at the counter or in the kitchen can switch a dish off in two taps,
for an hour, the rest of the day, or until turned back on. Billing and captain
phones grey it out at once, and it turns back on by itself when the time
ends. Some dishes are shown only at certain times (breakfast items in the
morning).

## User flow

Starts from BUILD-NOTES "Flow: Sold out items", with the branches it leaves out.

```mermaid
flowchart TD
  n0[["Sold out items, phone (f-soldout)"]]
  n1["Switch a dish off"]
  n0 --> n1
  n2{"For how long?"}
  n1 --> n2
  n3["App: Billing and captain phones grey it out at once"]
  n2 -->|1 hour| n3
  n2 -->|Rest of today| n3
  n2 -->|Until turned on| n3
  b1{"Someone tries to add it anyway (old screen)?"}
  n3 --> b1
  b2["App: The server refuses it"]
  b1 -->|Yes| b2
  n4(["It turns back on by itself when the time ends"])
  b1 -->|No| n4
  a1["Turn all back on"]
  n0 --> a1
  a2(["App: Every switch clears, tiles come back everywhere"])
  a1 --> a2
```

1. Phone, **Sold out items**: dishes grouped by category, each with a switch.
   Search with the icon.
2. Switch a dish off. Pick **For 1 hour**, **Rest of today** or **Until I turn
   it on**.
3. Billing and captain phones grey it out at once.
4. At the top, "3 off right now" and **Turn all back on**.
5. When the time ends, the dish comes back by itself.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Cook
  participant UI as Sold out items (f-soldout)
  participant API as PUT /api/v1/menu-items/:itemId/availability
  participant SVC as availability.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Counters, captain phones, menu screens
  participant JOB as Back-on check (every minute)
  P->>UI: Paneer 65 off, rest of today
  UI->>API: setAvailabilityBodySchema (isAvailable false, until end_of_day)
  API->>SVC: setAvailability(staff, itemId, body)
  SVC->>SVC: Work out unavailableUntil (end of the business day in UTC)
  SVC->>DB: Transaction: BranchItem (isAvailable, unavailableUntil), AuditLog, Event
  SVC-->>UI: 200 IItemAvailability
  SVC-)RT: After commit: dish.availability
  RT-)O: The tile turns grey with "Sold out"
  JOB->>DB: BranchItems with unavailableUntil in the past
  JOB->>DB: Transaction: isAvailable true, unavailableUntil null, Event
  JOB-)RT: dish.availability
  RT-)O: The tile is back
```

## API

| Method | Path                               | Permission          | Body                        | Answer                |
| ------ | ---------------------------------- | ------------------- | --------------------------- | --------------------- |
| GET    | `/menu/availability`               | `menu.view`         | none                        | `IItemAvailability[]` |
| PUT    | `/menu-items/:itemId/availability` | `dish.availability` | `setAvailabilityBodySchema` | `IItemAvailability`   |
| POST   | `/menu/availability/turn-all-on`   | `dish.availability` | none                        | `IItemAvailability[]` |

```ts
setAvailabilityBodySchema = z.object({
  isAvailable: z.boolean(),
  until: z.enum(['one_hour', 'end_of_day', 'until_turned_on']).optional(), // when off; refused when isAvailable is true
});

interface IItemAvailability {
  itemId: string;
  isAvailable: boolean;
  unavailableUntil: string | null; // UTC; null with isAvailable false = until turned on
  changedBy: string | null; // null when the clock turned it back on
  changedAt: string;
}
```

## Data

| Table                       | Reads or writes | What changes                                                                                               |
| --------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------- |
| BranchItem                  | writes          | `isAvailable`, `unavailableUntil`, `availabilityChangedAt`, `availabilityChangedById` (created if missing) |
| AuditLog, Event, SyncOutbox | writes          | One each                                                                                                   |

## Live events

| Event               | Sent when                                         | Screens that update                                      |
| ------------------- | ------------------------------------------------- | -------------------------------------------------------- |
| `dish.availability` | A dish turns off or on (by a person or the clock) | Billing tiles, captain phones, menu items, sold out list |

## Permissions

`dish.availability` (cooks, cashiers, captains); turning on or off is the
whole action.

## Serving times (2.5b)

A dish or a combo can be limited to certain times and days: idli in the
morning, biryani at lunch and dinner, a special on weekends. It is set in the
item editor (the **Availability** card) and the combo editor ("When" and
"Days"), with `menu.manage`. It is one setting for the whole business.

```mermaid
flowchart TD
  a[["Item editor or combo editor"]] --> b["Add times (name, from, to) and pick days"]
  b --> c{"Valid? (from is not to, at least one day)"}
  c -->|No| d["App: Shows which time and why"]
  d --> b
  c -->|Yes| e["Save"]
  e --> f["App: Billing and captain phones hide it outside its times"]
  f --> g{"Added anyway, outside its times (old screen)?"}
  g -->|Yes| h(["App: The server refuses it"])
```

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant UI as Item or combo editor
  participant API as PUT /api/v1/menu-items/:itemId or /combos/:comboId
  participant SVC as menu services
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant P as Counters and captain phones
  O->>UI: Lunch 12:00 to 15:30, Dinner 19:00 to 23:00, every day
  UI->>API: the save body with `serving`
  API->>SVC: save
  SVC->>DB: Transaction: MenuItem (servingDays), ItemServingTime, AuditLog, Event
  SVC-)RT: After commit: menu.changed
  RT-)P: Reload the catalogue; each item carries its `serving`
  P->>P: isServedAt(serving, now) decides what shows
  P->>SVC: Add a line (billing, later)
  SVC->>DB: assertDishAvailable also checks the serving times
  SVC-->>P: 409 dish.not_served_now outside them
```

```ts
serving: {
  times: { name: string; from: 'HH:MM'; to: 'HH:MM' }[]; // up to 6; none means all day
  days: ('mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun')[]; // at least one
}
```

`serving` is part of `saveMenuItemBodySchema` and `saveComboBodySchema` and is
required, because a save replaces the whole item. `IMenuItemDetail`,
`IMenuItemRow`, `ICombo`, `IComboRow` and the catalogue's `items[]` return it.

| Table           | What changes                                     |
| --------------- | ------------------------------------------------ |
| MenuItem        | `servingDays`: one number for the days, 1 to 127 |
| ItemServingTime | One row per time: `name`, `startTime`, `endTime` |

| Code                  | Status | When                                       |
| --------------------- | ------ | ------------------------------------------ |
| `dish.not_served_now` | 409    | A dish or combo is added outside its times |

- **Times are the branch's wall clock** (India time), not UTC moments.
- **From is included, to is not:** 07:00 to 11:00 serves at 07:00, not at 11:00.
- **Past midnight:** an end before the start runs into the next day and belongs
  to the day it **started**. Saturday 19:00 to 01:00 still serves at 00:30 on
  Sunday.
- **The catalogue lists everything** and says when it is served; screens hide
  what is not served now with `isServedAt` from `packages/shared`. No job and no
  event is needed when a time starts or ends.
- **Sold out is separate:** `isAvailable` is not changed by serving times.
- **"Rest of today" still ends at midnight** (decision 97), even for a time that
  runs past it: a dish switched off at 22:00 is back at 00:00 while its late
  time still runs. Use "until turned on" for the whole night.
- **In a combo** only the combo's own times count, not those of the dishes in it.

## Rules and edge cases

- **Per branch:** a dish sold out in one branch is still on in another.
- **End of day** is the next midnight in India time, saved in UTC (decision 97).
- **Adding a sold-out dish** to a bill is refused by the server (409
  `dish.unavailable`), even if a phone's screen was out of date.
- **Back on by itself:** a server job checks every minute and sends the event,
  so every screen agrees.
- **Combos (2.5):** a combo is greyed out when one of its fixed parts is sold out; a
  sold-out option inside a choice group is greyed out in the combo dialog.
- **Two people at once:** the last change wins, and every screen shows it.

## Done when

- [x] Off for one hour, rest of today and until turned on set the right
      `unavailableUntil`.
- [x] The job turns dishes back on after their time and sends the event.
- [x] Turn all back on clears every switch in the branch.
- [x] A sold-out dish can't be added to a bill (409). The check
      (`assertDishAvailable`) and the error are built and tested; billing
      calls it when billing is built.
- [x] Times and days are saved for a dish and a combo, and returned by both
      and by the catalogue.
- [x] A time with the same start and end, or no day, is refused.
- [x] `isServedAt` handles both ends, days, and a time past midnight, in India
      time.
- [x] A dish or combo can't be added outside its times (409
      `dish.not_served_now`).
- [x] `dish.availability` reaches billing and captain phones (it is saved and
      sent to every device of the branch; the screens come later).

## Answers to the open questions

- **Items shown only at certain times:** named times and days on the dish or
  combo, see "Serving times" above (decisions 98 and 105).
- **Low stock and sold out:** a dish never turns sold out by itself (decision 96).
