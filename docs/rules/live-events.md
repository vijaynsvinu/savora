# Live event catalogue

Every live event, what it carries, who sends it and which screens react. It
extends the events table in [BUILD-NOTES](../BUILD-NOTES.md#live-updates-real-time)
and the event list in the specs index (`docs/specs/README.md`, "Live events");
where they name an event, this page uses the same name and the same senders.

## How every event works

- An event is saved as a numbered `Event` row in the same transaction as the
  change, then sent to the branch's Socket.IO room after the commit
  (`saveAndEmitEvent`, built). A change that rolls back sends nothing.
- Devices receive `ILiveEvent { seq, branchId, type, payload, createdAt }`.
  `seq` always goes up. A device that reconnects sends its waiting outbox
  changes, then reloads its screen's data; it never replays missed events
  (decision 128).
- Events are kept for 7 days (decision 123), only to look into problems; no
  device reads them back.
- **The payload is the new state** the screens need, so a screen updates in
  place without asking again. Ids are UUIDs, money is paise, times are UTC.
- A payload never holds a secret (PIN, password, token), another branch's
  data, or more than the narrow stream for the token screen and the kiosk.
- **Who hears what** (security review, 29 Dec 2026): a counter, captain or owner
  phone connects only with a signed-in person, and hears what that person may
  see. `bill.*` and `payment.*` go only to people with `bill.create`;
  `device.changed` only to `device.manage` and the device itself; a
  `setting.changed` for `discount.limits` or `network.*` carries the key and
  version only. Everything else goes to the whole branch. See
  [live updates](../specs/everyday-live-updates.md#permissions).
- An event marked **new** is not yet in `LIVE_EVENT_TYPES`. The pull request
  that builds the feature adds it there, to the BUILD-NOTES table and here.
- Pop-ups like "Imran K sent KOT 118 for table T6" come from the event, and
  each device can turn them off.
- A module never uses Socket.IO's `io` itself: events leave only through
  `emitToBranch`, and a blocked device or a signed-out person is cut off only
  through `disconnectDevice` or `disconnectStaff`. That keeps
  any later way of sharing events between servers in one place (no Redis; see
  [decisions](../decisions.md#more-than-one-server-later-dec-24-2026)).

## Billing

| Event               | Status | Sent when                                          | Payload                                                       | Screens that react                                                                                   |
| ------------------- | ------ | -------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `bill.created`      | Built  | A new order (table, token, parcel, delivery) opens | `IOrderEvent`                                                 | Open bills strip, table colour, owner today                                                          |
| `bill.item_added`   | Built  | Dishes are added (counter or captain)              | `IOrderEvent`                                                 | That bill on every screen, open bills amount, owner today                                            |
| `bill.item_changed` | Built  | A quantity, note or line is changed or removed     | `IOrderEvent`                                                 | That bill, open bills amount                                                                         |
| `bill.updated`      | Built  | Hold, resume, customer, discount, order type       | `IOrderEvent`                                                 | That bill, open bills strip (Held mark)                                                              |
| `payment.taken`     | Built  | A bill is issued and paid                          | `IPaymentTakenPayload`                                        | Bill locks everywhere, table turns free, owner today, cash book, day close, token screen (pay first) |
| `bill.cancelled`    | New    | A paid bill or an open order is cancelled          | `{ orderId, billId \| null, billNo \| null, reason, byName }` | Bills today, owner today, cash book, day close, table colour                                         |
| `bill.sent`         | New    | The bill is sent on WhatsApp                       | `{ billId, sentAt }`                                          | Bills today                                                                                          |
| `shift.opened`      | Built  | Start of shift                                     | `{ shiftId, openedByName }`                                   | Counters (billing unlocks), owner today                                                              |
| `shift.closed`      | New    | Day close                                          | `{ shiftId, expectedCashPaise, countedCashPaise }`            | Counters (billing locks), owner today, cash book                                                     |

Every `bill.*` event, and `payment.taken` when it is built, carries amounts:
kitchen screens, token screens and kiosks get none of them (decision 186).

```ts
// The order as the bill panel shows it. It reaches many devices, so it has no
// customer contact or address: GET /orders/:orderId answers those.
interface IOrderEvent {
  order: Omit<IOrder, 'customer' | 'deliveryAddress'>; // billing-new-bill.md
  byName: string; // "Imran K", for the pop-up
}

interface IPaymentTakenPayload {
  orderId: string;
  billId: string;
  billNo: string;
  totalPaise: number;
  methods: ('cash' | 'upi' | 'card')[];
  tableId: string | null; // the table that turns free
  tokenNo: number | null;
  paidOnDeviceName: string; // "Counter 2", for "This bill was paid on Counter 2"
}
```

## Kitchen and tokens

| Event          | Status | Sent when                                               | Payload                | Screens that react                                                               |
| -------------- | ------ | ------------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------- |
| `kot.created`  | Built  | Send to kitchen, a captain's send, or a pay-first token | `IKotEvent`            | Kitchen New lane (with sound when on), table colour, token screen                |
| `kot.status`   | Built  | Cooking, ready, picked up, recall, a dish ticked, late  | `IKotEvent`            | Kitchen lanes, table colour, token screen, the captain's phone ("T4 food ready") |
| `token.called` | New    | The cook calls a ready token again                      | `{ tokenNo, orderId }` | Token screen (Now calling)                                                       |

```ts
interface IKotEvent {
  kot: IKot; // docs/specs/kitchen-kot-creation-and-routing.md
  isLate: boolean;
  byName: string;
}
// The token screen gets only { tokenNo, lane } for token orders, never dishes or prices.
```

## Tables

| Event          | Status | Sent when                      | Payload                                             | Screens that react                                          |
| -------------- | ------ | ------------------------------ | --------------------------------------------------- | ----------------------------------------------------------- |
| `table.status` | Built  | The worked-out colour changes  | `{ tableId, status, orderId \| null }`              | Tables plan and list, New bill table picker, captain phones |
| `table.seated` | Built  | Guests are seated              | `{ tableId, orderId, guests, captainName }`         | Tables, New bill table picker, captain phones               |
| `table.moved`  | Built  | A party moves to another table | `{ fromTableId, toTableId, toTableLabel, orderId }` | Tables, open bills label, kitchen tickets (table name)      |
| `layout.saved` | Built  | The floor plan editor saves    | `IFloorPlan`                                        | Every device showing tables                                 |

`table.status` is sent by whatever changed the colour (a seat, a send, a KOT
move, a pre-bill, a payment, a cancel, a move), in the same transaction, so
the plan never lags behind the bill.

## Menu and stock

| Event               | Status | Sent when                                           | Payload                                                                                                                                              | Screens that react                               |
| ------------------- | ------ | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `dish.availability` | Built  | Sold out, back on, or a sold-out time ends          | `{ itemId, isAvailable, unavailableUntil \| null }`                                                                                                  | Billing tiles, captain phones, menu items        |
| `menu.changed`      | Built  | Items, prices, categories, add-ons or combos change | `{ kind: 'category' \| 'item' \| 'addon_group' \| 'catalogue', ids: string[] }` (screens reload those; `catalogue`, from an import, means all of it) | Billing catalogue, captain phones, menu screens  |
| `stock.changed`     | New    | A purchase, sale, wastage, count or adjustment      | `{ materialIds: string[], lowStock: string[] }`                                                                                                      | Stock list, low stock, owner today "Needs you"   |
| `purchase.saved`    | New    | A purchase or market buy is saved                   | `{ purchaseId, supplierName, totalPaise, paidPaise }`                                                                                                | Purchases, suppliers owed, cash book (cash buys) |

## Staff

| Event                | Status | Sent when                                | Payload                                    | Screens that react                                                               |
| -------------------- | ------ | ---------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------- |
| `staff.checkin`      | Built  | Check in at the kiosk or phone           | `{ staffId, name, staffCode, at, isLate }` | Staff team, attendance, owner today, side menu count                             |
| `staff.checkout`     | Built  | Check out                                | `{ staffId, name, staffCode, at }`         | The same                                                                         |
| `staff.changed`      | New    | A profile, role or status changes        | `{ staffId, status }`                      | Team, kiosk list, sign-in list; the server drops a deactivated person's sessions |
| `attendance.changed` | New    | A manager fixes attendance               | `{ staffId, date }`                        | Attendance, payroll draft                                                        |
| `roster.published`   | New    | The weekly roster is published           | `{ weekStart }`                            | Roster, staff phones                                                             |
| `leave.changed`      | New    | A request is made, approved or cancelled | `{ leaveRequestId, staffId, status }`      | Leave, approvals, the person's phone                                             |
| `payroll.changed`    | New    | A run is worked out, finalised or paid   | `{ payrollRunId, month, status }`          | Payroll, payslips                                                                |

The kiosk gets only name, staff code and in or out, on its own narrow stream.

## Expenses, settings, devices and the system

| Event                  | Status | Sent when                                                 | Payload                                                                                       | Screens that react                                                                          |
| ---------------------- | ------ | --------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `expense.added`        | Built  | An expense is added (also salary and supplier payments)   | `{ expenseId, categoryName, amountPaise, method }`                                            | Expenses, cash book, owner today, day close (cash)                                          |
| `expense.changed`      | New    | An expense is edited or deleted                           | `{ expenseId }`                                                                               | The same                                                                                    |
| `setting.changed`      | Built  | Any setting is saved                                      | `{ key, value, version }`; no `value` for `discount.limits` and `network.*` (screens re-read) | Every device, at once (menus, service style, theme)                                         |
| `business.changed`     | Built  | Business, branch or GST rates are saved                   | `{ kind: 'business' \| 'branch' \| 'tax_rates' }`                                             | Business and tax settings, bill preview                                                     |
| `design.saved`         | Built  | Bill or payslip design is saved                           | `{ kind: 'bill' \| 'payslip' }`                                                               | Design editors, print previews                                                              |
| `device.changed`       | Built  | A device asks to join, or is approved, blocked or changed | `IDevice`                                                                                     | Devices list (`device.manage` only) and the device itself; a blocked device is disconnected |
| `notification.created` | New    | A notification is raised                                  | `INotification` (for that person or everyone)                                                 | Notification bell and list                                                                  |
| `notification.read`    | New    | A notification is read                                    | `{ notificationId, staffId }`                                                                 | The same person's other devices                                                             |
| `printer.alert`        | New    | A printer fails or falls back to the backup               | `{ printerName, stationName \| null, kotNo \| null, message }`                                | Counter banner, notifications                                                               |
| `printer.changed`      | Built  | Printers or stations are saved                            | `{ kind: 'printer' \| 'station', ids }`                                                       | Settings on other devices                                                                   |
| `system.maintenance`   | New    | A restore or update is about to start                     | `{ reason, startsAt }`                                                                        | Every device shows "Back in a moment"                                                       |
| `system.restored`      | New    | The server is back after a restore                        | `{ restoredAt }`                                                                              | Every device reloads its data                                                               |
| `system.updated`       | New    | An update ended: passed, cancelled or rolled back         | `{ version }`                                                                                 | Every device reconnects, sends its outbox and reloads                                       |
| `totals.updated`       | New    | Report totals are filled or refreshed                     | `{ from, to, failedDays }`                                                                    | Dashboards, owner today, open reports reload                                                |

## Not saved as events

- **Who is connected** (`presence`) is sent once joins and leaves settle (about
  one second), but never saved, because it is only true right now.
- **Report totals progress** (`totals.progress`) goes only to the socket of the
  person who started the refresh, and is never saved.
- **Pop-up settings** stay on each device.
