# Captain orders on the phone

| Key        | Value                                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Billing (feature plan, Module 1, item 13); Everyday screens item 8 (offline on phones)                                                                                    |
| Build plan | 4.10 `feature/tokens-and-captains` (server), M1 (phone)                                                                                                                   |
| Screens    | Captain order `f-captain`, offline banner `common-ph-offline`, phone sign in `common-ph-signin`                                                                           |
| Depends on | [New bill](billing-new-bill.md), [Tables](tables-floor-plan-and-status.md), [KOT creation](kitchen-kot-creation-and-routing.md), [Live updates](everyday-live-updates.md) |
| Status     | Not built                                                                                                                                                                 |

## What it does

Captains take table orders on their phones. They pick the table, search
dishes by name or code (CB for Chicken biryani), add them with big buttons,
and tap Send: the dishes go on the table's bill and a KOT goes to the kitchen
in one step. When the Wi-Fi drops, the phone keeps taking orders and sends
them when the connection is back, never twice. When the kitchen marks the
food ready, the captain's phone is told.

## User flow

Starts from BUILD-NOTES "Flow: Table service with a captain", with the branches it leaves out.

```mermaid
flowchart TD
  n0["Guests arrive"]
  n1[["Captain phone, tables"]]
  n0 --> n1
  n2["Tap the table. Free: set guests, then Seat."]
  n1 --> n2
  n3[["Captain order, phone (f-captain)"]]
  n2 --> n3
  n4["Search by name or code, add dishes, tap Send"]
  n3 --> n4
  o1{"Phone online?"}
  n4 --> o1
  o2["App: Order waits on the phone, bar shows N waiting"]
  o1 -->|No| o2
  o3["App: Sends it when the Wi-Fi is back, never twice"]
  o2 --> o3
  s1{"Server checks"}
  o1 -->|Yes| s1
  o3 --> s1
  s2["App: A dish is sold out or not served now, change or drop it, send again"]
  s1 -->|Dish refused| s2
  s2 --> n4
  s3["App: The table was paid meanwhile, start a new bill"]
  s1 -->|Bill closed| s3
  n5["App: A KOT goes to the kitchen New lane, and the dishes go on the table's bill"]
  s1 -->|OK| n5
  n6[["Kitchen screen (f-kitchen)"]]
  n5 --> n6
  n7["App: When marked Ready, the table turns green and the captain is told"]
  n6 --> n7
  n8["Serve, then Print bill. The table turns yellow: wants the bill."]
  n7 --> n8
  n9[["Take payment (f-pay)"]]
  n8 --> n9
  n10(["Paid. The table turns free."])
  n9 --> n10
```

1. Open the phone app (signed in with a PIN). The table picker shows each
   table's status.
2. Tap a table. A free table asks for guests, then seats it.
3. Search by name or code, or tap a category. Tap **Add**, then − and + (or a
   typed quantity). Sold-out dishes are grey.
4. The bottom bar shows "5 items, ₹640. Goes to the kitchen and to the bill".
   Tap **Send**.
5. The dishes show on the table's bill at the counter, and a KOT appears in
   the kitchen's New lane.
6. Later, the phone buzzes "Table T4 food ready". The captain serves and can
   tap **Print bill** for the table.
7. If the phone is offline, a bar says "Not connected to the main computer.
   Orders are saved here and will send when it is back. 2 waiting".

## Data flow

### Send an order

```mermaid
sequenceDiagram
  autonumber
  actor P as Captain
  participant UI as Captain phone (f-captain)
  participant Q as Phone outbox (stored on the phone)
  participant API as POST /api/v1/orders/:orderId/send
  participant SVC as orders.service and kot.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant K as Kitchen screen
  participant O as Counter, Tables, owner phone
  P->>UI: 3 dishes for T4, Send
  UI->>Q: Save the send (sendId, orderId, lines with lineIds)
  Q->>API: captainSendBodySchema
  API->>SVC: captainSend(staff, orderId, body)
  SVC->>DB: Read Order, menu prices and availability
  alt sendId already saved (a resend after a drop)
    SVC-->>Q: 200 the saved result, nothing new written
  else A dish became sold out
    SVC-->>Q: 409 dish.unavailable or dish.not_served_now with the dish, phone asks the captain
  end
  SVC->>DB: Transaction: OrderLines, Kot and KotLines per station, sentQuantity, table status eating, AuditLog, Events
  SVC-->>Q: 201 IOrder and the KOTs
  Q->>UI: Remove from outbox, show Sent
  SVC-)RT: After commit: bill.item_added, kot.created, table.status
  RT-)K: New ticket slides into New, with sound
  RT-)O: The table bill shows the dishes, the table turns white (eating)
```

### Offline and back

```mermaid
sequenceDiagram
  autonumber
  participant UI as Captain phone
  participant Q as Phone outbox
  participant RT as Socket.IO
  participant API as /api/v1
  RT--xUI: Connection drops
  UI->>UI: Shows Offline, menu and tables from the last load
  UI->>Q: Seat a free table (orderId made on the phone), then sends, all wait in order
  RT-->>UI: Connection back
  loop Each waiting item, oldest first
    Q->>API: POST /tables/:tableId/seat (orderId), or the send with its sendId
    alt 201, or 200 (already saved)
      API-->>Q: Done, remove it
    else 409 table.occupied (someone else seated it meanwhile)
      API-->>Q: The existing order id, the phone asks the captain to add the dishes there
    end
  end
  UI->>API: After the outbox has sent what it can (a 409 item waits for the captain): reload tables and bills, no event replay
```

## API

| Method | Path                    | Permission  | Body                    | Answer                                |
| ------ | ----------------------- | ----------- | ----------------------- | ------------------------------------- |
| POST   | `/orders/:orderId/send` | `bill.edit` | `captainSendBodySchema` | `201 { order: IOrder; kots: IKot[] }` |

`/send` adds the lines and then calls the same `createKotsForWaitingLines(tx,
...)` in `kot.service` that `POST /orders/:orderId/send-to-kitchen` uses (see
[KOT creation](kitchen-kot-creation-and-routing.md)), in one transaction. There
is one place that makes KOTs, so numbering and station routing are written
once.

Seating uses `POST /tables/:tableId/seat` with an order id made on the phone (see [Tables](tables-floor-plan-and-status.md)), so it can wait in the outbox like a send;
reading the table's bill uses `GET /orders/:orderId`; the menu uses
`GET /menu/catalogue`.

```ts
captainSendBodySchema = z.object({
  sendId: z.uuid(), // made on the phone, one per Send tap
  lines: z
    .array(
      z.object({
        lineId: z.uuid(),
        variantId: z.uuid(),
        quantity: z.number().int().min(1).max(999),
        note: z.string().max(200).optional(),
        addons: z.array(
          z.object({
            addonId: z.uuid(),
            quantity: z.number().int().min(1).max(99),
          }),
        ),
        choices: z.array(z.uuid()),
      }),
    )
    .min(1),
  queuedAt: z.string(), // UTC time the captain tapped Send
});
```

## Data

| Table                                | Reads or writes | What changes                                        |
| ------------------------------------ | --------------- | --------------------------------------------------- |
| Order, OrderLine (+ addons, choices) | writes          | New lines with snapshots, `sentQuantity` = quantity |
| Kot, KotLine                         | writes          | One KOT per station                                 |
| DiningTable                          | writes          | Status eating                                       |
| AuditLog, Event, SyncOutbox          | writes          | One each                                            |

The `sendId` is saved in the `ClientRequest` table, with the answer, by
`runOnce` in `apps/server/src/lib/clientRequests.ts`, so a resend is
recognised and gets the saved answer.

## Live events

| Event             | Sent when                 | Screens that update                        |
| ----------------- | ------------------------- | ------------------------------------------ |
| `bill.item_added` | The dishes go on the bill | Counter (bill and open bills), owner today |
| `kot.created`     | The KOTs are made         | Kitchen New lane, with sound               |
| `table.status`    | The table turns eating    | Tables, other captain phones               |

The phone listens to `kot.status` (ready: buzz "Table T4 food ready"),
`dish.availability` (grey out), `table.*` and `payment.taken` (the table
turns free).

## Permissions

`bill.create` and `bill.edit` (the captain role), `table.manage` to seat.

## Rules and edge cases

- **One tap, one transaction:** the lines and their KOT are saved together, so
  a dish never reaches the bill without the kitchen, or the other way round.
- **Never twice:** `sendId` and `lineId`s are made on the phone. The server
  answers a repeat with the saved result.
- **Offline:** the phone keeps the outbox in its own storage, so closing the
  app does not lose it. Seats and sends go in the order they were tapped. The
  bar shows how many wait.
- **Seating while offline:** the phone makes the order id, seats the table on
  its own screen and queues the seat ahead of the send. If another device
  seated that table meanwhile, the seat gets 409 `table.occupied` with the
  existing order, and the phone asks the captain whether to add the dishes to
  it.
- **Sold out while offline:** when the resend meets a sold-out dish, or one
  outside its serving times, the whole send is refused (nothing half-saved) and
  the phone asks the captain to change or drop the dish, then sends again.
- **Prices:** the server's prices at the moment it saves are used, not the
  phone's copy.
- **Hidden by service style:** counter and token turns captains off; the
  phone shows "Captain orders need table service".
- **A table paid while the phone was offline:** the resend gets 409
  `order.closed`; the phone shows it and keeps the dishes so the captain can
  start a new bill.

## Done when

- [ ] A send makes lines and KOTs in one transaction.
- [ ] The same `sendId` twice saves once and answers the same result.
- [ ] A sold-out dish refuses the whole send with the dish named.
- [ ] Seats and sends queued offline go in order after reconnect, then the
      phone reloads tables and bills.
- [ ] A queued seat for a table seated meanwhile gets 409 with the existing
      order, and nothing is saved twice.
- [ ] `/send` and `/send-to-kitchen` make KOTs through the same service
      function (one test covers numbering for both).
- [ ] The kitchen gets `kot.created` and the counter `bill.item_added`.
- [ ] `kot.status` ready makes the captain phone alert for its table.

## Open questions

- **Where `sendId` is kept:** settled in the API review PR: the
  `ClientRequest` table (the id, the kind and the saved answer), written by
  `runOnce` in `lib/clientRequests.ts`.
- **An order taken in time but sent late:** serving times are checked when the
  send reaches the server, so an offline send made at 15:25 and arriving at
  15:35 is refused after a 15:30 end. Should it be judged by when the captain
  took it?
- **Do captains see prices?** The prototype shows them; confirm they should.
- **Which captain is "the table's captain"** for ready alerts: the one who
  seated it, or anyone who sent dishes?
