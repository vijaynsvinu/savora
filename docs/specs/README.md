# Feature specs

One spec for every version 1 feature, written **before** the feature is built.
Each spec says what the feature must do, with two diagrams, so that:

- **Claude Code builds it the same way every time:** it reads the spec first,
  follows it, and updates the spec in the same pull request if anything has
  to change (the rule is in `CLAUDE.md` and the `savora-project-rules` skill).
- **Vijay can check a feature without reading code:** open its spec, look at
  the two diagrams, and compare with what the pull request does.

Specs are not the same as the guides in [`docs/features/`](../features/README.md):
a spec says **what to build**, before it is built; a guide says **how to try
it**, after it is built.

## What is in every spec

Every spec follows [the template](_template.md), in this order:

| Section              | What it holds                                                                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header table         | Module and feature plan items, build plan item and branch, prototype screen ids, other specs it needs, status                                                                                                                                           |
| What it does         | Two or three plain sentences                                                                                                                                                                                                                            |
| **User flow**        | A Mermaid **flowchart**: what the person does and what the app does, with every choice and every way it can go wrong (refused, offline, printer down, cancelled). It starts from the BUILD-NOTES flow where there is one. Then the same steps in words. |
| **Data flow**        | A Mermaid **sequence diagram**: screen, API route, service, database tables, live event, and the other screens that update                                                                                                                              |
| API                  | Each route under `/api/v1` with its permission, body schema and answer, and the main shapes as TypeScript                                                                                                                                               |
| Data                 | The tables it reads and writes                                                                                                                                                                                                                          |
| Live events          | The events it sends and the screens that update                                                                                                                                                                                                         |
| Permissions          | The permission keys for each action                                                                                                                                                                                                                     |
| Rules and edge cases | Money and tax maths, offline phones, printers down, two people at once, day close                                                                                                                                                                       |
| Done when            | A checklist; each line becomes at least one automated test                                                                                                                                                                                              |
| Open questions       | What the docs do not decide. **Never build a guess:** ask Vijay, write the answer in `docs/decisions.md`, then update the spec                                                                                                                          |

## How to read the names in a spec

- **Routes, schema names and shapes** (like `POST /orders` and
  `createOrderBodySchema`) are the planned contract. The pull request that
  builds the feature adds the schemas to `packages/shared` and the calls to
  `packages/api-client` with these names, or changes the spec in the same pull
  request.
- **An event marked "(new)"** is not yet in `LIVE_EVENT_TYPES`. The pull
  request that builds the feature adds it there and to the BUILD-NOTES events
  table, as `realtime-events.md` asks.
- **Error codes** (like `order.closed`) are added to `ERROR_CODES` with an
  English string in the same way.
- **Money** is paise, quantities thousandths of a base unit, tax rates basis
  points and times UTC, everywhere.
- **Every money and quantity field has an upper limit** (decisions.md,
  sign in 12): `.max(MAX_AMOUNT_PAISE)` and `.max(MAX_QUANTITY_MILLI)`, two
  constants the first money feature adds to `packages/shared` (proposal: ₹1
  crore, which is 1,000,000,000 paise, and 1,000 kg, which is 1,000,000,000
  thousandths of a gram). A percent is at most 10000 basis points.

## Specs in build order

The order follows `docs/build-plan.md`. "Built" means the server part is
merged.

| Build plan    | Spec                                                                                                               | Status                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| 1.3, 1.3b     | [Live updates and offline devices](everyday-live-updates.md)                                                       | Server built                     |
| 1.4           | [Sign in](everyday-sign-in.md)                                                                                     | Partly built                     |
| 1.4, 8.1      | [Staff profiles, roles and permissions](staff-profiles-and-roles.md)                                               | Tables built                     |
| 1.5           | [Device pairing and approval](everyday-device-pairing.md)                                                          | Server built                     |
| 1.9, M0       | [Connecting in the shop or from outside](everyday-connection.md)                                                   | Server built (phone: M0)         |
| W0, M0        | [Focus mode](everyday-focus-mode.md)                                                                               | Server built (screens: W0, M0)   |
| 1.6, 4.6      | [Bill, GST and numbering](billing-bill-and-tax.md)                                                                 | Issue, reprint, pre-bill built   |
| 1.6, 8.6      | [Activity log](staff-activity-log.md)                                                                              | Not built                        |
| 1.7           | [Business details, tax setup and numbering](settings-business-tax-numbering.md) (also how every setting is stored) | Business built (1.7b)            |
| 1.7           | [Service style](settings-service-style.md)                                                                         | Server built (4.1e)              |
| 10.3a         | [Limits on wrong tries from outside](everyday-rate-limits.md)                                                      | Built (rate limits part of 10.3) |
| 1.7           | [First-run setup](everyday-first-run-setup.md)                                                                     | Built so far (1.7c, 1.11)        |
| 4.1a, 4.9     | [Start of shift and day close](billing-shift-and-day-close.md)                                                     | Part built                       |
| 1.7, W1, W8   | [Staff and kitchen rules, module switches, theme](settings-rules-modules-theme.md)                                 | Not built                        |
| 2.1, 2.2      | [Menu items, categories and the billing catalogue](menu-items-and-categories.md)                                   | Built (2.1, 2.2). Photo: 2.2b    |
| 2.3           | [Add-ons, prices by order type and branch](menu-addons-and-prices.md)                                              | Built (2.3)                      |
| 2.4           | [Sold out and time-limited dishes](menu-availability.md)                                                           | Built (2.4, 2.5b)                |
| 2.5           | [Combos](menu-combos.md)                                                                                           | Server built (2.5)               |
| 2.6           | [Menu import and export](menu-import-export.md)                                                                    | Built (2.6, 2.6b, 2.6c, 2.6d)    |
| 3.1           | [Floor plan editor](tables-floor-plan-editor.md)                                                                   | Server built (3.1)               |
| 3.2, 6.1, 6.2 | [Printers, stations and printing](everyday-printing.md)                                                            | Printers and stations (3.2)      |
| 4.1b to 4.1d  | [New bill and adding dishes](billing-new-bill.md)                                                                  | Server built (to 4.1d)           |
| 4.2           | [Open bills, hold and resume](billing-open-bills-and-hold.md)                                                      | Server built (4.2)               |
| 4.3           | [Tables: floor plan, status and moving a party](tables-floor-plan-and-status.md)                                   | Partly built (4.3)               |
| 4.4           | [Customers and points](billing-customers-and-points.md)                                                            | Partly built (4.4)               |
| 4.5           | [Discounts](billing-discounts.md)                                                                                  | Built, server only (4.5)         |
| 4.6           | [Bills today](billing-bills-today.md)                                                                              | Not built                        |
| 4.7           | [Take payment](billing-payment.md)                                                                                 | Not built                        |
| 4.8           | [Cancel or change a bill](billing-bill-changes.md)                                                                 | Not built                        |
| 4.10, M1      | [Captain orders on the phone](tables-captain-orders.md)                                                            | Not built                        |
| 4.10, W4      | [Tokens and the customer token screen](tokens-counter-and-token-screen.md)                                         | Not built                        |
| 5.1           | [KOT creation and routing by station](kitchen-kot-creation-and-routing.md)                                         | Not built                        |
| 5.2           | [Kitchen screen (three lanes)](kitchen-screen-lanes.md)                                                            | Not built                        |
| 5.3           | [Kitchen alerts: late orders and food ready](kitchen-alerts.md)                                                    | Not built                        |
| 5.3, W1       | [Notifications](everyday-notifications.md)                                                                         | Not built                        |
| 6.3           | [WhatsApp bill](billing-whatsapp-bill.md)                                                                          | Not built                        |
| 6.4           | [Bill design and payslip design](settings-bill-and-payslip-design.md)                                              | Not built                        |
| 7.1           | [Raw materials, units and the stock ledger](inventory-materials-and-stock.md)                                      | Not built                        |
| 7.2           | [Purchases and suppliers](inventory-purchases-and-suppliers.md)                                                    | Not built                        |
| 7.3           | [Recipes and stock deduction](inventory-recipes-and-deduction.md)                                                  | Not built                        |
| 7.4           | [Wastage and stock count](inventory-wastage-and-count.md)                                                          | Not built                        |
| 7.5           | [Low stock, reorder and dish costing](inventory-low-stock-and-costing.md)                                          | Not built                        |
| 8.2           | [Shifts and weekly roster](staff-shifts-and-roster.md)                                                             | Not built                        |
| 8.3           | [Attendance and the check-in kiosk](staff-attendance.md)                                                           | Not built                        |
| 8.4           | [Leave](staff-leave.md)                                                                                            | Not built                        |
| 8.5           | [Salary, advances, payroll and payslips](staff-payroll.md)                                                         | Not built                        |
| 9.1           | [Expenses and recurring expenses](expenses-add-and-recurring.md)                                                   | Not built                        |
| 9.2           | [Cash book](reports-cash-book.md)                                                                                  | Not built                        |
| 9.2b          | [Heavy jobs in worker threads](everyday-heavy-jobs.md)                                                             | Not built                        |
| 9.2c, 9.2d    | [Report totals (summary tables) and refreshing them](reports-summary-totals.md)                                    | Not built                        |
| 9.3           | [Sales reports and GST report](reports-sales-and-gst.md)                                                           | Not built                        |
| 9.4           | [Inventory reports and staff reports](reports-stock-and-staff.md)                                                  | Not built                        |
| 9.5           | [Profit and loss, and the owner's day](reports-profit-and-dashboard.md)                                            | Not built                        |
| 9.6           | [Export reports as PDF or Excel](reports-export.md)                                                                | Not built                        |
| 10.1          | [Backups and restore](settings-backups.md)                                                                         | Not built                        |
| 10.2          | [Updates and remote access](settings-updates-and-remote-access.md)                                                 | Not built                        |
| 10.2, 10.6    | [Updater: new versions on the main computer](everyday-updater.md)                                                  | Not built                        |
| 10.7, 10.8    | [Installing Savora at a shop](everyday-installation.md)                                                            | Not built                        |
| 10.9          | [Counter app (Savora desktop app)](everyday-counter-app.md)                                                        | Not built                        |
| 1.9, M0, 10.9 | [Phone and counter app updates](everyday-app-updates.md)                                                           | Not built                        |
| C1 to C4      | [Savora cloud](everyday-savora-cloud.md)                                                                           | Not built                        |
| 10.4, 10.5    | [Keeping records, pruning live events and old years](settings-records-and-archive.md)                              | Not built                        |
| W0, W1        | [Search and commands (Ctrl K) and list search](everyday-search.md)                                                 | Not built                        |
| W0            | [Empty, loading and error states](everyday-screen-states.md)                                                       | Not built                        |

When a feature is built, its pull request changes its row to "Built (#PR)"
and the spec's own Status line.

## Live events

Every event the specs use. "Built" ones are already in `LIVE_EVENT_TYPES`.

| Event                                                  | Built or new | Spec that sends it                                                                                                                  |
| ------------------------------------------------------ | ------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `bill.created`, `bill.item_added`, `bill.item_changed` | Built        | [New bill](billing-new-bill.md), [Captain orders](tables-captain-orders.md)                                                         |
| `bill.updated`                                         | Built        | [Open bills](billing-open-bills-and-hold.md), [Discounts](billing-discounts.md), [Customers](billing-customers-and-points.md)       |
| `bill.cancelled`                                       | New          | [Bill changes](billing-bill-changes.md)                                                                                             |
| `bill.sent`                                            | New          | [WhatsApp bill](billing-whatsapp-bill.md)                                                                                           |
| `payment.taken`                                        | Built        | [Payment](billing-payment.md)                                                                                                       |
| `shift.opened`                                         | Built        | [Start of shift and day close](billing-shift-and-day-close.md)                                                                      |
| `shift.closed`                                         | New          | [Start of shift and day close](billing-shift-and-day-close.md)                                                                      |
| `kot.created`, `kot.status`                            | Built        | [KOT creation](kitchen-kot-creation-and-routing.md), [Kitchen screen](kitchen-screen-lanes.md), [Kitchen alerts](kitchen-alerts.md) |
| `token.called`                                         | New          | [Tokens](tokens-counter-and-token-screen.md)                                                                                        |
| `table.status`, `table.seated`, `table.moved`          | Built        | [Tables](tables-floor-plan-and-status.md)                                                                                           |
| `layout.saved`                                         | Built        | [Floor plan editor](tables-floor-plan-editor.md)                                                                                    |
| `menu.changed`                                         | Built        | The menu specs                                                                                                                      |
| `printer.changed`                                      | Built        | [Printing](everyday-printing.md)                                                                                                    |
| `dish.availability`                                    | Built        | [Sold out](menu-availability.md)                                                                                                    |
| `stock.changed`                                        | New          | The inventory specs                                                                                                                 |
| `purchase.saved`                                       | New          | [Purchases](inventory-purchases-and-suppliers.md)                                                                                   |
| `staff.changed`                                        | New          | [Staff profiles](staff-profiles-and-roles.md)                                                                                       |
| `staff.checkin`, `staff.checkout`                      | Built        | [Attendance](staff-attendance.md)                                                                                                   |
| `attendance.changed`                                   | New          | [Attendance](staff-attendance.md)                                                                                                   |
| `roster.published`                                     | New          | [Roster](staff-shifts-and-roster.md)                                                                                                |
| `leave.changed`                                        | New          | [Leave](staff-leave.md)                                                                                                             |
| `payroll.changed`                                      | New          | [Payroll](staff-payroll.md)                                                                                                         |
| `expense.added`                                        | Built        | [Expenses](expenses-add-and-recurring.md), [Purchases](inventory-purchases-and-suppliers.md), [Payroll](staff-payroll.md)           |
| `expense.changed`                                      | New          | [Expenses](expenses-add-and-recurring.md)                                                                                           |
| `setting.changed`                                      | Built        | The settings specs                                                                                                                  |
| `design.saved`                                         | Built        | [Bill and payslip design](settings-bill-and-payslip-design.md)                                                                      |
| `device.changed`                                       | New          | [Device pairing](everyday-device-pairing.md)                                                                                        |
| `notification.created`, `notification.read`            | New          | [Notifications](everyday-notifications.md)                                                                                          |
| `printer.alert`                                        | New          | [Printing](everyday-printing.md)                                                                                                    |
| `system.maintenance`, `system.restored`                | New          | [Backups](settings-backups.md), [Updates](settings-updates-and-remote-access.md)                                                    |
| `system.updated`                                       | New          | [Updater](everyday-updater.md), [Updates](settings-updates-and-remote-access.md)                                                    |
| `totals.updated`                                       | New          | [Report totals](reports-summary-totals.md)                                                                                          |

## Default roles (proposal)

The plan names the roles but not what each may do, and only owner, cashier
and cook exist in the sample data. This is a proposal for Vijay to confirm
before first-run setup (1.7) makes the roles.

| Role    | Permission keys                                                                                                                                                                                                                          |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner   | Everything (locked)                                                                                                                                                                                                                      |
| Manager | Everything except `role.manage` (so managers may approve devices and change settings, as the settings and device specs say)                                                                                                              |
| Cashier | `bill.create`, `bill.edit`, `bill.discount` (within the cashier limit), `bill.reprint`, `payment.take`, `table.manage`, `customer.manage`, `expense.add`, `menu.view`, `dish.availability` (the sample data, plus discount and sold out) |
| Captain | `bill.create`, `bill.edit`, `table.manage`, `menu.view`, `dish.availability`, `kot.view`                                                                                                                                                 |
| Cook    | `kot.view`, `kot.update`, `dish.availability` (the sample data), plus `menu.view`                                                                                                                                                        |
| Helper  | None (attendance only, with a PIN)                                                                                                                                                                                                       |

## Open questions across specs

Each spec lists its own. These are the ones that touch several features or
the data model, so they are worth answering first.

1. **When a bill gets its number:** at payment, with an unnumbered pre-bill
   before it (this set of specs), or when the bill is printed before payment?
   ([Bill, GST and numbering](billing-bill-and-tax.md))
2. **Bill number series per order type** or one series?
   ([New bill](billing-new-bill.md)) **Decided (decision 196):** one series.
3. **How customers earn and use points.**
   ([Customers and points](billing-customers-and-points.md))
4. **Default permissions for manager, captain and helper** (table above).
5. **Kitchen late time:** 20 minutes (plan) or 15 (prototype setting)?
   ([Kitchen alerts](kitchen-alerts.md))
6. **Business day after midnight:** which date do late-night bills and
   tokens belong to? ([Day close](billing-shift-and-day-close.md)) **Decided
   (D12, decision 119):** the day the shop opened, up to a cut-off hour each
   branch sets, 4 AM by default.
7. **One shift per branch or per counter?**
   ([Day close](billing-shift-and-day-close.md))
8. **Where a discount lives before the bill exists** (`BillDiscount` has only
   `billId`). ([Discounts](billing-discounts.md))
9. **How money moves when a paid bill is cancelled.**
   ([Bill changes](billing-bill-changes.md))
10. **Columns and tables the specs need that the data model lacks:**
    purchase orders, purchase status and due date, item time windows and HSN
    codes, shift note and float, roster kinds and published mark, attendance
    fix requests, half-day leave,
    notification read marks per person, a KOT late mark, and a cancelled
    quantity with one row per cancel on order lines. Each is listed
    in its spec.
11. **Decisions still marked "proposal" in the build plan** that specs
    assume: D6 (ids made on the device, yes), D7 (WhatsApp by `wa.me` link),
    D8 (printing, Excel and PDF libraries).
12. **Prototype and docs that disagree:** kitchen sound default, "Takeaway"
    in the bill header, 4-digit kiosk PIN, owner sign in by phone number, the
    search screen's "search bar at the top", two token screens, and the
    Waiter role. Each is listed in its spec.
