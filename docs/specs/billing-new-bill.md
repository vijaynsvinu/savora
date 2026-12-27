# New bill and adding dishes

| Key        | Value                                                                                                                                                             |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Billing (feature plan, Module 1, items 1, 3 and 4; combos from Module 2, item 10)                                                                                 |
| Build plan | 4.1b `feature/orders-create`, 4.1c `feature/orders-lines`, 4.1c2 `feature/orders-addons-combos`, 4.1d `feature/orders-line-changes`                               |
| Screens    | Counter `f-bill`, dish picker dialogs `menu-picker` and `menu-picker-phone`, phone bill `bill-phone`                                                              |
| Depends on | [Sign in](everyday-sign-in.md), [Start of shift](billing-shift-and-day-close.md), [Menu](menu-items-and-categories.md), [Floor plan](tables-floor-plan-editor.md) |
| Status     | Part built: opening a bill (4.1b), adding dishes with sizes, add-ons and combos (4.1c, 4.1c2), changing and removing a line (4.1d)                                |

## What it does

Every sale starts with one New bill button. The cashier picks what kind of
bill it is (table, token, parcel or delivery), then adds dishes by quick key,
number key or search. The bill updates on every screen at once, and its
totals are worked out by the same shared helper on the server and the screen.

## User flow

Starts from BUILD-NOTES "Flow: New bill and payment", first half, with the branches it leaves out.

```mermaid
flowchart TD
  n0[["Billing, counter (f-bill)"]]
  n1["Tap New bill, or press F1"]
  n0 --> n1
  s1{"Shift open?"}
  n1 --> s1
  s2[["Start of shift (common-shift)"]]
  s1 -->|No| s2
  s2 --> n2
  n2{"What kind of bill? (only those the service style offers)"}
  s3["App: Refuses a kind the style has turned off (an out-of-date screen)"]
  n2 -->|Turned off| s3
  s1 -->|Yes| n2
  n3["Search or pick a free table"]
  n2 -->|Table| n3
  t1{"Table already has a bill?"}
  n3 --> t1
  t2["App: Opens that bill instead"]
  t1 -->|Yes| t2
  n4["Set the number of guests"]
  t1 -->|No| n4
  n5["App: Next token number is given (guests asked if set)"]
  n2 -->|Token| n5
  n6["App: Token given, marked parcel"]
  n2 -->|Parcel| n6
  n7["Type phone, name and address"]
  n2 -->|Delivery| n7
  n8["App: The new bill opens on the right, and in open bills on every device"]
  n4 --> n8
  n5 --> n8
  n6 --> n8
  n7 --> n8
  t2 --> n9
  n8 --> n9
  n9["Add dishes: quick key, number key 1 to 0, or search by name or code"]
  o1{"Sizes, add-ons or combo choices?"}
  n9 --> o1
  o2["Pick them in the dialog, within each group's min and max"]
  o1 -->|Yes| o2
  q1{"Dish sold out, not served now, or bill closed elsewhere?"}
  o2 --> q1
  o1 -->|No| q1
  q2["App: Refuses and says why (sold out, not served now, or paid on Counter 2)"]
  q1 -->|Yes| q2
  q3["App: Line added with an amber not sent dot, totals update everywhere"]
  q1 -->|No| q3
  q4["Change quantity with minus, plus or a typed number, add a note, or take the line off"]
  q3 --> q4
  r1{"Already sent to the kitchen, and fewer dishes or another note?"}
  q4 --> r1
  r2["App: Refuses, a sent dish is cancelled with a reason"]
  r1 -->|Yes| r2
  q5(["Next: Send to kitchen, or Take payment"])
  r1 -->|No| q5
  r2 --> q5
```

Built so far (4.1b to 4.1d): the server opens and reads a bill, adds a dish
with its sizes, add-ons and combo choices, and changes or removes a line.
There is no screen yet. The server refuses a kind of bill the service style
does not offer.

1. Tap **New bill** (or press F1) on the counter.
2. Pick the kind of bill:
   - **Table:** search or pick a free table, then set the number of guests.
   - **Token:** the next token number is given, marked "eat here".
   - **Parcel:** the next token number is given, marked "parcel".
   - **Delivery:** type the customer's phone, name and address.
3. The new bill opens in the bill panel on the right, and in the open bills
   strip along the top.
4. Add dishes: tap a tile, press a quick key 1 to 0, pick a category tab, or
   search by name or short code. A dish with sizes, add-ons or combo choices
   opens a small dialog to pick them.
5. Change a line's quantity with − and +, or type a number (1 to 999) in the
   box between them. − at 1 takes an unsent line off. Add a note to a line.
6. Lines not yet sent to the kitchen show an amber dot and "not sent", and
   **Send to kitchen** shows how many items are waiting (see
   [KOT creation](kitchen-kot-creation-and-routing.md)).

## Data flow

### Open a new bill

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  participant UI as Counter (f-bill)
  participant API as POST /api/v1/orders
  participant SVC as orders.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Other counters, captain phones, Tables, owner phone
  P->>UI: New bill, picks Table T4 and 3 guests
  UI->>UI: Makes the order id (a UUID) on the device
  UI->>API: createOrderBodySchema (id, orderType, tableId, guests)
  API->>SVC: createOrder(staff, body)
  SVC->>DB: First: is this order id already saved?
  alt Order id already saved (a resend)
    SVC-->>UI: 200 the saved IOrder, nothing new is written
  else Service style does not offer this kind of bill
    SVC-->>UI: 409 service_style.not_allowed
  else No open shift
    SVC-->>UI: 409 shift.not_open, screen opens Start of shift
  else Table already has another open order
    SVC-->>UI: 409 table.occupied, screen opens that order instead
  end
  SVC->>DB: Transaction: Order, DiningTable (currentOrderId, status ordering), NumberSequence for a token, AuditLog, Event
  DB-->>SVC: Saved
  SVC-->>UI: 201 IOrder
  SVC-)RT: After commit: bill.created (no customer details), table.seated, table.status
  RT-)O: The bill shows in open bills, the table turns sage (ordering)
```

### Add a dish or change a line

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  participant UI as Counter (f-bill)
  participant API as POST /api/v1/orders/:orderId/lines
  participant SVC as orders.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Other screens with this bill open
  P->>UI: Taps Masala dosa
  UI->>UI: Shows the line at once, marked as saving
  UI->>API: addOrderLineBodySchema (lineId, variantId, quantity, note, addons, choices)
  API->>SVC: addOrderLine(staff, orderId, body)
  SVC->>DB: Read Order, then is this line id already saved?
  alt Line id already on this bill (a resend)
    SVC-->>UI: 200 the bill as it is, nothing is written
  end
  SVC->>DB: Read ItemVariant, PriceOverride, BranchItem, TaxRate, tax settings
  SVC->>DB: Read ItemAddonGroup, AddonGroup, Addon, ComboChoiceGroup, ComboChoiceOption, ComboComponent
  alt Order is billed or cancelled
    SVC-->>UI: 409 order.closed, screen shows who closed it
  else Picks break a group's min or max, or are not the dish's own
    SVC-->>UI: 400 validation.failed, the dialog stays open
  else Dish is sold out or hidden
    SVC-->>UI: 409 dish.unavailable
  else Dish is outside its serving times
    SVC-->>UI: 409 dish.not_served_now
  end
  SVC->>SVC: Snapshot name, categoryId, unit price for this order type, tax rate
  SVC->>SVC: calculateBillTotals from packages/shared
  SVC->>DB: Transaction: OrderLine (+ OrderLineAddon, OrderLineChoice), AuditLog, Event
  SVC-->>UI: 201 IOrder with new totals
  SVC-)RT: After commit: bill.item_added
  RT-)O: The line and totals appear in place
```

#### Change or remove a line

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  participant UI as Counter (f-bill)
  participant API as PATCH or DELETE /api/v1/orders/:orderId/lines/:lineId
  participant SVC as orderLineChanges.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Other screens with this bill open
  P->>UI: Presses plus, types a note, or takes the line off
  UI->>API: updateOrderLineBodySchema (quantity, note), or no body to remove
  API->>SVC: updateOrderLine or removeOrderLine
  SVC->>DB: Read Order and OrderLine
  alt The line already has these values, or is already removed (a resend)
    SVC-->>UI: 200 the bill as it is, nothing is written
  else Order is billed or cancelled
    SVC-->>UI: 409 order.closed
  else Fewer than were sent, another note, or removing a sent line
    SVC-->>UI: 409 line.sent
  end
  opt The quantity goes up
    SVC->>DB: Read ItemVariant, Addon, ItemAddonGroup, ComboChoiceOption, MenuItem, BranchItem, ComboComponent
    SVC-->>UI: 409 dish.unavailable or dish.not_served_now when it can't be sold
  end
  SVC->>DB: Transaction: OrderLine, Order.updatedAt, AuditLog, Event
  SVC-->>UI: 200 IOrder with new totals
  SVC-)RT: After commit: bill.item_changed
  RT-)O: The line and totals change in place
```

## API

| Method | Path                               | Permission    | Body                        | Answer           |
| ------ | ---------------------------------- | ------------- | --------------------------- | ---------------- |
| POST   | `/orders`                          | `bill.create` | `createOrderBodySchema`     | `201 IOrder`     |
| GET    | `/orders/:orderId`                 | `bill.create` | none                        | `IOrder`         |
| POST   | `/orders/:orderId/lines`           | `bill.edit`   | `addOrderLineBodySchema`    | `201 IOrder`     |
| PATCH  | `/orders/:orderId/lines/:lineId`   | `bill.edit`   | `updateOrderLineBodySchema` | `IOrder`         |
| DELETE | `/orders/:orderId/lines/:lineId`   | `bill.edit`   | none                        | `IOrder`         |
| GET    | `/menu/catalogue?orderType=parcel` | `menu.view`   | none                        | `IMenuCatalogue` |

The catalogue route belongs to the [menu spec](menu-items-and-categories.md);
billing reads it to draw tiles, quick keys and prices for the order type.

```ts
// packages/shared
// One strict shape for each order type: a field of another type is refused
createOrderBodySchema = z.discriminatedUnion('orderType', [
  { id, orderType: 'table', tableId, guests? }, // 1 to 99
  { id, orderType: 'token', guests? },
  { id, orderType: 'parcel' },
  // phone: 10 digits; name up to 80, address up to 300
  { id, orderType: 'delivery', customerPhone, customerName, deliveryAddress },
]); // id is made on the device, so a resend is safe (D6)

addOrderLineBodySchema = z.object({
  lineId: z.uuid(), // made on the device
  variantId: z.uuid(),
  quantity: z.number().int().min(1).max(999),
  note: z.string().max(200).optional(),
  addons: z.array(
    z.object({ addonId: z.uuid(), quantity: z.number().int().min(1).max(99) }),
  ),
  choices: z.array(z.uuid()), // ComboChoiceOption ids
});
// addons and choices can be left out. Each add-on is listed once (up to 200),
// and there are up to 200 choices

updateOrderLineBodySchema = z.object({
  quantity: z.number().int().min(1).max(999).optional(),
  note: z.string().max(200).nullable().optional(), // null or empty clears it
}); // at least one of the two

interface IOrder {
  id: string;
  orderType: TOrderType;
  status: TOrderStatus; // open, held, billed, cancelled
  table: { id: string; label: string } | null;
  guests: number | null;
  tokenNo: number | null;
  tokenKind: TTokenKind | null; // eat_here, parcel
  customer: IOrderCustomer | null; // see billing-customers-and-points
  deliveryAddress: string | null;
  lines: IOrderLine[];
  discounts: IOrderDiscount[]; // see billing-discounts
  totals: IBillTotals; // from calculateBillTotals
  tax: { gstScheme; priceMode; roundOff }; // as when the bill was opened
  unsentCount: number; // items waiting for Send to kitchen
  createdBy: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
}

interface IOrderLine {
  id: string;
  variantId: string;
  itemName: string; // snapshot, with the variant name ("Dosa, Ghee")
  unitPricePaise: number; // snapshot, add-ons and combo extras included
  taxRateBp: number; // snapshot
  quantity: number;
  sentQuantity: number;
  note: string | null;
  status: 'active' | 'cancelled';
  addons: { name: string; quantity: number; pricePaise: number }[];
  choices: { name: string; extraPricePaise: number }[];
}
```

## Data

| Table                                                  | Reads or writes | What changes                                                          |
| ------------------------------------------------------ | --------------- | --------------------------------------------------------------------- |
| Order                                                  | writes          | New row; `updatedAt` on every line change                             |
| OrderLine, OrderLineAddon, OrderLineChoice             | writes          | New lines with name, price and tax snapshots                          |
| DiningTable                                            | writes          | `currentOrderId` and status `ordering` (table bills)                  |
| NumberSequence                                         | writes          | `token` series, a period for each day, or one if restart daily is off |
| Shift                                                  | reads           | The open shift; its id goes on the order                              |
| ItemVariant, MenuItem, TaxRate, ComboComponent         | reads           | Name, price, tax rate                                                 |
| PriceOverride, BranchItem                              | reads           | Price for this branch and order type; sold out or hidden              |
| AddonGroup, Addon, ComboChoiceGroup, ComboChoiceOption | reads           | Check the picks are allowed (min and max)                             |
| AuditLog, Event                                        | writes          | In the same transaction (SyncOutbox comes with branch sync)           |

## Live events

| Event               | Sent when                                                | Screens that update                                    |
| ------------------- | -------------------------------------------------------- | ------------------------------------------------------ |
| `bill.created`      | A new order is saved                                     | Open bills strip, owner today, captain phones (tables) |
| `table.seated`      | A table bill is opened                                   | Tables floor plan and list, New bill table picker      |
| `bill.item_added`   | A line is added                                          | The bill wherever it is open, open bills amount        |
| `bill.item_changed` | A quantity or note changes, or an unsent line is removed | Same as above                                          |

Kitchen screens get no `bill.*` event (decision 186). Who closed a bill is
added to 409 `order.closed` with payment (4.7).
Every `bill.*` payload is `IOrderEvent` (`{ order, byName }`), so screens
replace the bill in place. The order in it has no customer contact or address;
a screen that needs them asks `GET /orders/:orderId`. A table bill also sends
`table.status`. Token screens and check-in kiosks get no live event until their
own feeds are built.

## Permissions

- `bill.create` opens a bill; `bill.edit` adds and changes lines. Captains
  use the same routes from the phone (see
  [captain orders](tables-captain-orders.md)).
- Without `bill.create` the New bill button is hidden.

## Rules and edge cases

- **Focus mode** (decision 142): the counter can take the whole display, with
  the bill panel still in view; Exit or Esc brings the menu back with the bill
  as it was. See [Focus mode](everyday-focus-mode.md).
- **Prices:** the unit price is the branch and order-type `PriceOverride` if
  there is one, else the variant price, plus add-ons and combo extras. It is
  copied onto the line, so later menu changes never alter this bill.
- **Add-ons and combo choices:** every add-on group offered on the dish is
  checked, so a group with a minimum can't be left out; an add-on taken twice
  counts twice. A combo's choice groups are checked the same way, and a combo
  with a sold out dish, fixed or picked, is refused. The line keeps the names
  and prices, and the dish's own tax rate covers them.
- **Tax settings:** the bill keeps the GST scheme, price mode and round-off
  it was opened with.
- **Totals:** always `calculateBillTotals` from `packages/shared`, with the
  price mode (with or without tax) and round-off from the tax settings. The
  screen shows its own preview with the same helper, then takes the server's
  answer.
- **Same dish again:** when a dish already has an unsent line with the same
  variant, add-ons, choices and no note, the screen raises that line with
  `PATCH .../lines/:lineId` (an absolute quantity, so a resend changes
  nothing). The server never merges on `POST .../lines`: each POST is one line
  with its own `lineId`, so a resent POST is recognised and saved once.
- **Quantity:** whole dishes, 1 to 999. An empty box goes back to the last
  number.
- **Sent lines:** a line's quantity can't go below `sentQuantity` here, and
  its note can't change (409 `line.sent`). Taking a sent dish off is a cancel
  with a reason (see [KOT creation](kitchen-kot-creation-and-routing.md),
  cancelled items).
- **More of a line** is checked like adding the dish: the size, add-ons and
  combo picks must still be offered, then sold out, hidden and serving times. The line keeps its price.
  Fewer, a new note or removing it works for a sold out dish too.
- **Removing the last line** leaves the bill open and the table taken.
- **One open order per table.** Opening a table that already has one opens
  that order.
- **Token numbers** come from the `token` series: one after the last, or the
  first number in Service style if that is higher. With restart daily on, the
  count starts again each day. A cancelled order keeps its
  token number (tokens are not tax invoices).
- **Two people on one bill:** every route is one small change (add a line,
  change a quantity), never "save the whole cart", so the server applies
  changes in the order they arrive and every screen shows the result.
- **A bill closed elsewhere:** any change to a billed or cancelled order gets
  `409 order.closed`, and the screen shows "This bill was paid on Counter 2".
- **Resends:** the order id and line ids are made on the device. A repeat of
  a saved id answers the saved order and writes nothing (needed for phones
  that were offline).
- **Hidden by service style:** the Table choice is hidden when the style is
  counter and token; Token and Parcel are hidden when it is table service.

## Done when

- [x] A table, token, parcel and delivery order can each be opened, with the
      right required fields refused when missing (400).
- [x] No open shift gives 409 `shift.not_open`.
- [x] A table with an open order gives 409 `table.occupied`.
- [x] Token numbers count up per calendar day (business day from 4.9) from the
      first number in Service style (1 until changed), with no repeats under 20 orders made at the same moment.
- [x] The line snapshot keeps the old price after the menu price changes.
- [x] Parcel price overrides apply to parcel orders only.
- [x] A sold-out dish gives 409 `dish.unavailable`.
- [x] A dish or combo outside its serving times gives 409
      `dish.not_served_now`.
- [x] Add-on and combo picks outside the group's min and max are refused.
- [x] Totals match `calculateBillTotals` for inclusive and exclusive prices.
- [x] Sending the same order id or line id twice saves it once, including a
      table order (the resend answers 200, not 409 `table.occupied`).
- [x] A resent quantity change (PATCH) leaves the quantity as set, never
      added twice.
- [x] A billed order refuses every change with 409 `order.closed`.
- [x] Each change writes one AuditLog row and one Event, and a failed change
      writes neither.
- [x] `bill.created`, `table.seated`, `bill.item_added` and
      `bill.item_changed` reach a second connected device with the order, without customer contact or
      address.

## Open questions

- **Bill number series per order type.** Feature plan item 1 says "each type
  has its own bill number series", but `NumberSequence` has one `bill`
  series. Separate series per order type, or one series?
- **Changing the order type** of an open bill (the dropdown in the bill
  header): which changes are allowed (table to parcel?), and are the line
  prices worked out again for the new type?
- **Delivery orders and the kitchen.** BUILD-NOTES sends token, parcel and
  delivery KOTs after payment, but delivery is often paid on arrival. When
  does a delivery KOT go?
