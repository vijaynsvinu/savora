# Restaurant app: build notes

These notes go with the clickable prototype "Restaurant app prototype, clean". The prototype is the source of truth for how each screen looks. These notes give the flows, the data each flow needs, and the rules, so the app can be built to match.

- Screen ids in brackets, like (f-bill), are the ids used in the prototype. Open the prototype, go to "All screens and flows", and tap a screen to see it.
- "Prototype only" pages (All screens, Flows, Phone app preview) are not part of the real app.
- Placeholders like [Restaurant name], [Phone number] and [GSTIN] stand for the real details, set in Settings, Business and tax.

## App menu (computer and tablet)

| Section  | Items                                                                                                                                                                                                                        |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Billing  | Counter (f-bill), Tables (f-tables, hidden when service style is counter only), Bills today (bill-today), Day close (common-close). Take payment (f-pay) opens from a bill, it is not in the menu.                           |
| Kitchen  | Kitchen screen (f-kitchen), Token screen (f-tokens, hidden when service style is table only)                                                                                                                                 |
| Menu     | Items (menu-items), Combos (menu-combos)                                                                                                                                                                                     |
| Stock    | Stock, Purchases, Suppliers, Count and wastage, Reorder and costing                                                                                                                                                          |
| Staff    | Team, Roles, Shifts and roster, Attendance, Check-in kiosk (f-checkin), Leave and advances, Payroll                                                                                                                          |
| Reports  | Dashboard, Sales, Expenses, Cash book, GST, Profit and loss                                                                                                                                                                  |
| Settings | Business and tax, Service style (f-service), Floor plan (f-layout), Bill design (f-billdesign), Payslip design (f-payslipdesign), Numbering, Printers, Devices, Staff and kitchen rules, Theme and colours, Backups, Updates |

On computers and tablets, the side menu shows the sections, and the pages of the open section show as tabs under the header. On phones the menu is a drawer from the left whose sections fold open to their pages, with a bottom bar for Billing, Tables (or Tokens), Kitchen, Reports and More.

## Phone app

Captain order (f-captain), Owner today (f-owner), Sold out items (f-soldout), Add expense (f-expense), plus the phone screens listed under "All screens and flows".

## Look and spacing

- Colours: page #F4F4F1, cards #FFFFFF with a 1 px #E5E5DF line, text #141414, buttons black #141414 with white text, soft sage panels #ECEFE2. Dark mode: page #0F0F0E, cards #181817, buttons #ECECE4 with dark text.
- Corners: cards 12 px, buttons and fields 8 px. No shadows on cards.
- Spacing steps: 4, 8, 12, 16, 24 px. Page padding 24 px on computers, 16 px on phones. Card padding 18 px (14 px on phones). Gap between cards 16 px (12 px on phones).
- One detail row style everywhere: label on the left in grey, value on the right, 10 px top and bottom, thin line between rows.
- Tables turn into one card per row on phones, with the label beside each value.
- List search: there is no search in the top bar. Every long list (cards, detail rows or a table) has a search icon at the right end of its own heading row, next to its filters. Tapping it turns that row into a search box the full width of the list. It filters only that list as you type, shows how many match, and shows a friendly line when nothing matches. Enter opens the first match; Esc or the cross closes it and shows the full list again. Billing keeps its dish search box, because finding dishes is the main job there.
- Menu: on computers and tablets the side menu shows sections only, and each section's pages show as tabs under the header. On phones the menu is a drawer with sections that fold open.
- Desktop sizes: header 56 px, section tabs 40 px, side menu 216 px, buttons 36 px (44 px for the main pay buttons), page padding 24 px at the top, 28 px at the sides and 32 px at the bottom (Billing keeps 20 px top and bottom so the bill fits), card padding 20 px top and bottom and 22 px at the sides, 20 px between sections and 18 px between cards and form columns, 14 px between a card's heading and its content, 7 px between a label and its box, table cells 13 px by 16 px with 22 px at the outer edges. When a table sits in a narrow card and would not fit, its cells use 8 px side padding and the headings may wrap, so nothing is cut off. Keep this breathing space everywhere; save room by arranging cards, not by squeezing them. On phones, a toolbar's leading text sits on its own line above its buttons. Each screen must fit a 1280 x 620 window (a 1080p laptop at 150% scaling) without anything cut off. On Billing the page itself does not scroll: the middle part (open bills and quick keys) scrolls on its own, and the bill panel on the right is the full height of the window, with its item list scrolling inside it, so the total and pay buttons always stay in view.
- Scrollbars: no scrollbar is ever visible, on phones or computers. Scrolling still works by touch, wheel, trackpad and keys. Where a list or strip has more content hidden, its edge fades softly (left, right, top or bottom) so people can tell there is more; the fade goes away at the end. A mouse wheel over a side-scrolling strip (open bills, category pills, section tabs) moves it sideways. A screen that redraws keeps each list where the user had scrolled it.
- Bill lines: each line has − and + with a box between them that takes a typed number (up to 999). Tapping the box selects the number so typing replaces it; Enter or tapping away confirms. An empty box goes back to the last number; − at 1 takes the line off. This works on the phone bill too.
- Billing on computers: the bill header shows the order type (Dine-in, Takeaway, Parcel and so on) as a small dropdown on the right, so the item lines get more room. Note, Discount, Split and Hold sit in one row just above the totals and never scroll away. Lines not yet sent to the kitchen have a small amber dot, and Send to kitchen shows how many items are waiting. The Total row shows the item count. The phone bill keeps its own layout.
- Settings pages on computers: cards sit in two columns that fill the width, like Backups, so most of the settings show without scrolling and there is little blank space. Each card keeps its title on top. Short cards stack in each column so both columns end at about the same height. Wide content (the Service style comparison table, wide tables, previews) takes the full width. Editors such as the item editor use a main and side arrangement: the main cards (Basics, Variants) on the left, wider, and side cards (Recipe, cost) on the right. Save and Discard sit in a bar that stays at the bottom of the window. Service style shows the three styles as cards, then a table comparing what each style turns on, then Tokens and Tables details.
- Back button: one style everywhere, a 36 px square button with a left arrow, to the left of the page title. Above the title a small line shows where you are, like "Billing › Counter". On phones it takes the place of the menu button on pages opened from another page.
- Status colours: free dashed outline, ordering sage, eating white, food ready green, wants bill yellow, late red.

## Live updates (real time)

The app must work like a chat app: when anyone does something on one device, every other device shows it at once, with no refresh button.

**How to build it**

- One main computer at the restaurant runs the app's server and database. Counters, the kitchen screen, the token screen and staff phones connect to it over the restaurant Wi-Fi and keep a live two-way connection open (WebSocket).
- Every change is saved first as an event with a number that always goes up, then pushed to every connected device within a second.
- It keeps working on Wi-Fi when the internet is down. The cloud copy and the owner phone outside the restaurant get the same events through the outside connection when the internet is up.
- A device that drops off shows "Offline" and keeps its own changes waiting. When it comes back, it sends them, then asks for every event after the last number it saw, so nothing is missed.
- Screens update in place: a new kitchen ticket slides in with a sound, a table changes colour, a bill shows the new items, numbers on the owner phone tick up. Show a small pop-up such as "Imran K sent KOT 118 for table T6", which people can turn off.
- If two people change the same bill, the main computer applies the changes in the order they arrive and every screen shows the result. A paid or closed bill locks on every device at once, and anyone still on it sees "This bill was paid on Counter 2".
- Show who is connected (counters, kitchen screen, captain phones, owner phone) under the Live button in the header.
- Version 1 is one server, and Redis is not part of any version. What to check if more than one server ever shares one database is in [decisions](decisions.md#more-than-one-server-later-dec-24-2026).

**Events and the screens they update**

| Event                                            | Sent by                                    | Updates                                                                     |
| ------------------------------------------------ | ------------------------------------------ | --------------------------------------------------------------------------- |
| bill.created, bill.item_added, bill.item_changed | Counter, captain phone                     | Billing open bills, table colour, owner today                               |
| bill.cancelled                                   | Counter                                    | Bills today, owner today, cash book, day close                              |
| kot.created                                      | Counter, captain phone, payment of a token | Kitchen New lane (with sound), table colour                                 |
| kot.status (cooking, ready, picked up)           | Kitchen screen                             | Kitchen lanes, table colour, token screen, captain phone                    |
| table.status, table.seated, table.moved          | Counter, captain phone                     | Tables floor plan and list, New bill table picker                           |
| payment.taken                                    | Counter                                    | Bill closes everywhere, table turns free, owner today, cash book, day close |
| dish.availability                                | Phone or counter                           | Billing tiles, captain phone, menu items                                    |
| staff.checkin, staff.checkout                    | Check-in kiosk                             | Staff team, attendance, owner today, side menu count                        |
| expense.added                                    | Phone                                      | Expenses, cash book, owner today                                            |
| layout.saved, setting.changed, design.saved      | Settings                                   | Every device, at once                                                       |
| business.changed                                 | Settings                                   | Business and tax settings, bill preview                                     |
| device.changed                                   | Settings, Devices                          | The Devices list and who is connected                                       |
| menu.changed                                     | Menu                                       | Billing tiles, captain phone, menu items and categories                     |
| printer.changed                                  | Settings                                   | Printer and station settings on other devices                               |
| shift.opened                                     | Start of shift                             | Counters (billing unlocks), owner today                                     |

The full list, with every event the specs add, what each one carries and the screens that react, is the [live event catalogue](rules/live-events.md).

## Flow: New bill and payment

**Who:** Cashier at the counter

**Why:** Every sale starts here. One New bill button covers tables, tokens, parcels and delivery.

```mermaid
flowchart TD
  n0[["Billing, counter (f-bill)"]]
  n1["Tap New bill, or press F1"]
  n0 --> n1
  n2{"What kind of bill?"}
  n1 --> n2
  n3["Search or pick a free table"]
  n2 -->|Table| n3
  n4["Set the number of guests"]
  n3 --> n4
  n5["App: Next token number is given"]
  n2 -->|Token| n5
  n6["App: Token given, marked parcel"]
  n2 -->|Parcel| n6
  n7["Type phone, name and address"]
  n2 -->|Delivery| n7
  n8["App: The new bill opens on the right"]
  n4 --> n8
  n5 --> n8
  n6 --> n8
  n7 --> n8
  n9["Add dishes: quick key, number key 1 to 0, or search by name or code"]
  n8 --> n9
  n10{"When does the kitchen get it?"}
  n9 --> n10
  n11["Tap Send to kitchen, a KOT prints"]
  n10 -->|"Table, delivery, or pay later"| n11
  n12["App: Sent after payment"]
  n10 -->|"Token or parcel, pay first"| n12
  n13[["Take payment, inside billing (f-pay)"]]
  n11 --> n13
  n12 --> n13
  n14["Pick UPI, cash, card or split. Cash shows the change."]
  n13 --> n14
  n15["App: Prints the bill, sends WhatsApp bill if asked, opens the next bill"]
  n14 --> n15
  n16(["Table is free again and today's sales go up"])
  n15 --> n16
```

**Data:** Bill: id, kind (table, token, parcel, delivery), table or token number, guests, customer, items (dish code, qty, note, sent qty), discount, status (open, held, billed, cancelled; the numbered bill is paid or cancelled), payments.

**Rules:**

- Token numbers start again each day from the number in Service style.
- A held bill stays in Open bills, marked Held.
- Items not yet sent to the kitchen show "not sent".

## Flow: Table service with a captain

**Who:** Captain on the phone, kitchen, cashier

**Why:** Orders are taken at the table and reach the kitchen and the bill at the same time.

```mermaid
flowchart TD
  n0["Guests arrive"]
  n1[["Tables, floor plan (f-tables)"]]
  n0 --> n1
  n2["Find the table by search, or tap it. Set guests, then Seat."]
  n1 --> n2
  n3[["Captain order, phone (f-captain)"]]
  n2 --> n3
  n4["Search by name or code, add dishes, tap Send"]
  n3 --> n4
  n5["App: A KOT goes to the kitchen New lane, and the dishes go on the table's bill"]
  n4 --> n5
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

**Data:** Table: id, area, seats, shape, position, status (free, ordering, eating, food ready, wants bill, late), guests, open bill id.

**Rules:**

- Table colours: free dashed, ordering sage, eating white, food ready green, wants bill yellow, late red.
- A table order is late after 20 minutes in the kitchen.

## Flow: Counter and token

**Who:** Cashier, kitchen, customer

**Why:** Pay first, then the kitchen cooks and the token screen calls the number.

```mermaid
flowchart TD
  n0[["Billing (f-bill)"]]
  n1["New bill, then Token or Parcel"]
  n0 --> n1
  n2["Add dishes"]
  n1 --> n2
  n3[["Take payment (f-pay)"]]
  n2 --> n3
  n4["App: KOT goes to the kitchen with the token number"]
  n3 --> n4
  n5[["Kitchen screen (f-kitchen)"]]
  n4 --> n5
  n6["Cook taps Ready, or Call token"]
  n5 --> n6
  n7[["Token screen (f-tokens)"]]
  n6 --> n7
  n8["App: The number shows big under Now calling"]
  n7 --> n8
  n9(["Customer collects. Kitchen taps Picked up."])
  n8 --> n9
```

**Data:** Token: number, bill id, kind (eat here, parcel), status (being made, ready, collected).

**Rules:**

- Only shown when Service style is Counter and token, or Both.

## Flow: Kitchen ticket

**Who:** Cooks

**Why:** Three lanes keep every order in view from arrival to pick up.

```mermaid
flowchart TD
  n0["App: A KOT arrives in New"]
  n1{"Waiting 20 minutes or more?"}
  n0 --> n1
  n2["App: Card turns black and shows Late"]
  n1 -->|Yes| n2
  n3["App: Normal card"]
  n1 -->|No| n3
  n4["Start cooking moves it to Cooking"]
  n2 --> n4
  n3 --> n4
  n5["Tap dishes to tick them off"]
  n4 --> n5
  n6["Ready moves it to Ready to serve"]
  n5 --> n6
  n7{"Token or table?"}
  n6 --> n7
  n8["App: Number shows on the token screen"]
  n7 -->|Token| n8
  n9["App: Table shows Food ready"]
  n7 -->|Table| n9
  n10["Picked up removes it"]
  n8 --> n10
  n9 --> n10
  n11(["Recall last brings back a ticket picked up by mistake"])
  n10 --> n11
```

**Data:** KOT: number, bill id, station (main kitchen, tandoor, juice counter), lane (new, cooking, ready), items with done marks, time in.

**Rules:**

- Make now adds up every dish still to cook, by station.
- Station filter shows only that station's tickets.

## Flow: Floor plan editor

**Who:** Owner or manager

**Why:** Set where tables are and how many seats each has.

```mermaid
flowchart TD
  n0[["Settings, floor plan (f-layout)"]]
  n1["Add table, or tap a table"]
  n0 --> n1
  n2["Drag to move, or nudge with the arrows"]
  n1 --> n2
  n3["Set seats from 1 to 12 and the shape: square, round or long"]
  n2 --> n3
  n4{"Does the table have guests now?"}
  n3 --> n4
  n5["App: It cannot be removed"]
  n4 -->|Yes| n5
  n6["Remove is allowed"]
  n4 -->|No| n6
  n7["Save layout"]
  n5 --> n7
  n6 --> n7
  n8[["Tables (f-tables)"]]
  n7 --> n8
  n9(["Tables screen shows the new layout"])
  n8 --> n9
```

**Data:** Layout: areas, each with tables (id, seats, shape, x, y, width, height). Positions are saved in plan units, not pixels.

**Rules:**

- Cancel throws away changes since the last save.

## Flow: Sold out items

**Who:** Kitchen or counter, on the phone

**Why:** Stop selling a dish in two taps.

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
  n4(["It turns back on by itself when the time ends"])
  n3 --> n4
```

**Data:** Dish availability: dish code, off until (time, end of day, or none).

**Rules:**

- Turn all back on clears every switch.

## Flow: Staff check-in

**Who:** Every staff member

**Why:** Attendance and pay come from these times.

```mermaid
flowchart TD
  n0[["Staff check-in kiosk (f-checkin)"]]
  n1["Search name or staff ID, tap your name"]
  n0 --> n1
  n2["Type your 4 number PIN"]
  n1 --> n2
  n3{"Already checked in?"}
  n2 --> n3
  n4["App: Check in time saved"]
  n3 -->|No| n4
  n5["App: Check out time saved"]
  n3 -->|Yes| n5
  n6[["Staff, attendance (staff-attendance)"]]
  n4 --> n6
  n5 --> n6
  n7(["Payroll uses the hours"])
  n6 --> n7
```

**Data:** Attendance: staff id, date, in time, out time, late minutes.

**Rules:**

- Wrong PIN three times locks the name for 5 minutes.

## Flow: Add expense

**Who:** Owner or cashier, on the phone

**Why:** Money paid out goes in quickly, so day close matches.

```mermaid
flowchart TD
  n0[["Add expense, phone (f-expense)"]]
  n1{"Is it a usual one?"}
  n0 --> n1
  n2["Tap it, the amount fills in"]
  n1 -->|Yes| n2
  n3["Type the amount, pick what for"]
  n1 -->|No| n3
  n4["Pick cash, UPI or card. Photo of the bill is optional."]
  n2 --> n4
  n3 --> n4
  n5["Save"]
  n4 --> n5
  n6(["Shows in cash book, day close and owner's today"])
  n5 --> n6
```

**Data:** Expense: what for, amount, paid by, time, who, photo.

**Rules:**

- Usual ones are made from the last 30 days of repeats.

## Flow: Service style

**Who:** Owner, once at setup

**Why:** The same app fits table restaurants, counters, or both.

```mermaid
flowchart TD
  n0[["Settings, service style (f-service)"]]
  n1{"Which style?"}
  n0 --> n1
  n2["App: Tables, floor plan and captain phones on. Token screen off."]
  n1 -->|Table service| n2
  n3["App: Tables and captains off. Tokens and token screen on. Pay first."]
  n1 -->|Counter and token| n3
  n4["App: Everything on"]
  n1 -->|Both| n4
  n5(["Menus and New bill choices change on every device"])
  n2 --> n5
  n3 --> n5
  n4 --> n5
```

**Data:** Setting: service style, first token number, reset tokens daily, token screen on, pay first, ask guests.

## Flow: Live updates on every device

**Who:** Everyone, all the time

**Why:** Like a chat app: when one person does something, every other screen shows it at once, with no refresh.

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
  n10["App: When back, it sends them and gets what it missed"]
  n9 --> n10
  n11["App: Nothing to do"]
  n8 -->|No| n11
  n12(["Everyone sees the same thing within a second"])
  n10 --> n12
  n11 --> n12
```

**Data:** Event: number (always going up), time, device, person, type (like bill.item_added, kot.created, kot.status, table.status, dish.availability, payment.taken, staff.checkin, setting.changed), and what changed.

**Rules:**

- Works on the restaurant Wi-Fi even when the internet is down.
- Two people changing the same bill: the main computer applies the changes in the order they arrive, and both screens show the result.
- A paid or closed bill is locked on every device at once.

## Flow: Bill and payslip design

**Who:** Owner

**Why:** Make the printed bill and payslip look the way you want.

```mermaid
flowchart TD
  n0[["Settings, bill design (f-billdesign)"]]
  n1["Pick a ready layout"]
  n0 --> n1
  n2["Turn sections on or off, move them up or down"]
  n1 --> n2
  n3["Change paper size and text size, edit the thank you note"]
  n2 --> n3
  n4["App: The preview changes as you go"]
  n3 --> n4
  n5["Print a test, then Save"]
  n4 --> n5
  n6[["Settings, payslip design, works the same way (f-payslipdesign)"]]
  n5 --> n6
  n7(["Every bill and payslip uses the saved design"])
  n6 --> n7
```

**Data:** Design: kind (bill, payslip), paper, text size, sections in order with on or off and their options.

**Rules:**

- The bill must keep the GST details when GST is on.

## Bill design and payslip design settings

Both use the same editor. On computers it has three panes that fit the window: the list of sections on the left (each with an on or off switch), the live preview in the middle, and the settings on the right. Tap a section in the list or tap that part of the preview to pick it; the right pane then shows its switch, Move up and Move down, and its own options, followed by the ready layouts, paper and text size. On phones it is one column with Edit and Preview tabs.

- Bill sections: Logo, Name and address, GSTIN and FSSAI, Bill number date and table, Customer, Items (rate, HSN code, item notes), Tax (one line, or CGST and SGST), Total, Amount in words, Paid by, UPI QR code (only on unpaid bills), Thank you note. Papers: 58 mm, 80 mm, A4.
- Payslip sections: Logo and business name, Employee details (staff ID, joining date), Pay period and days, Attendance summary (numbers or calendar strip), Earnings (overtime line), Deductions, Advance recovered, Net pay (box or plain), Net pay in words, Leave balance, Signature lines, Footer note. Papers: A4, A5, Phone (for WhatsApp).
