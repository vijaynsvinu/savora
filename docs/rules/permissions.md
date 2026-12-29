# Who can do what

The roles first-run setup makes, and what each may do. The same table is code
in [`packages/shared/src/rules/roles.ts`](../../packages/shared/src/rules/roles.ts)
(`DEFAULT_ROLES`), with a test that every key is real and the owner has them
all. The owner can change any role except Owner later, in Settings, Roles and
permissions; these are only the starting values. It follows the proposal in
the specs index (`docs/specs/README.md`, "Default roles"), which Vijay has not
confirmed yet.

## How permissions work

- **The server is the guard.** Every route checks its permission key with
  `requirePermission`. The apps use the same keys only to hide what the server
  would refuse, never as the real check.
- **Permissions are read from the database on every request** (decision 43),
  so a change to a role takes effect on that person's next request.
  Deactivating a person or blocking a device cuts them off at once too.
- **A PIN sign-in belongs to its device:** its token works only with that
  device's `X-Device-Token`, and signing out ends every token of the person
  (security review, 29 Dec 2026).
- **Owner is locked:** it always has every permission, can't be edited or
  removed, and there is always at least one active owner.
- **Manager PIN on the spot:** for the actions in `APPROVABLE_PERMISSIONS`
  (`bill.discount`, `bill.cancel`, `payment.refund`), a person without the
  permission can still finish when a manager or owner types their PIN on the
  same screen. The approver must hold the permission (and, for a discount, a
  limit that covers it). The approver's id is saved on the record and in the
  audit log. A wrong PIN counts toward the approver's own 5 minute lock.
- **Owner and manager** sign in with a password where they reach from the
  internet, and a PIN at the counter. Everyone else uses a PIN.

## Roles against permission keys

| Permission          | Owner | Manager | Cashier | Captain | Cook | Helper |
| ------------------- | ----- | ------- | ------- | ------- | ---- | ------ |
| `bill.create`       | ✓     | ✓       | ✓       | ✓       |      |        |
| `bill.edit`         | ✓     | ✓       | ✓       | ✓       |      |        |
| `bill.cancel`       | ✓     | ✓       |         |         |      |        |
| `bill.discount`     | ✓     | ✓       | ✓       |         |      |        |
| `bill.reprint`      | ✓     | ✓       | ✓       |         |      |        |
| `payment.take`      | ✓     | ✓       | ✓       |         |      |        |
| `payment.refund`    | ✓     | ✓       |         |         |      |        |
| `table.manage`      | ✓     | ✓       | ✓       | ✓       |      |        |
| `kot.view`          | ✓     | ✓       |         | ✓       | ✓    |        |
| `kot.update`        | ✓     | ✓       |         |         | ✓    |        |
| `menu.view`         | ✓     | ✓       | ✓       | ✓       | ✓    |        |
| `menu.manage`       | ✓     | ✓       |         |         |      |        |
| `dish.availability` | ✓     | ✓       | ✓       | ✓       | ✓    |        |
| `inventory.view`    | ✓     | ✓       |         |         |      |        |
| `inventory.manage`  | ✓     | ✓       |         |         |      |        |
| `staff.view`        | ✓     | ✓       |         |         |      |        |
| `staff.manage`      | ✓     | ✓       |         |         |      |        |
| `attendance.manage` | ✓     | ✓       |         |         |      |        |
| `payroll.manage`    | ✓     | ✓       |         |         |      |        |
| `expense.add`       | ✓     | ✓       | ✓       |         |      |        |
| `expense.manage`    | ✓     | ✓       |         |         |      |        |
| `report.view`       | ✓     | ✓       |         |         |      |        |
| `report.refresh`    | ✓     | ✓       |         |         |      |        |
| `customer.manage`   | ✓     | ✓       | ✓       |         |      |        |
| `settings.manage`   | ✓     | ✓       |         |         |      |        |
| `device.manage`     | ✓     | ✓       |         |         |      |        |
| `role.manage`       | ✓     |         |         |         |      |        |
| `branch.all`        | ✓     |         |         |         |      |        |
| `data.archive`      | ✓     |         |         |         |      |        |

`report.refresh` and `data.archive` are new keys, added to `PERMISSIONS` by the pull
requests that build them: `report.refresh` by 9.2d (decision 122),
`data.archive` by 10.5 for the financial year setting (decision 124).

The helper has no permissions: checking in and out at the kiosk needs only
their own PIN.

## Actions and what they need

The same actions, grouped as people think of them. "PIN" means a manager PIN
on the spot works for someone without the key.

| Action                                           | Needs                                                                | Notes                                                              |
| ------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Open a new bill (table, token, parcel, delivery) | `bill.create`                                                        | Needs an open shift; a delivery's phone needs no `customer.manage` |
| Add or change dishes, notes, quantities          | `bill.edit`                                                          | Captains too, from the phone                                       |
| Send to kitchen                                  | `bill.edit`                                                          | Refused while held                                                 |
| Take a sent dish off                             | `bill.edit`, plus PIN if `billing.rules.sentDishCancelNeedsApproval` | Reason required; Cancelled KOT                                     |
| Give a discount within your limit                | `bill.discount` and a limit in `discount.limits`                     | Reason required                                                    |
| Give a discount over your limit                  | PIN from someone whose limit covers it                               |                                                                    |
| Hold and resume                                  | `bill.edit`                                                          |                                                                    |
| Print a pre-bill                                 | `bill.create`                                                        | Table turns "wants bill"                                           |
| Take payment                                     | `payment.take`                                                       | Not offline                                                        |
| Reprint a bill                                   | `bill.reprint`                                                       | Prints "Duplicate"                                                 |
| Cancel a paid bill                               | `bill.cancel` or PIN                                                 | Reason, audit log                                                  |
| Give money back                                  | `payment.refund` or PIN                                              | V1: only through a bill cancel                                     |
| Add a customer's phone to a bill                 | `customer.manage`                                                    |                                                                    |
| Seat, move a party, mark served                  | `table.manage`                                                       |                                                                    |
| Edit the floor plan                              | `settings.manage`                                                    |                                                                    |
| See the kitchen screen                           | `kot.view`                                                           |                                                                    |
| Move tickets, tick dishes, call a token          | `kot.update`                                                         |                                                                    |
| Mark a dish sold out or back                     | `dish.availability`                                                  | Phone or counter                                                   |
| Change the menu, prices, combos                  | `menu.manage`                                                        |                                                                    |
| Open the menu editor's lists, or export the menu | `menu.manage`                                                        | Every branch's prices; billing reads the catalogue on `menu.view`  |
| See the billing catalogue and what is sold out   | `menu.view`                                                          |                                                                    |
| Start of shift, day close                        | `payment.take`                                                       | Who checks a count: open question                                  |
| Add an expense                                   | `expense.add`                                                        |                                                                    |
| Edit or delete an expense, recurring expenses    | `expense.manage`                                                     |                                                                    |
| Purchases, wastage, stock count                  | `inventory.manage`                                                   |                                                                    |
| See stock                                        | `inventory.view`                                                     |                                                                    |
| Add or change staff, PINs                        | `staff.manage`                                                       |                                                                    |
| Approve leave, fix attendance                    | `attendance.manage`                                                  |                                                                    |
| Payroll, advances, payslips                      | `payroll.manage`                                                     |                                                                    |
| Ask for your own leave, see your own payslips    | signed in                                                            | Only your own                                                      |
| Check in and out at the kiosk                    | your own PIN                                                         | Three wrong PINs lock the name for 5 minutes                       |
| Reports and the owner's day                      | `report.view`                                                        |                                                                    |
| Refresh report totals                            | `report.refresh`                                                     | Without `branch.all`: own branch, a year                           |
| Financial year month, view old records (Later)   | `data.archive`                                                       | Owner only                                                         |
| Settings, printers, service style, designs       | `settings.manage`                                                    |                                                                    |
| Approve or block a device                        | `device.manage`                                                      | The approver sets the device's kind                                |
| See every role's discount limits                 | `role.manage`                                                        | Others see only their own role's limit                             |
| See the shop's network addresses                 | `settings.manage` or `device.manage`                                 | Others get the default and `hidden`                                |
| Sign out (ends every sign-in of the person)      | signed in                                                            |                                                                    |
| Change what a role may do                        | `role.manage`                                                        | Owner only                                                         |

## Discount limits (setting `discount.limits`)

One limit per role id: the most percent and the most flat amount that role
may give without help. The starting values (`DEFAULT_DISCOUNT_LIMITS`):

| Role    | Most percent | Most flat |
| ------- | ------------ | --------- |
| Owner   | 100%         | no limit  |
| Manager | 50%          | ₹1,000    |
| Cashier | 10%          | ₹100      |

The limit covers all the discounts of a bill together (decision 194). A flat discount must also fit inside the percent limit of the bill, so typing
rupees can't get round the percent cap (₹100 off a ₹150 bill is 67%, which a
cashier may not give alone). `isDiscountWithinLimit` takes the bill's totals and
all its discounts for this.

A percent above the smallest of these percents takes off no more than it did
when it was given, however many dishes are added (decision 195).

A role with `bill.discount` but no row may give no discount without a PIN.
`isDiscountWithinLimit` does the check; the server runs it, the screen uses it
to decide whether to show the PIN pad first.

## Open questions

- Confirm the default permissions for manager, captain and helper.
- Who may check a day close count: a new key such as `shift.check`, rather
  than reusing `bill.cancel`?
- May a manager type their PIN on a captain's phone, or only at the counter?
- Do captains see prices?
- Is a waiter (in the prototype) a captain?
