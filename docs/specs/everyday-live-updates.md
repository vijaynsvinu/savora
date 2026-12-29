# Live updates and offline devices

| Key        | Value                                                                                                                                                 |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Everyday screens (feature plan, item 8); Real time (decisions.md rule 12)                                                                             |
| Build plan | 1.3 `feature/live-events` (built), 1.3b `feature/presence-debounce` (built), W0 and M0 (the client hook and offline outbox)                           |
| Screens    | Every screen; Live button and presence in the header; offline banner `common-ph-offline` and the "Main computer not reachable" bar in `common-states` |
| Depends on | [Device pairing](everyday-device-pairing.md) (socket sign in)                                                                                         |
| Status     | Server built (events, rooms, presence, 1.3b; no event replay since 1.8); client hook and offline outbox not built                                     |

## What it does

Like a chat app: when anyone does something on one device, every other device
shows it at once, with no refresh. Every change is saved as a numbered event
in the same transaction as the change, then pushed to every connected device
of the branch. A device that drops off shows "Offline", keeps its own changes
waiting, and when it comes back sends them and asks for every event after the
last number it saw. This spec is the contract every other spec's "Live
events" section relies on.

## User flow

Starts from BUILD-NOTES "Flow: Live updates on every device".

```mermaid
flowchart TD
  n0["A captain sends an order on the phone"]
  n1["App: The change is saved on the main computer at the restaurant"]
  n0 --> n1
  n2["App: It is sent at once to every connected device"]
  n1 --> n2
  n3{"Which screens change?"}
  n2 --> n3
  n4["App: New ticket appears, with a sound"]
  n3 -->|Kitchen screen| n4
  n5["App: Items show on the table bill"]
  n3 -->|Billing| n5
  n6["App: Table turns to Eating"]
  n3 -->|Tables| n6
  n7["App: Today's numbers update"]
  n3 -->|Owner phone| n7
  n8{"Is a device offline?"}
  n4 --> n8
  n5 --> n8
  n6 --> n8
  n7 --> n8
  n9["App: It shows Offline and keeps its own changes waiting"]
  n8 -->|Yes| n9
  n10["App: When back, it waits 0 to 2 seconds and sends them"]
  n9 --> n10
  h2["App: Reloads the screen's data"]
  n10 --> h2
  n11["App: Nothing to do"]
  n8 -->|No| n11
  n12(["Everyone sees the same thing within a second"])
  h2 --> n12
  n11 --> n12
```

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant A as Device A (makes a change)
  participant API as Any /api/v1 route
  participant SVC as Any service
  participant TX as lib/transaction runInTransaction
  participant EV as lib/events saveAndEmitEvent
  participant DB as SQLite (Prisma)
  participant RT as lib/realtime (Socket.IO room branch:id)
  participant PS as lib/presence
  participant B as Device B (and every other device)
  A->>API: A change, with ids made on the device
  API->>SVC: service function
  SVC->>TX: runInTransaction(db, tx => ...)
  TX->>DB: The data change
  SVC->>EV: saveAndEmitEvent(tx, branchId, type, payload)
  EV->>DB: Event row (seq goes up)
  TX-->>SVC: Committed
  Note over B,RT: A staff screen connects with its device secret and sign-in token, checked again once joined
  EV-)RT: After commit: emit event
  RT-)B: event (bills and payments only to people who may make bills, device changes to managers and that device)
  B->>B: Apply in place
  RT->>PS: A device joins or leaves
  PS->>PS: Wait for a quiet second (5 seconds at most)
  PS-)B: presence (the full list, if it changed)
  Note over B,RT: B drops off and comes back
  B->>B: Wait a random 0 to 2 seconds (60 devices don't all send at once)
  B->>API: Send its waiting outbox changes first, in order
  B->>B: Rejoin the branch room first, and hold any pushed events from now on
  B->>API: Reload the screen's data (decision 128), no event replay
  B->>B: Apply the held events in seq order on top of the reload, then apply pushes as they come
```

### Device outbox (offline changes)

```mermaid
sequenceDiagram
  autonumber
  participant UI as Screen
  participant Q as Outbox (memory on web, storage on phones)
  participant API as /api/v1
  UI->>Q: A change while offline (with its device-made ids)
  Q->>Q: Waits in order, the bar shows how many
  Note over Q,API: Connection back
  loop Oldest first
    Q->>API: Send
    alt 2xx, or the id was already saved
      API-->>Q: Done, remove it
    else 409 (closed bill, sold out)
      API-->>Q: Keep it, show the person what to change
    end
  end
```

## API

Socket.IO messages (built, in `packages/shared/src/events.ts`):

| Message    | Direction        | Body                                                   |
| ---------- | ---------------- | ------------------------------------------------------ |
| `event`    | server to device | `ILiveEvent` (seq, branchId, type, payload, createdAt) |
| `presence` | server to device | `IPresenceClient[]` (who is connected)                 |

## Data

| Table      | Reads or writes | What changes                                    |
| ---------- | --------------- | ----------------------------------------------- |
| Event      | writes          | One row per change, append only                 |
| SyncOutbox | writes          | One row per change, for later branch sync (D11) |
| Device     | reads           | Which branch room a socket joins (from 1.5)     |
| Staff      | reads           | The signed-in person and their token version    |

## Live events

Every event in the [index](README.md#live-events) goes through here. The
event types are listed in `LIVE_EVENT_TYPES`; a spec that adds one adds it
there and to the BUILD-NOTES table in the same pull request.

## Permissions

A socket joins only its own branch's room, after the device secret (1.5)
and, for staff screens, a staff token are checked (built in the security fix
branch, 29 Dec 2026):

- **Counter, captain and owner phone** (`STAFF_SCREEN_KINDS`): the handshake
  sends `{ deviceToken, token }`. The token is checked like on every request
  (`checkStaffSession`): the person is still active, the token version is
  current, and a PIN token was made on this same device. With nobody signed in
  the connection is refused, so a lost phone that hasn't been blocked hears
  nothing. The screen connects after sign in, and again after each sign in.
- **The connection ends with the sign-in:** it is cut when the token's 12
  hours run out, and at once when the person signs out (`staff:<id>` room) or
  the device is blocked.
- **Events by permission:** the socket also joins `perm:<branch>:<permission>`
  for each permission the person's role held when it connected.
  - `bill.*` and `payment.*` go only to `perm:<branch>:bill.create` (they carry
    dishes, amounts, discounts and who gave them).
  - `device.changed` goes only to `perm:<branch>:device.manage` and to the
    changed device's own room (`device:<id>`).
  - `setting.changed` for `discount.limits` and `network.*` carries only the
    key and version, with no value; screens read `GET /settings` again, which
    answers what the person may see.
  - Every other event goes to the whole branch room, as before.
- A role whose permissions change while it is connected keeps its rooms until
  it reconnects. When role editing is built (8.x), saving a role cuts the
  connections of its people, like sign-out does.

Devices with no staff sign in get a narrow stream, never the branch room:

| Device kind    | Room                 | Events it gets                                                                                       | On reconnect      |
| -------------- | -------------------- | ---------------------------------------------------------------------------------------------------- | ----------------- |
| `token_screen` | `branch:<id>:tokens` | `kot.created`, `kot.status` and `token.called` for token orders, with only the token number and lane | Reloads its board |
| `kiosk`        | `branch:<id>:kiosk`  | `staff.checkin`, `staff.checkout`, `staff.changed` with only name, staff code and in or out          | Reloads its list  |

A `kitchen` screen is in the branch room but gets no `bill.*` or `payment.*`
event, which carry amounts (decision 186).

The server builds these small payloads itself; a full bill, a customer's
phone, payroll or settings never reach these devices.

## Rules and edge cases

- Built rules (decisions.md, live events): after-commit sending, a rolled-back
  change sends nothing, seq counts across branches, presence not saved, fixed
  client kinds. There is no catch-up answer: a device reloads on every
  reconnect (decision 128).
- **Who is connected is sent once things settle (1.3b).** Sending the
  full list on each join and leave meant between about 1,800 and 5,400 messages
  in a few seconds when the shop Wi-Fi came back and about 60 devices
  reconnected. Instead, a join or leave starts a
  one-second timer for the branch, each new change restarts it, and when it runs
  out the server sends one full list to the branch. The list goes out at the
  latest 5 seconds after the first unsent change, so a device that keeps
  dropping cannot hold it back. It stays the full list, not "joined" and "left"
  changes, because a lost message then fixes itself with the next one. A device
  that has just connected gets the last list sent to the branch at once, then
  the complete one; the others see the change about a second late, which is
  fine. Each device is listed once, so the old connections left by a Wi-Fi drop
  don't show it twice. Details are in the build plan, 1.3b.
- **A switch between the local and the Cloudflare address is a reconnect**
  (decision 137): the socket closes, opens on the new address, sends the
  outbox and reloads, as after any drop. See
  [Connecting in the shop or from outside](everyday-connection.md).
- **Reload whatever the outbox says.** The reload runs after the outbox has
  sent what it can, even when an item got a 409 and waits for the person; that
  item is then settled on top of the fresh data.
- **No stale reload:** the device rejoins the room before it asks for the
  reload and holds every event pushed while the reload runs, then applies them
  in seq order on top of the reload. Every handler upserts by the record's id (a
  `kot.created` for a ticket the reload already shows replaces it, never adds a
  second), so applying an event the reload already holds changes nothing, and a change made while the
  reload ran is never lost.
- **The payload is the new state** the screens need (the whole bill with
  totals), so screens update without asking again.
- **Arrival order:** the server applies changes in the order they arrive;
  screens never merge.
- **A paid bill locks everywhere:** on `payment.taken`, anyone on that bill
  sees "This bill was paid on Counter 2".
- **Pop-ups** like "Imran K sent KOT 118 for table T6" can be turned off per
  device.
- **Ids made on the device** make every resend safe (D6).
- **No secrets** and no other branch's data in a payload, and nothing beyond
  the narrow stream for token screens and kiosks.

## Done when

- [x] Events saved in the transaction and sent after commit (tests in PR #11).
- [x] Presence (tests in PR #11), and the server replays no events (1.8).
- [x] Many joins and leaves in one branch inside a second give one `presence`
      send to the branch (fake timers), and far fewer lists than joins with real
      sockets, the last one complete. A device that connects gets the last
      branch list at once (after the first one), then the complete one. A steady
      trickle still sends at least every 5 seconds, and nothing is sent after
      `stop()`, even when every socket then disconnects (1.3b).
- [x] Each device shows once in the list, even with an old connection still
      in the room, and a device of another branch never shows (1.3b).
- [ ] The shared client hook applies events as they arrive, and on every
      reconnect (and on `system.restored`) waits a random 0 to 2 seconds, sends
      its outbox, then reloads its screen's data, with no event replay; an
      event the reload already holds never shows a record twice.
- [ ] The outbox keeps offline changes in order, survives an app restart on
      phones, and stops on a 409 to ask the person.
- [x] A counter, captain or owner device with no sign-in token, an ended one,
      or one made on another device is refused; a kitchen screen connects with
      its device secret alone (security review, 29 Dec 2026).
- [x] The connection is cut when the person signs out and when the token ends.
- [x] `bill.*` and `payment.*` reach only people with `bill.create`;
      `device.changed` reaches only `device.manage` and the device itself; a
      `setting.changed` for discount limits or addresses carries no value.
- [ ] A `token_screen` or `kiosk` device never receives `bill.*`,
      `payment.taken`, `payroll.changed` or customer data, and its reload
      holds only its own data.
- [ ] A test with many devices shows every device gets each event within a
      second (10.3 load test).

## Open questions

- **Counters offline:** the prototype's offline bar on the counter says
  "Bills are saved here and will send when it is back". Payment needs the
  main computer (bill numbers), so which counter actions can wait offline:
  adding dishes only?
