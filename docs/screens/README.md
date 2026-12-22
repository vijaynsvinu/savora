# Prototype screens

Every screen in the clickable prototype ([restaurant-app-prototype.html](../prototype/restaurant-app-prototype.html)), with its screen id. Open one by adding `#<screen id>` to the prototype's address, for example `restaurant-app-prototype.html#f-bill`.

**Pictures:** run `pnpm exec playwright install chromium` once, then `pnpm screenshots` (or `pnpm screenshots f-bill f-pay` for some). It saves `<screen id>.png` here for each screen: desktop at 1280 x 620 (the size every screen must fit) plus a `<screen id>.full.png` of the whole page, phone at 390 x 844. It also rewrites this page with a picture link on each row. The pictures were not made in the pull request that added this page, because the cloud computer it was written on has no browser.

Claude Code compares a built screen with its picture: open the running app (`pnpm dev`) and the picture side by side, or use the Playwright MCP to take the same picture of the app and compare.

## Billing

| Screen id      | Name                                 | Kind                     |
| -------------- | ------------------------------------ | ------------------------ |
| `bill-counter` | Counter billing                      | desktop                  |
| `bill-dialogs` | Item options, payment and held bills | desktop                  |
| `bill-tables`  | Table map                            | desktop                  |
| `bill-today`   | Bills today                          | desktop                  |
| `bill-phone`   | Counter billing, phone               | phone                    |
| `bill-sheet`   | Bill sheet, phone                    | phone                    |
| `f-bill`       | Billing                              | desktop, not in the menu |
| `f-pay`        | Take payment                         | desktop, not in the menu |
| `f-tables`     | Tables                               | desktop, not in the menu |
| `f-captain`    | Captain order                        | desktop, not in the menu |

## Kitchen

| Screen id         | Name            | Kind                                  |
| ----------------- | --------------- | ------------------------------------- |
| `kitchen-display` | Kitchen display | desktop                               |
| `kitchen-phone`   | Kitchen, phone  | phone                                 |
| `f-kitchen`       | Kitchen         | desktop, not in the menu              |
| `f-tokens`        | Token screen    | desktop, full screen, not in the menu |

## Menu

| Screen id           | Name                                  | Kind                     |
| ------------------- | ------------------------------------- | ------------------------ |
| `menu-items`        | Menu items and categories             | desktop                  |
| `menu-editor`       | Item editor                           | desktop                  |
| `menu-combos`       | All combos                            | desktop                  |
| `menu-combo-editor` | Combo editor, Excel import and export | desktop                  |
| `menu-picker`       | Combo picker at billing               | desktop                  |
| `menu-phone`        | Menu stock switch, phone              | phone                    |
| `menu-picker-phone` | Combo picker, phone                   | phone                    |
| `f-soldout`         | Sold out items                        | desktop, not in the menu |

## Inventory

| Screen id       | Name                       | Kind    |
| --------------- | -------------------------- | ------- |
| `inv-stock`     | Stock                      | desktop |
| `inv-material`  | Material and stock history | desktop |
| `inv-purchases` | Purchases                  | desktop |
| `inv-suppliers` | Suppliers                  | desktop |
| `inv-count`     | Stock count and wastage    | desktop |
| `inv-reorder`   | Reorder and dish costing   | desktop |
| `inv-ph-buy`    | Market buy                 | phone   |
| `inv-ph-waste`  | Wastage                    | phone   |
| `inv-ph-count`  | Stock count                | phone   |
| `inv-ph-low`    | Low stock                  | phone   |

## Staff

| Screen id            | Name                  | Kind                                  |
| -------------------- | --------------------- | ------------------------------------- |
| `staff-team`         | Team                  | desktop                               |
| `staff-profile`      | Staff profile         | desktop                               |
| `staff-roles`        | Roles and permissions | desktop                               |
| `staff-roster`       | Shifts and roster     | desktop                               |
| `staff-attendance`   | Attendance            | desktop                               |
| `staff-kiosk`        | Counter check-in      | desktop, full screen                  |
| `staff-leave`        | Leave and advances    | desktop                               |
| `staff-payroll`      | Payroll               | desktop                               |
| `staff-payslip`      | Payslip               | desktop                               |
| `staff-ph-checkin`   | Check in              | phone                                 |
| `staff-ph-mine`      | My attendance         | phone                                 |
| `staff-ph-leave`     | Apply for leave       | phone                                 |
| `staff-ph-slips`     | My payslips           | phone                                 |
| `staff-ph-approvals` | Approvals             | phone                                 |
| `f-checkin`          | Staff check-in        | desktop, full screen, not in the menu |

## Expenses and reports

| Screen id        | Name               | Kind                     |
| ---------------- | ------------------ | ------------------------ |
| `rep-dash`       | Owner dashboard    | desktop                  |
| `rep-exp`        | Expenses           | desktop                  |
| `rep-recurring`  | Recurring expenses | desktop                  |
| `rep-cash`       | Daily cash book    | desktop                  |
| `rep-sales`      | Sales report       | desktop                  |
| `rep-gst`        | GST report         | desktop                  |
| `rep-inv`        | Inventory reports  | desktop                  |
| `rep-staff`      | Staff reports      | desktop                  |
| `rep-pnl`        | Profit and loss    | desktop                  |
| `rep-ph-today`   | Today              | phone                    |
| `rep-ph-add`     | Add expense        | phone                    |
| `rep-ph-cash`    | Cash book          | phone                    |
| `rep-ph-reports` | Reports            | phone                    |
| `f-owner`        | Owner, today       | desktop, not in the menu |
| `f-expense`      | Add expense        | desktop, not in the menu |

## Settings

| Screen id         | Name                      | Kind                     |
| ----------------- | ------------------------- | ------------------------ |
| `set-business`    | Business and tax          | desktop                  |
| `set-bill`        | Bill layout               | desktop                  |
| `set-numbering`   | Numbering and features    | desktop                  |
| `set-printers`    | Printers                  | desktop                  |
| `set-devices`     | Devices                   | desktop                  |
| `set-rules`       | Staff, kitchen and look   | desktop                  |
| `set-theme`       | Theme and colours         | desktop                  |
| `set-backups`     | Backups and remote access | desktop                  |
| `set-updates`     | Updates                   | desktop                  |
| `set-ph-list`     | Settings                  | phone                    |
| `set-ph-printers` | Printers, phone           | phone                    |
| `set-ph-backups`  | Backups and remote, phone | phone                    |
| `set-ph-rules`    | Staff and kitchen, phone  | phone                    |
| `set-phone`       | Phone screens             | desktop, not in the menu |
| `f-layout`        | Floor plan editor         | desktop, not in the menu |
| `f-service`       | Service style             | desktop, not in the menu |
| `f-billdesign`    | Bill design               | desktop, not in the menu |
| `f-payslipdesign` | Payslip design            | desktop, not in the menu |

## Common screens

| Screen id           | Name                            | Kind                     |
| ------------------- | ------------------------------- | ------------------------ |
| `common-signin`     | Sign in at the counter          | desktop, full screen     |
| `common-setup`      | First-run setup                 | desktop, full screen     |
| `common-shift`      | Start of shift                  | desktop, full screen     |
| `common-close`      | Day close and cash count        | desktop                  |
| `common-prints`     | Printed bill and KOT            | desktop                  |
| `common-notif`      | Notifications                   | desktop                  |
| `common-search`     | Search and commands             | desktop                  |
| `common-token`      | Customer token screen           | desktop, full screen     |
| `common-states`     | Empty, loading and error states | desktop                  |
| `common-ph-signin`  | Sign in with PIN                | phone                    |
| `common-ph-pair`    | Pair this phone                 | phone                    |
| `common-ph-offline` | Offline                         | phone                    |
| `common-ph-notif`   | Notifications, phone            | phone                    |
| `p-flows`           | Flows                           | desktop, not in the menu |
