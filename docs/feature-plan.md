# Restaurant management app: feature plan

_Last updated Dec 25, 2026._

## Summary

Savora is a local-first restaurant management app for a food hotel (no accommodation yet). One PC at the restaurant holds the data and runs the server. Staff use the web app or the React Native mobile app over the restaurant Wi-Fi, and the owner can also reach it over the internet. The app covers counter billing, menu, kitchen orders, inventory, staff, expenses and reports. It is built for several branches and 9 languages from day one, even though it starts with one branch. Every screen updates live, like a chat app, and each restaurant picks table service, counter and token, or both.

**Tags used below:** **\[V1\]** is in the first version, **\[Later\]** is a module or feature to switch on later.

## Decisions so far

- **Name:** Savora. The code is in the [savora repository](https://github.com/vijaynsvinu/savora).
- **Business type:** a restaurant (food hotel). Rooms and accommodation are a later, optional module.
- **Service style:** a setting with three choices: table service (captains take orders on phones), counter and token, or both. The app shows only the screens the choice needs.
- **Order types:** a new bill is for a table, a token, a parcel or a delivery.
- **Delivery platforms:** no Swiggy or Zomato now, kept as an optional module.
- **Printing:** support every common setup. The server prints to USB or network thermal printers using ESC/POS, with browser printing as the fallback.
- **Kitchen:** more than one cooking station, so KOTs are routed by station, and a three-lane kitchen screen (New, Cooking, Ready) shows them live.
- **Suppliers:** both fixed suppliers and day-to-day market buying.
- **Salary:** monthly, with a pay-type field kept for daily wages later.
- **Branches:** one branch now, multi-branch ready in the design.
- **Languages:** 9 languages, with UI strings in files and menu item names in a translations table.
- **Real time:** every device sees every change at once, like a chat app, with no refresh. It keeps working on the restaurant Wi-Fi when the internet is down.
- **Design:** the clean look of the clickable prototype. Colours, type, corners, icons, motion and screen widths are set in the \[design system\](design-system.md). The screens, flows and design rules are in the repository’s [docs folder](https://github.com/vijaynsvinu/savora/tree/main/docs).
- **Version 1 scope:** everything in the approved prototype is in version 1, including tables, captain orders, tokens, the kitchen screen and customer points (confirmed on Dec 22, 2026).

## Architecture

- **Stack:** React (web), React Native with Expo (mobile), Express with Socket.IO for live updates (API), SQLite through Prisma on each branch PC, with Postgres for a future central server.
- **Hosting:** the main computer at each branch is either a small Linux mini PC we supply, running the app, the updater and cloudflared with Docker Compose, or the shop's own Windows PC, running the same server natively as Windows services (decisions 145 to 148). Either way it sits on a UPS with the router and bill printer, and nobody sets anything up by hand at the shop (decision 143).
- **Local access:** devices on the restaurant Wi-Fi talk to the PC directly, with no internet needed.
- **Remote access:** a Cloudflare Tunnel on the PC gives the owner a web address from anywhere, with no static IP or router changes. The Savora cloud makes it at installation through Cloudflare's API, under our domain, so the owner never sees Cloudflare (decision 150). It works only while the PC is on and online.
- **Savora cloud:** a small service we run holds the shops' accounts and install codes, makes the tunnels, publishes releases, takes each main computer's health report and stores the encrypted backups (decision 149). The restaurant keeps working without it.
- **Counter PCs:** a small Savora desktop app (Tauri) that loads the web app from the main computer with the pinned certificate and starts in focus mode (decision 153).
- **Backups:** a daily local backup, plus an encrypted copy of the SQLite file to the Savora cloud every few minutes.
- **Open question:** none for version 1. A standby cloud VPS for long outages comes later.

## Module 1: Billing (counter POS)

1. **\[V1\] New bill and order types:** New bill asks Table, Token, Parcel or Delivery. A table bill takes a table and guests, a delivery takes the customer’s phone, name and address, and all types share one bill number series (decision 196).
2. **\[V1\] Open bills:** every running table and token sits along the top with its amount, and one tap switches between them.
3. **\[V1\] Fast item entry:** search by name or short code, quick keys 1 to 0 for the best sellers, category tabs, favourites, a quantity box between − and + that takes a typed number, and a note on each item.
4. **\[V1\] Modifiers:** sizes like half or full, and add-ons with their own prices.
5. **\[V1\] Discounts:** percentage or flat, on an item or the whole bill, with a reason and role-based limits.
6. **\[V1\] Tax:** GST per item, shown as CGST and SGST, prices with or without tax, and round-off.
7. **\[V1\] Payments:** taken inside billing, not on a separate page: cash with change shown, UPI with a QR code, card, and split payments.
8. **\[V1\] Hold and resume:** park a bill while serving the next customer; it stays in the open bills, marked Held.
9. **\[V1\] Changes after billing:** cancel or edit only with a manager PIN and a reason, recorded in an audit log.
10. **\[V1\] Printing:** the bill and KOT, with reprints marked “Duplicate”.
11. **\[V1\] Day close:** a shift summary of cash in hand against the expected amount, and totals by payment type.
12. **\[V1\] Tables:** a floor plan by area with seats per table (like “3 of 4”), status colours (free, ordering, eating, food ready, wants bill, late), search by table, guest or captain, and moving a party to another table.
13. **\[V1\] Captain orders:** captains take table orders on their phones, searching dishes by name or code, and each order reaches the kitchen and the table’s bill at once.
14. **\[V1\] Tokens:** token numbers restart each day from a set number, with pay first or pay after eating, and a customer token screen that shows numbers as they become ready.
15. **\[V1\] Customer and points:** the cashier can add a customer’s phone to a bill; the bill then shows their name, visit count, points balance and usual dish, and the bill earns points.
16. **\[V1\] WhatsApp bill:** after payment, the bill can be printed, sent on WhatsApp to the customer, or both.
17. **\[V1\] Bills today:** a list of today’s bills to search, reprint or open.
18. **\[Later\] Swiggy and Zomato orders:** online orders with their own prices.

## Module 2: Menu

1. **\[V1\] Categories:** nested groups with a sort order and an icon or colour.
2. **\[V1\] Items:** name, short code, price, GST rate, veg or non-veg mark, photo and description.
3. **\[V1\] Variants and add-ons:** each with its own price and recipe.
4. **\[V1\] Availability:** sold out in two taps from the phone or counter, until a set time, the end of the day or until turned back on, and items shown only at certain times.
5. **\[V1\] Pricing by order type:** different prices for parcel or takeaway, and later for delivery platforms.
6. **\[V1\] Kitchen station:** each item is assigned to a station for KOT routing.
7. **\[V1\] Recipe link:** the raw materials each dish uses, which drive the stock deduction.
8. **\[V1\] Translations:** item names in all 9 languages.
9. **\[V1\] Branch overrides:** one shared menu, with per-branch prices and hidden items.
10. **\[V1\] Combos:** any number of combos like Meals or Thali, each with fixed parts and any number of choice groups (the guest picks a set number of options, each with an optional extra charge), picked in a dialog while billing.
11. **\[V1\] Import and export:** load the menu from Excel.

## Module 3: Kitchen (KOT)

1. **\[V1\] KOT creation:** KOT number, order type, table or token, time and item notes.
2. **\[V1\] Routing by station:** items split by station, each station linked to its own printer or screen.
3. **\[V1\] Backup printer:** if a station’s printer is offline, its KOT goes to a backup printer and the counter gets an alert.
4. **\[V1\] Added items:** a new KOT with only the new items, marked “Additional”.
5. **\[V1\] Cancelled items:** a “Cancelled” KOT for the station.
6. **\[V1\] Kitchen screen:** three lanes, New, Cooking and Ready, on a tablet or TV and on a phone, with a station filter, a tick on each dish as it is done, and a “make now” total of every dish still to cook.
7. **\[V1\] Ready alerts:** when a KOT is marked Ready, the table turns green, the captain’s phone is told, and the token screen shows the number.
8. **\[V1\] Delay warnings:** a KOT shows as late after a set time, 20 minutes by default.
9. **\[Later\] Kitchen reports:** preparation time per item and station, and cancels with reasons.

## Module 4: Inventory

1. **\[V1\] Raw materials:** category, unit, minimum stock level and cost.
2. **\[V1\] Unit conversion:** buy in bags or cans, store in kg or litres, use in grams.
3. **\[V1\] Recipes:** each dish and variant deducts its stock automatically on every bill.
4. **\[V1\] Purchases, two modes:** full invoices for fixed suppliers with credit tracking, and quick cash entries for market buys under a general “Market” supplier, with an optional bill photo.
5. **\[V1\] Suppliers:** contacts, items supplied, past rates and amounts owed.
6. **\[V1\] Wastage:** spoiled or expired stock recorded with a reason.
7. **\[V1\] Physical count:** compared with the system’s figure, with the difference shown.
8. **\[V1\] Low-stock alerts:** a list of items under their minimum, ready to become a purchase order. On the phone: market buys entered from a bill photo, wastage, the evening stock count, and the low-stock list to tick off.
9. **\[V1\] Costing:** food cost and margin per dish.
10. **\[Later\] Prepared items:** batches like gravy or dough made from raw stock and used by dishes.
11. **\[Later\] Branch transfers:** moving stock between branches.

## Module 5: Staff

1. **\[V1\] Profiles:** contact details, photo, role, ID proof, emergency contact, joining date and branch.
2. **\[V1\] Roles and permissions:** owner, manager, cashier, captain, cook and helper, each limited to certain screens and actions.
3. **\[V1\] Login:** a quick PIN for the counter and kitchen, and a full password for the owner and manager.
4. **\[V1\] Shifts:** shift types and a weekly roster.
5. **\[V1\] Attendance:** check-in and check-out at a kiosk, where staff find themselves by name or staff ID, then use a PIN or selfie (three wrong PINs lock the name for 5 minutes), late marks, half-days and overtime.
6. **\[V1\] Leave:** types, requests, approvals and balances.
7. **\[V1\] Salary:** monthly pay with deductions for absences and additions for overtime. A pay-type field allows daily or hourly pay later.
8. **\[V1\] Advances:** recorded and recovered from the next salary.
9. **\[V1\] Payslips:** printed or shared on WhatsApp, in the layout set in Settings, Payslip design.
10. **\[V1\] Activity log:** who billed, discounted or cancelled what.
11. **\[V1\] Staff phone app:** check in with a selfie, my attendance, apply for leave and my payslips, plus approvals for managers (leave, attendance fixes and advances).

## Module 6: Expenses and reports

1. **\[V1\] Expenses:** category, amount, payment mode, bill photo and branch, with one-tap repeats of the usual ones from the last 30 days.
2. **\[V1\] Recurring expenses:** monthly ones like rent filled in as reminders.
3. **\[V1\] Cash book:** opening cash, sales, expenses and closing cash each day, matched against the day close.
4. **\[V1\] Sales reports:** by day, item, category, order type, payment mode and cashier.
5. **\[V1\] Tax report:** GST collected by rate each month, for the accountant.
6. **\[V1\] Inventory reports:** stock and its value, consumption, wastage, purchases and amounts owed.
7. **\[V1\] Staff reports:** attendance, salary sheet, advances, and discounts and cancels by person.
8. **\[V1\] Profit and loss:** sales minus food cost, expenses and salary, for any date range.
9. **\[V1\] Owner dashboard:** today’s sales, best sellers, low stock, cash in hand and a “Needs you” list of things waiting for the owner, on his phone from anywhere.
10. **\[V1\] Export:** every report as PDF or Excel.
11. **\[V1\] Report totals:** daily and monthly totals (sales, items, GST, attendance) filled at day close, so reports and dashboards for any dates load fast without slowing billing, with a "Refresh report totals" option. Heavy reports and exports run in worker threads.

## Module 7: Settings and branches

1. **\[V1\] Business details:** name, logo, address, GSTIN, FSSAI number and phone on the bill.
2. **\[V1\] Service style:** table service, counter and token, or both, with token options (first token number, restart daily, token screen on, pay first, ask for guests). Screens a style doesn’t need are hidden, not deleted.
3. **\[V1\] Floor plan:** an editor to add areas and tables, drag tables into place, and set each table’s seats and shape.
4. **\[V1\] Bill design:** an editor with the sections on the left (each switched on or off and moved up or down), a live preview in the middle and that section’s options on the right; 58 mm, 80 mm or A4 paper, language, tax details and a UPI QR code on unpaid bills.
5. **\[V1\] Payslip design:** the same editor for payslips, on A4, A5 or a phone-sized page for WhatsApp.
6. **\[V1\] Printers:** USB or network printers linked to stations or the counter, a backup printer, and a test print.
7. **\[V1\] Tax setup:** GST rates, prices including or excluding tax, and round-off.
8. **\[V1\] Module switches:** turn optional modules on or off.
9. **\[V1\] Numbering:** bill and KOT formats per branch, restarting daily or each financial year.
10. **\[V1\] Devices:** approve each phone or tablet before it connects, and block a lost one.
11. **\[V1\] Theme and colours:** light or dark, and one theme colour from which every accent shade is worked out.
12. **\[V1\] Backups:** daily local backup, an encrypted copy in the Savora cloud, and one-click restore.
13. **\[V1\] Remote access:** the Savora cloud makes the Cloudflare Tunnel at installation; the card shows its status, tests it from outside, restarts it and sets it up again (decision 150).
14. **\[V1\] Updates:** new versions install themselves at night when the shop is closed, with a backup first and an automatic rollback if anything fails; the owner can update now or go back to the previous version. Phones and the counter app keep up on their own (decisions 156 to 165).
15. **\[Later\] Branches:** add branches, pick a main branch, sync menus and prices down, and send sales and stock up for combined reports.
16. **\[V1\] Records window:** the main computer keeps the current financial year and the 7 before it (for GST), with the year's first month an owner setting (April by default); a day is the smallest step for any report or filter; live events are kept 7 days, and a device that reconnects reloads its screens instead of replaying them. Each branch sets the hour its business day ends (4 AM by default).
17. **\[Later\] View old records:** each year that leaves the window becomes one read-only archive file, kept with the cloud backup and deleted from the main computer only after it is checked, which only the owner can open, read only, on their own device.

## Everyday screens

Screens that every module uses, all in the approved prototype.

1. **\[V1\] Sign in:** a PIN pad with staff names at the counter, a password for the owner, and sign in with a PIN on phones.
2. **\[V1\] First-run setup:** step by step, from the restaurant’s details, tax and bills, and the printers found on the PC and Wi-Fi, to service style, the staff who use the counter, and a menu from a template, an Excel sheet or a sample menu.
3. **\[V1\] Start of shift:** opening cash counted before the first bill.
4. **\[V1\] Printed bill and KOT:** layouts for 58 and 80 mm paper.
5. **\[V1\] Notifications:** one list on computers and the owner’s phone, filtered by kitchen, stock, system and staff, with unread marks.
6. **\[V1\] Search and commands:** Ctrl K jumps to any screen or record; there is no search box in the top bar.
7. **\[V1\] Phone pairing:** scan the QR code from Settings, confirm, then sign in.
8. **\[V1\] Offline on phones:** when the Wi-Fi drops, captains keep taking orders, which wait on the phone and go to the kitchen once the connection is back.
9. **\[V1\] Empty, loading and error states:** each says why and offers the next step.
10. **\[V1\] Install and first start:** an email with a download link and a one-time install code; one Windows installer, or a box we supply that is ready when plugged in; the first-run setup opens by itself on the counter or the phone (decisions 143 to 148, 166, 167).

## Multi-branch design

- **branch\_id on every row:** orders, stock, staff and expenses all belong to a branch.
- **UUID v7 primary keys:** each branch’s PC creates records offline without ID clashes when syncing. Version 7 puts the creation time in the first part of the id, so ids sort in creation order and a database index on the id stays tidy.
- **Shared menu with overrides:** the menu and recipes are defined once for the business, with per-branch prices and availability.
- **Offline first:** each branch runs on its own PC, and a central server or a main branch collects data for combined reports later.
- **Open question:** the sync method and conflict rules. To be discussed.

## Later modules

- **Swiggy and Zomato** orders.
- **Kitchen reports** on preparation times and cancels.
- **Rooms and accommodation** for the hotel side.
- **Prepared items** and **branch transfers** in inventory.
- **Multi-branch sync** and combined reports.
- **Standby cloud VPS** for long power or internet outages.

## Data model

SQLite with Prisma on each branch PC, written so it can move to Postgres later. Every table has id (UUID), createdAt, updatedAt and deletedAt, and branch data carries a branchId.

### Rules that keep a Postgres move easy

- **ORM only:** no SQLite-only raw SQL or JSON functions in app code.
- **Money:** integers in paise. **Quantities:** integers in thousandths of a base unit (2.5 g = 2500). **Tax rates:** basis points (5% = 500).
- **Times:** UTC ISO strings or epoch milliseconds. **Booleans:** 0 or 1. **Keys:** UUID v7 text.
- **Enums:** a CHECK constraint on every enum-like column.
- **Migrations:** Prisma migrations are tied to one database, so a move to Postgres starts a fresh migration history there.
- **Packaging:** use a Prisma driver adapter (better-sqlite3) to avoid bundling the Rust engine, where the Prisma version supports it.
- **SQLite mode:** WAL turned on; only the Express process writes.

### Core

| Table    | Key fields                                                                                                                          |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Business | name, GSTIN, logo                                                                                                                   |
| Branch   | businessId, name, code, address, GSTIN, FSSAI number, isMain, layoutVersion (the floor plan's), stationVersion (the station list's) |
| TaxRate  | name, rate in basis points                                                                                                          |
| Station  | branchId, name, printerId, backupPrinterId                                                                                          |

### Menu

Every item has at least one variant (“Regular” when it has no sizes), so prices, recipes and bill lines always point to a variant.

| Table                             | Key fields                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Category                          | parentId, name, sortOrder, colour                                                                                                  |
| MenuItem                          | categoryId, code, name, description, photoPath, foodType (veg, non_veg, egg), taxRateId, stationId, isCombo, isOnSale, servingDays |
| ItemVariant                       | itemId, name, pricePaise, isDefault, sortOrder                                                                                     |
| AddonGroup, Addon, ItemAddonGroup | group min and max picks; add-on pricePaise; link to items                                                                          |
| PriceOverride                     | variantId, optional branchId and orderType, pricePaise                                                                             |
| BranchItem                        | branchId, itemId, isAvailable, unavailableUntil (a time, end of day, or none), isHidden                                            |
| ItemServingTime                   | itemId, name, startTime, endTime, sortOrder (when a dish or combo is served)                                                       |
| ComboComponent                    | comboItemId, variantId, quantity, sortOrder (fixed parts)                                                                          |
| Translation                       | entity, entityId, field, language, value                                                                                           |
| ComboChoiceGroup                  | comboItemId, name (like Choose a drink), minPick, maxPick, sortOrder                                                               |
| ComboChoiceOption                 | groupId, variantId, extraPricePaise, sortOrder                                                                                     |

### Billing

An order is the working cart; a bill is the final numbered invoice. A paid bill is never edited or deleted (the only delete is the checked move of a year older than the records window (this financial year and the 7 before) to its archive file, decision 125): a mistake is cancelled (keeping its number and a reason) and a new bill is issued, so GST invoice numbers stay unique and in order within each financial year.

| Table           | Key fields                                                                                                                                                                                                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| DiningArea      | branchId, name (like Main hall), sortOrder                                                                                                                                                                                                                                                             |
| DiningTable     | branchId, areaId, label, seats, shape, x, y, width, height (in plan units, not pixels), status (free, ordering, eating, food ready, wants bill, late), currentOrderId                                                                                                                                  |
| Customer        | phone (unique), phoneLast4 (for search), name, visitCount, pointsBalance, lastVisitAt                                                                                                                                                                                                                  |
| CustomerPoints  | customerId, billId (a plain id, no foreign key, so a bill can be archived later), points (plus when earned, minus when used), reason                                                                                                                                                                   |
| Order           | branchId, orderType (table, token, parcel, delivery), status (open, held, billed, cancelled), tableId, guests, tokenNo, tokenKind (eat here, parcel), customerId, customerName, customerPhone, deliveryAddress, gstScheme, priceMode, roundOff, pointsAvailable, pointValuePaise, shiftId, createdById |
| OrderLine       | orderId, variantId, quantity, sentQuantity, note, status, cancelReason; snapshot of item name, categoryId, unit price and tax rate                                                                                                                                                                     |
| OrderLineAddon  | lineId, addonId, quantity; snapshot of name and price                                                                                                                                                                                                                                                  |
| OrderLineChoice | lineId, comboChoiceOptionId, variantId (the size sold); snapshot of name and extra price (the options picked for a combo)                                                                                                                                                                              |
| Kot, KotLine    | orderId, stationId, kotNo, type (new, additional, cancel), lane (new, cooking, ready, picked up), printedAt, startedAt, readyAt, pickedUpAt; links to lines, each with a done mark                                                                                                                     |
| Bill            | orderId, branchId, billNo, financialYear (GST year, April to March), billSeq (the counting number), businessDay, invoiceDate (calendar date for GST), subtotal, discount, CGST, SGST, roundOff, total, status, printCount, sentOnWhatsAppAt, paidOnDeviceId, pointsPaise                               |
| BillDiscount    | billId, optional lineId, type (percent, flat), value, amount, reason, approvedById                                                                                                                                                                                                                     |
| Payment         | billId, method (cash, UPI, card), amount, tendered, reference                                                                                                                                                                                                                                          |
| NumberSequence  | branchId, series (bill, KOT, token), financialYear or day, lastNumber; increased in the bill’s transaction                                                                                                                                                                                             |
| Shift           | branchId, openedBy, closedBy, openedAt, openingCash, openingNote, expectedCash, countedCash, closedAt                                                                                                                                                                                                  |
| AuditLog        | entity, entityId, action, userId, reason, before and after JSON                                                                                                                                                                                                                                        |

### Inventory

Stock is a ledger: every change is a StockMovement row, and StockBalance is a cached total that can be rebuilt. Stock is deducted when a bill is made and reversed if it is cancelled; cooked food from a cancelled item goes to wastage. Stock may go negative and is flagged, so billing is never blocked.

| Table                      | Key fields                                                                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RawMaterial                | name, category, baseUnit (g, ml, piece), minStock, orderUpTo, isMarketItem                                                                                                            |
| MaterialUnit               | materialId, name (like a 25 kg bag), baseUnits                                                                                                                                        |
| Supplier                   | name, phone, GSTIN, isMarket                                                                                                                                                          |
| Purchase                   | branchId, supplierId, invoiceNo, date, total, paid, billPhoto                                                                                                                         |
| PurchaseLine               | purchaseId, materialId, unitId, quantity, rate, GST, baseQuantity                                                                                                                     |
| SupplierPayment            | supplierId, optional purchaseId, amount, method                                                                                                                                       |
| RecipeLine                 | variant or add-on (later a prepared item), materialId, baseQuantity                                                                                                                   |
| StockMovement              | branchId, materialId, businessDay, type (purchase, sale, wastage, adjustment, transfer, opening), signed quantity, unitCost, source link (a plain id, no foreign key), reason, userId |
| StockBalance               | branchId, materialId, quantity, averageCost                                                                                                                                           |
| StockCount, StockCountLine | counted against system quantity; differences become adjustments                                                                                                                       |

### Staff

Login accounts are separate from staff, since cooks and helpers may only need a PIN for attendance. Salary for absent days uses the branch setting payroll.dayBasis (fixed 30, or days in the month), and each payroll run saves the value it used. ID proof is stored as a photo plus the last 4 digits of an Aadhaar number.

| Table                      | Key fields                                                                                                                                                                                                                                                 |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Staff                      | branchId, name, phone, photo, address, emergency contact, joining and exit dates, status, payType (monthly default), roleId, staffCode (searchable staff ID), pinHash, failedPinCount, pinLockedUntil, tokenVersion (raised on sign out, ends every token) |
| UserAccount                | staffId, username, passwordHash, isActive                                                                                                                                                                                                                  |
| Role, RolePermission       | role name; permission keys like bill.cancel, discount.give                                                                                                                                                                                                 |
| SalaryRevision             | staffId, effectiveFrom, monthly amount                                                                                                                                                                                                                     |
| ShiftTemplate, RosterEntry | shift names and times; staff, date and shift                                                                                                                                                                                                               |
| Attendance                 | staffId, date, checkIn, checkOut, status, lateMinutes, overtimeMinutes, source (PIN, selfie, manual), editedById                                                                                                                                           |
| LeaveType, LeaveRequest    | yearly quota, isPaid; dates, days, status, approver                                                                                                                                                                                                        |
| Advance                    | staffId, amount, date, givenBy, monthly recovery                                                                                                                                                                                                           |
| PayrollRun                 | branchId, month, status (draft, final, paid), dayBasis used                                                                                                                                                                                                |
| Payslip, PayslipLine       | day and pay totals; labelled earning and deduction lines; finalising records the salary as an expense                                                                                                                                                      |

### Expenses, settings and sync

The cash book is a report built from payments, expenses and shifts, with no table of its own.

| Table                    | Key fields                                                                                                                                                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ExpenseCategory, Expense | branchId, category, amount, date, method, billPhoto, notes, source link (payroll or supplier payment)                                                                                                                                                            |
| RecurringExpense         | category, amount, dayOfMonth, isActive                                                                                                                                                                                                                           |
| Setting                  | optional branchId (none = business default), key, JSON value; keys include service style and token options, bill design, payslip design, theme, customer points rules, payroll.dayBasis                                                                          |
| Printer                  | branchId, name, connection (USB, network), address, paperWidth, role (counter, station)                                                                                                                                                                          |
| Device                   | branchId, name, platform, kind, tokenHash, status (pending, approved, blocked), lastSeenAt, failedPinCount, pinTriesSince, pinLockedUntil (10 wrong PINs in 15 minutes lock its PIN pad)                                                                         |
| Notification             | branchId, optional staffId (none = everyone with the right role), kind (kitchen, stock, system, staff), title, body, link, readAt                                                                                                                                |
| Event                    | seq (always increasing), branchId, type (like kot.created), entity, entityId, payload JSON, deviceId, userId; written in each change’s transaction and pushed to every connected device; a device that reconnects asks for every event after the last seq it saw |
| ClientRequest            | the id a device made for a change with no row of its own (a send to the kitchen, a cancel), its kind and the saved answer; a resend gets the saved answer (`runOnce` in `lib/clientRequests.ts`)                                                                 |
| SyncOutbox               | table name, rowId, operation, timestamp; written in each change’s transaction for later branch sync                                                                                                                                                              |

## Entity relationship diagrams

One diagram per area, showing each table’s key fields and how the tables connect. Every table also has id (UUID), createdAt, updatedAt and deletedAt, left out below to keep the diagrams readable. Branch, menu and staff tables appear again in later diagrams where other areas link to them.

Three tables link to any other table by entity name and id, so they have no fixed relationships: **Translation** (entity, entityId, field, language, value), **AuditLog** (entity, entityId, action, userId, reason, before and after JSON) and **SyncOutbox** (tableName, rowId, operation, timestamp).

### Core and menu

```mermaid
erDiagram
    BUSINESS ||--o{ BRANCH : has
    BRANCH ||--o{ PRINTER : has
    BRANCH ||--o{ STATION : has
    PRINTER ||--o{ STATION : "prints for"
    CATEGORY ||--o{ CATEGORY : "parent of"
    CATEGORY ||--o{ MENU_ITEM : contains
    TAX_RATE ||--o{ MENU_ITEM : "taxes"
    STATION ||--o{ MENU_ITEM : "cooks"
    MENU_ITEM ||--|{ ITEM_VARIANT : "has one or more"
    ITEM_VARIANT ||--o{ PRICE_OVERRIDE : "priced by"
    BRANCH |o--o{ PRICE_OVERRIDE : "optional branch"
    BRANCH ||--o{ BRANCH_ITEM : "shows"
    MENU_ITEM ||--o{ BRANCH_ITEM : "per branch"
    ADDON_GROUP ||--|{ ADDON : contains
    MENU_ITEM ||--o{ ITEM_ADDON_GROUP : "offers"
    ADDON_GROUP ||--o{ ITEM_ADDON_GROUP : "offered on"
    MENU_ITEM ||--o{ ITEM_SERVING_TIME : "served at"
    MENU_ITEM ||--o{ COMBO_COMPONENT : "combo of"
    ITEM_VARIANT ||--o{ COMBO_COMPONENT : "used in"
    MENU_ITEM ||--o{ COMBO_CHOICE_GROUP : "lets guest pick"
    COMBO_CHOICE_GROUP ||--|{ COMBO_CHOICE_OPTION : offers
    ITEM_VARIANT ||--o{ COMBO_CHOICE_OPTION : "offered as"

    BUSINESS {
        string name
        string gstin
        string logo
    }
    BRANCH {
        uuid businessId FK
        string name
        string code
        string address
        string gstin
        string fssaiNo
        bool isMain
    }
    PRINTER {
        uuid branchId FK
        string name
        string connection "usb or network"
        string address
        int paperWidth "58 or 80"
        string role "counter or station"
    }
    STATION {
        uuid branchId FK
        string name
        uuid printerId FK
        uuid backupPrinterId FK
    }
    TAX_RATE {
        string name
        int rateBp "5 percent = 500"
    }
    CATEGORY {
        uuid parentId FK
        string name
        int sortOrder
        string colour
    }
    MENU_ITEM {
        uuid categoryId FK
        uuid taxRateId FK
        uuid stationId FK
        string code
        string name
        string description "nullable"
        string photoPath "nullable"
        string foodType "veg, non_veg, egg"
        bool isCombo
        bool isOnSale
        int servingDays "one bit a day"
    }
    ITEM_VARIANT {
        uuid itemId FK
        string name "Regular, Half, Full"
        int pricePaise
        bool isDefault "shown first on the tile"
        int sortOrder
    }
    PRICE_OVERRIDE {
        uuid variantId FK
        uuid branchId FK "nullable"
        string orderType "nullable"
        int pricePaise
    }
    BRANCH_ITEM {
        uuid branchId FK
        uuid itemId FK
        bool isAvailable
        datetime unavailableUntil "nullable"
        bool isHidden
    }
    ADDON_GROUP {
        string name
        int minPick
        int maxPick
    }
    ADDON {
        uuid groupId FK
        string name
        int pricePaise
    }
    ITEM_ADDON_GROUP {
        uuid itemId FK
        uuid groupId FK
    }
    COMBO_CHOICE_GROUP {
        uuid comboItemId FK
        string name
        int minPick
        int maxPick
        int sortOrder
    }
    COMBO_CHOICE_OPTION {
        uuid groupId FK
        uuid variantId FK
        int extraPricePaise
        int sortOrder
    }
    ITEM_SERVING_TIME {
        uuid itemId FK
        string name
        string startTime "HH:MM"
        string endTime "HH:MM"
        int sortOrder
    }
    COMBO_COMPONENT {
        uuid comboItemId FK
        uuid variantId FK
        int quantity
        int sortOrder
    }
```

### Billing and kitchen

```mermaid
erDiagram
    BRANCH ||--o{ SHIFT : has
    BRANCH ||--o{ ORDER : takes
    BRANCH ||--o{ DINING_AREA : has
    DINING_AREA ||--o{ DINING_TABLE : holds
    DINING_TABLE |o--o{ ORDER : "seats"
    SHIFT ||--o{ ORDER : "during"
    STAFF ||--o{ ORDER : creates
    ORDER ||--|{ ORDER_LINE : contains
    ITEM_VARIANT ||--o{ ORDER_LINE : "ordered as"
    ORDER_LINE ||--o{ ORDER_LINE_ADDON : has
    ADDON ||--o{ ORDER_LINE_ADDON : "chosen as"
    ORDER_LINE ||--o{ ORDER_LINE_CHOICE : "combo picks"
    COMBO_CHOICE_OPTION ||--o{ ORDER_LINE_CHOICE : "picked as"
    ORDER ||--o{ KOT : sends
    STATION ||--o{ KOT : receives
    KOT ||--|{ KOT_LINE : lists
    ORDER_LINE ||--o{ KOT_LINE : "printed on"
    ORDER ||--o{ BILL : "billed as"
    BILL ||--o{ BILL_DISCOUNT : has
    ORDER_LINE |o--o{ BILL_DISCOUNT : "optional line"
    BILL ||--|{ PAYMENT : "paid by"
    BRANCH ||--o{ NUMBER_SEQUENCE : numbers
    CUSTOMER |o--o{ ORDER : "orders"
    CUSTOMER ||--o{ CUSTOMER_POINTS : earns
    BILL |o--o{ CUSTOMER_POINTS : "gives"

    SHIFT {
        uuid branchId FK
        uuid openedById FK
        uuid closedById FK
        datetime openedAt
        int openingCashPaise
        string openingNote
        int expectedCashPaise
        int countedCashPaise
        datetime closedAt
    }
    DINING_AREA {
        uuid branchId FK
        string name
        int sortOrder
    }
    DINING_TABLE {
        uuid branchId FK
        uuid areaId FK
        string label
        int seats
        string shape
        int x "plan units"
        int y "plan units"
        int width
        int height
        string status "free, ordering, eating, foodready, wantsbill, late"
        uuid currentOrderId FK "nullable"
    }
    ORDER {
        uuid branchId FK
        uuid shiftId FK
        uuid createdById FK
        string orderType "table, token, parcel, delivery"
        string status "open, held, billed, cancelled"
        uuid tableId FK "nullable"
        int guests
        int tokenNo
        string tokenKind "eathere, parcel"
        uuid customerId FK "nullable"
        string customerName
        string customerPhone
        string deliveryAddress
        string gstScheme
        string priceMode
        string roundOff
    }
    ORDER_LINE {
        uuid orderId FK
        uuid variantId FK
        int quantity
        int sentQuantity
        string itemName "snapshot"
        uuid categoryId "snapshot"
        int unitPricePaise "snapshot"
        int taxRateBp "snapshot"
        string note
        string status "active, cancelled"
        string cancelReason
    }
    ORDER_LINE_ADDON {
        uuid lineId FK
        uuid addonId FK
        int quantity
        string name "snapshot"
        int pricePaise "snapshot"
    }
    ORDER_LINE_CHOICE {
        uuid lineId FK
        uuid optionId FK
        string name "snapshot"
        int extraPricePaise "snapshot"
    }
    KOT {
        uuid orderId FK
        uuid stationId FK
        string kotNo
        string type "new, additional, cancel"
        string lane "new, cooking, ready, pickedup"
        datetime printedAt
        datetime startedAt
        datetime readyAt
        datetime pickedUpAt
    }
    KOT_LINE {
        uuid kotId FK
        uuid lineId FK
        int quantity
        bool isDone
    }
    BILL {
        uuid orderId FK
        uuid branchId FK
        string billNo
        string financialYear
        int billSeq
        string businessDay
        string invoiceDate
        int subtotalPaise
        int discountPaise
        int cgstPaise
        int sgstPaise
        int roundOffPaise
        int totalPaise
        string status "paid, cancelled"
        string cancelReason
        int printCount
        datetime sentOnWhatsAppAt
        uuid paidOnDeviceId FK "nullable"
    }
    BILL_DISCOUNT {
        uuid billId FK
        uuid lineId FK "nullable"
        string type "percent, flat"
        int value
        int amountPaise
        string reason
        uuid approvedById FK
    }
    PAYMENT {
        uuid billId FK
        string method "cash, upi, card"
        int amountPaise
        int tenderedPaise
        string reference
    }
    NUMBER_SEQUENCE {
        uuid branchId FK
        string series "bill, kot, token"
        string financialYear
        int lastNumber
    }
    CUSTOMER {
        string phone "unique"
        string phoneLast4
        string name
        int visitCount
        int pointsBalance
        datetime lastVisitAt
    }
    CUSTOMER_POINTS {
        uuid customerId FK
        uuid billId FK "nullable"
        int points "plus earned, minus used"
        string reason
    }
```

### Inventory

```mermaid
erDiagram
    RAW_MATERIAL ||--o{ MATERIAL_UNIT : "bought in"
    BRANCH ||--o{ PURCHASE : makes
    SUPPLIER ||--o{ PURCHASE : supplies
    PURCHASE ||--|{ PURCHASE_LINE : contains
    RAW_MATERIAL ||--o{ PURCHASE_LINE : "bought as"
    MATERIAL_UNIT ||--o{ PURCHASE_LINE : "in unit"
    SUPPLIER ||--o{ SUPPLIER_PAYMENT : "paid by"
    PURCHASE |o--o{ SUPPLIER_PAYMENT : "optional purchase"
    ITEM_VARIANT |o--o{ RECIPE_LINE : "recipe of"
    ADDON |o--o{ RECIPE_LINE : "recipe of"
    RAW_MATERIAL ||--o{ RECIPE_LINE : "used in"
    BRANCH ||--o{ STOCK_MOVEMENT : records
    RAW_MATERIAL ||--o{ STOCK_MOVEMENT : moves
    BRANCH ||--o{ STOCK_BALANCE : holds
    RAW_MATERIAL ||--o{ STOCK_BALANCE : "balance of"
    BRANCH ||--o{ STOCK_COUNT : counts
    STOCK_COUNT ||--|{ STOCK_COUNT_LINE : contains
    RAW_MATERIAL ||--o{ STOCK_COUNT_LINE : "counted in"

    RAW_MATERIAL {
        string name
        string category
        string baseUnit "g, ml, piece"
        int minStockMilli
        int orderUpToMilli
        bool isMarketItem
    }
    MATERIAL_UNIT {
        uuid materialId FK
        string name "25 kg bag"
        int baseUnitsMilli
    }
    SUPPLIER {
        string name
        string phone
        string gstin
        bool isMarket
    }
    PURCHASE {
        uuid branchId FK
        uuid supplierId FK
        string invoiceNo
        datetime date
        int totalPaise
        int paidPaise
        string billPhoto
    }
    PURCHASE_LINE {
        uuid purchaseId FK
        uuid materialId FK
        uuid unitId FK
        int quantityMilli
        int ratePaise
        int taxRateBp
        int baseQuantityMilli
    }
    SUPPLIER_PAYMENT {
        uuid supplierId FK
        uuid purchaseId FK "nullable"
        int amountPaise
        string method
    }
    RECIPE_LINE {
        uuid variantId FK "nullable"
        uuid addonId FK "nullable"
        uuid materialId FK
        int baseQuantityMilli
    }
    STOCK_MOVEMENT {
        uuid branchId FK
        uuid materialId FK
        string businessDay
        string type "purchase, sale, wastage, adjustment, transfer, opening"
        int quantityMilli "signed"
        int unitCostPaise
        string sourceType
        uuid sourceId
        string reason
        uuid userId FK
    }
    STOCK_BALANCE {
        uuid branchId FK
        uuid materialId FK
        int quantityMilli
        int averageCostPaise
    }
    STOCK_COUNT {
        uuid branchId FK
        datetime countedAt
        uuid countedById FK
    }
    STOCK_COUNT_LINE {
        uuid countId FK
        uuid materialId FK
        int systemQuantityMilli
        int countedQuantityMilli
    }
```

### Staff and payroll

```mermaid
erDiagram
    BRANCH ||--o{ STAFF : employs
    ROLE ||--o{ STAFF : "assigned to"
    ROLE ||--|{ ROLE_PERMISSION : grants
    STAFF ||--o| USER_ACCOUNT : "may log in as"
    STAFF ||--o{ SALARY_REVISION : "paid by"
    BRANCH ||--o{ SHIFT_TEMPLATE : defines
    SHIFT_TEMPLATE ||--o{ ROSTER_ENTRY : "scheduled as"
    STAFF ||--o{ ROSTER_ENTRY : works
    STAFF ||--o{ ATTENDANCE : marks
    LEAVE_TYPE ||--o{ LEAVE_REQUEST : "of type"
    STAFF ||--o{ LEAVE_REQUEST : requests
    STAFF ||--o{ ADVANCE : receives
    BRANCH ||--o{ PAYROLL_RUN : runs
    PAYROLL_RUN ||--|{ PAYSLIP : produces
    STAFF ||--o{ PAYSLIP : receives
    PAYSLIP ||--|{ PAYSLIP_LINE : itemises

    STAFF {
        uuid branchId FK
        uuid roleId FK
        string name
        string phone
        string photo
        string address
        string emergencyContact
        string idProofPhoto
        string aadhaarLast4
        datetime joinedOn
        datetime exitedOn
        string status
        string payType "monthly default"
        string staffCode
        string pinHash
        int failedPinCount
        datetime pinLockedUntil
        int tokenVersion
    }
    USER_ACCOUNT {
        uuid staffId FK
        string username
        string passwordHash
        bool isActive
    }
    ROLE {
        string name
    }
    ROLE_PERMISSION {
        uuid roleId FK
        string permission "bill.cancel"
    }
    SALARY_REVISION {
        uuid staffId FK
        datetime effectiveFrom
        int monthlyPaise
    }
    SHIFT_TEMPLATE {
        uuid branchId FK
        string name
        string startTime
        string endTime
    }
    ROSTER_ENTRY {
        uuid staffId FK
        uuid shiftTemplateId FK
        string date
    }
    ATTENDANCE {
        uuid staffId FK
        string date
        datetime checkIn
        datetime checkOut
        string status "present, half, absent, leave, weekoff"
        int lateMinutes
        int overtimeMinutes
        string source "pin, selfie, manual"
        uuid editedById FK
    }
    LEAVE_TYPE {
        string name
        int yearlyQuota
        bool isPaid
    }
    LEAVE_REQUEST {
        uuid staffId FK
        uuid leaveTypeId FK
        string fromDate
        string toDate
        int days
        string status
        uuid approvedById FK
    }
    ADVANCE {
        uuid staffId FK
        int amountPaise
        string date
        uuid givenById FK
        int monthlyRecoveryPaise
    }
    PAYROLL_RUN {
        uuid branchId FK
        string month
        string status "draft, final, paid"
        string dayBasis "fixed30 or calendar"
    }
    PAYSLIP {
        uuid runId FK
        uuid staffId FK
        int workingDays
        int presentDays
        int grossPaise
        int deductionsPaise
        int netPaise
        datetime paidOn
    }
    PAYSLIP_LINE {
        uuid payslipId FK
        string kind "earning, deduction"
        string label
        int amountPaise
    }
```

### Expenses, settings and devices

```mermaid
erDiagram
    BRANCH ||--o{ EXPENSE : spends
    EXPENSE_CATEGORY ||--o{ EXPENSE : groups
    EXPENSE_CATEGORY ||--o{ RECURRING_EXPENSE : groups
    RECURRING_EXPENSE |o--o{ EXPENSE : "pre-fills"
    PAYROLL_RUN |o--o| EXPENSE : "records salary as"
    SUPPLIER_PAYMENT |o--o| EXPENSE : "records as"
    BRANCH |o--o{ SETTING : "overrides"
    BRANCH ||--o{ DEVICE : approves
    BRANCH ||--o{ EVENT : logs
    DEVICE |o--o{ EVENT : sends
    BRANCH ||--o{ CLIENT_REQUEST : "keeps resends of"
    BRANCH ||--o{ NOTIFICATION : raises
    STAFF |o--o{ NOTIFICATION : receives

    EXPENSE_CATEGORY {
        string name
    }
    EXPENSE {
        uuid branchId FK
        uuid categoryId FK
        uuid recurringId FK "nullable"
        string sourceType "payroll, supplier, manual"
        uuid sourceId "nullable"
        int amountPaise
        string date
        string method
        string billPhoto
        string notes
    }
    RECURRING_EXPENSE {
        uuid categoryId FK
        int amountPaise
        int dayOfMonth
        bool isActive
    }
    SETTING {
        uuid branchId FK "null = business default"
        string key
        json value
    }
    DEVICE {
        uuid branchId FK
        string name
        string platform
        string tokenHash
        string status "pending, approved, blocked"
        datetime lastSeenAt
        boolean startsInFocus "opens straight into focus mode"
        int failedPinCount "wrong PINs in the window"
        datetime pinTriesSince "window start"
        datetime pinLockedUntil
    }
    CLIENT_REQUEST {
        uuid id "made on the device"
        uuid branchId FK
        string kind "like kot.send"
        string requestHash "the body, so a changed resend is refused"
        json response "the saved answer"
    }
    EVENT {
        int seq "always increasing"
        uuid branchId FK
        string type "like kot.created"
        string entity
        uuid entityId
        json payload
        uuid deviceId FK "nullable"
        uuid userId FK "nullable"
    }
    NOTIFICATION {
        uuid branchId FK
        uuid staffId FK "nullable"
        string kind "kitchen, stock, system, staff"
        string title
        string body
        string link
        datetime readAt
    }
```

## Code structure and API

One pnpm monorepo with Turborepo, the savora repository, so web, mobile and server share types, validation and the money and tax maths.

| Folder              | Holds                                                                                                                                           |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| apps/server         | Express and Prisma; also serves the built web app, so the PC runs one process                                                                   |
| apps/web            | React with Vite: counter, kitchen screen, owner dashboard                                                                                       |
| apps/mobile         | React Native with Expo: owner, captains, attendance                                                                                             |
| packages/shared     | Zod schemas, types, paise money and tax helpers, permission keys, i18n strings                                                                  |
| packages/api-client | typed client built on the shared schemas                                                                                                        |
| packages/tokens     | the design system in code (colours, type, spacing, corners, borders, shadow, icons, motion and breakpoints), for web (CSS variables) and mobile |
| packages/config     | shared TypeScript and ESLint settings                                                                                                           |
| apps/desktop        | the Savora counter app (Tauri): window, pinned connection, start-up and its updater (planned, 10.9)                                             |
| apps/updater        | the updater that runs beside the server on Windows and Linux (planned, 10.2)                                                                    |
| apps/cloud          | the Savora cloud: accounts, install codes, tunnels, releases, health, backup storage (planned, C1 to C4; see its spec's open questions)         |
| docker              | the Dockerfile and the Compose file                                                                                                             |
| deploy              | the Windows installer, the Linux box image and the install script (planned, 10.7 and 10.8)                                                      |
| docs                | this plan, the build notes, the design decisions, the design system and the prototype                                                           |
| .github             | checks on every pull request and the release workflow                                                                                           |

- **Server layout:** src/modules/ has one folder per module (menu, billing, kitchen, inventory, staff, expenses, reports, settings), each with routes, a service and schemas. src/lib/ holds the database, auth, audit log, numbering and stock posting, beside printing, backup jobs and prisma/.
- **REST under /api/v1:** for example /orders, /bills/:id/cancel, /purchases, /stock/counts, /payroll-runs, /reports/sales.
- **Realtime with Socket.IO:** every change is saved as a numbered event and pushed to every connected device within a second, covering bills, KOTs, tables, payments, sold out dishes, check-ins, expenses, settings and printer alerts. A device that reconnects sends its waiting changes, then reloads its screen (decision 128).
- **Auth in two layers:** an approved device token, then a staff PIN or password that gives a short-lived JWT with the role’s permissions.
- **Pairing:** Settings shows a QR code with the local and tunnel addresses, the server id and the certificate fingerprint; at each start, while the logo shows, the mobile app checks both at once and uses the local address if it answers within 500 ms, the tunnel otherwise (decisions 134 to 141, spec everyday-connection.md).
- **Expo notes:** the local address is https with the server's own certificate, pinned by the fingerprint from pairing (no usesCleartextTraffic); the tunnel keeps its normal certificate. Use expo-camera (QR), expo-image-picker (selfies, bill photos), expo-secure-store (device token) and EAS Update (app fixes without a Play Store release, on a channel that follows the shop's trial or stable channel). `/hello` tells the app the oldest app version the server accepts (decision 162).
- **Tooling:** Node 24 and pnpm 10 pinned in the repo, TypeScript 6, ESLint and Prettier run before each commit, and CI that lints, type checks and builds every pull request. The server checks its settings with Zod and stops on a missing or wrong one.

## Deployment and power

Version 1 runs on one main computer per branch, protected by a UPS and a frequent cloud backup. It is either a Linux mini PC we supply (Docker) or the shop's own Windows PC (native), with the same code and the same releases (decisions 143 to 167; specs [Installation](specs/everyday-installation.md), [Savora cloud](specs/everyday-savora-cloud.md), [Updater](specs/everyday-updater.md), [Counter app](specs/everyday-counter-app.md), [Phone and counter app updates](specs/everyday-app-updates.md)).

- **No setup by hand at the shop** (decision 143). The owner gets an email with a download link and a one-time install code (decision 144); the installer or the box image does the rest.
- **Why native on Windows, not Docker:** Docker Desktop on Windows needs WSL2 and virtualization, uses more RAM, starts only after a user logs in, often fails with nobody on site, can't pass USB printers into containers easily, and can't see the shop's Wi-Fi address. So Windows gets a signed installer that runs the server (Node and SQLite bundled) as a Windows service, adds the firewall rule, keeps the PC awake, announces `savora.local`, and installs cloudflared, the updater and the counter app (decision 146).
- **Linux boxes:** Docker Engine starts on boot and USB printers pass through. The boxes we supply ship with one disk image (Linux, Docker, the server, the updater and cloudflared), linked to the shop's account, and make their own secrets on first start (decision 148). Compose services: the app (server plus web build, SQLite in `/var/lib/savora`), the updater and cloudflared, with host networking (decision 147).
- **Ports:** HTTPS on 3443 for the shop's network, `127.0.0.1:3000` only for cloudflared, and the internal port `127.0.0.1:3002` for the health check and the updater (decision 147).
- **No router settings:** no IP reservation; `savora.local`, the cloud health check and the phones' self-repair cover a changed address (decision 151).
- **Updates:** one release pipeline builds the Docker image and the signed Windows package from one tag and publishes a signed release file to the Savora cloud (decision 156). A small updater beside the server checks each night, installs only when the shop is closed, takes a snapshot first, swaps the version, migrates, checks, and rolls back on any failure (decisions 157 to 161). Releases go to trial shops first (decision 164).
- **PC settings:** no sleep on mains power, set by the installer; Windows Update's active hours cover service hours.
- **Power:** a UPS for the main computer, router and bill printer keeps billing running through most cuts; an update survives a cut (decision 161).
- **Cloud backup:** the SQLite file, photos and the server's certificate are copied every few minutes, encrypted, to the Savora cloud (decisions 149 and 152).
- **Code signing:** the Windows downloads are signed, so Windows doesn't warn about them (decision 155).
- **\[Later\] Standby cloud VPS:** runs the same Docker image and restores the latest backup when the shop PC is offline. Read-only by default, with billing switched on manually during a long outage, so sales never need syncing in two directions.

## Next steps

1. The monorepo, Docker setup, CI and docs were set up on Dec 22, 2026, in the [savora repository](https://github.com/vijaynsvinu/savora).
2. Write the Prisma schema from the data model.
3. Build billing (with tables, tokens, captain orders and payment), menu, the kitchen screen and printing first, then inventory, staff and reports.
4. Design the multi-branch sync and the standby VPS later.
