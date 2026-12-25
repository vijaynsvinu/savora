# Business rules

The rules every feature follows, gathered in one place, with real numbers, so
features work the same way and each rule can become a test. The feature specs
in `docs/specs/` say what each feature does; these pages hold the rules that
cross features. Where a spec and these pages disagree, stop and ask Vijay,
then fix whichever is wrong in the same pull request.

| Page                                            | What it holds                                                                                                                                                                   | Where it is code or a test                                     |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| [Worked bill examples](bill-examples.md)        | 19 bills with exact paise: GST split, prices with or without GST, discounts, combos, add-ons, parcel prices, split payment, a dish cancelled after its KOT, round-off, ₹0 bills | `packages/shared/tests/rules/billExamples.test.ts`             |
| [Status lifecycles](lifecycles.md)              | A state diagram for order, line, KOT, table, token, bill, payment, shift, device, staff, leave, payroll, stock count, purchase                                                  | `packages/shared/src/rules/lifecycles.ts` and its tests        |
| [Who can do what](permissions.md)               | Roles against permission keys, every action and what it needs, manager PIN approvals, discount limits                                                                           | `packages/shared/src/rules/roles.ts`, `ruleSettings.ts`        |
| [Clashes and failures](clashes-and-failures.md) | Two people at once, offline phones, printers down, resends, money, numbers, sign in, dates, stock                                                                               | Each row is a test case (ids CL, OF, PR, PM, NU, SI, TD, ST)   |
| [Live event catalogue](live-events.md)          | Every live event, its payload, who sends it and which screens react                                                                                                             | `LIVE_EVENT_TYPES` in `packages/shared/src/events.ts`          |
| [A full day](day-walkthroughs.md)               | Opening, a breakfast token rush, a lunch rush with captains, dinner and day close, as end-to-end test scenarios                                                                 | Server tests from Phase 4, browser tests from W3               |
| [Indian billing rules](indian-billing.md)       | GST rate, what a tax invoice shows, bill numbers, FSSAI number, composition, service charge, with sources                                                                       | Bill printing (6.1, 6.4) and numbering (1.6)                   |
| [The sample restaurant](sample-restaurant.md)   | The menu, tables, staff and three closed days of bills that the seed and tests use                                                                                              | `packages/shared/src/fixtures/sampleRestaurant.ts`             |
| [Database indexes](indexes.md)                  | The few indexes each table needs, and why no more (decision 125)                                                                                                                | Each table's Prisma schema; the slow-query warning in the logs |

Words used on these pages are in the [glossary](../glossary.md).

## How to turn a rule into a test

1. Find the rule's id (BE-06, CL-04, OF-03, a lifecycle move, a walkthrough
   step).
2. Write the test in the feature's pull request with the id in its name, like
   `it('CL-04 a second payment for a paid bill gets order.closed')`.
3. Use the sample restaurant's dishes, people and tables, so the numbers match
   these pages.
4. If the test shows a rule is wrong, fix the page and the test together and
   say so in the pull request.

## Rules that became settings (open questions)

Where nothing in the docs or the chats decides a rule, it is a setting with a
sensible default, so the app works now and the owner can change it later. The
defaults are in `packages/shared/src/rules/ruleSettings.ts`. **Each needs
Vijay's answer**, then a line in `docs/decisions.md`.

| Setting                                     | Default                                                                                  | The question                                                                      |
| ------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `discount.limits`                           | Cashier 10% or ₹100, manager 50% or ₹1,000, owner no limit                               | What may each role give without a manager PIN?                                    |
| `customer.points`                           | Off. When on: 1 point per ₹100 of the total, 1 point = ₹1 off, at least 50 points to use | How do customers earn and use points?                                             |
| `billing.rules.sentDishCancelNeedsApproval` | Yes                                                                                      | Does taking a dish off after it reached the kitchen need a manager PIN?           |
| `billing.rules.billCancelMaxDaysBack`       | 0 (today only)                                                                           | How far back may a paid bill be cancelled?                                        |
| `billing.rules.cancelledBillMoney`          | Given back (cash leaves the drawer)                                                      | On a cancel, is the money handed back, or carried to the corrected bill?          |
| `billing.rules.businessDate`                | The date the shift opened                                                                | If the restaurant closes after midnight, which date do late bills belong to?      |
| `billing.rules.cardNeedsReference`          | No                                                                                       | Must a card payment carry the slip's reference number?                            |
| `leave.rules`                               | Year from January, half days allowed, no carry forward                                   | When does the leave year start, are half days allowed, do unused days carry over? |

## Other open questions

- **Default role permissions** for manager, captain and helper
  ([permissions](permissions.md#open-questions)).
- **Tax registration type:** registered, composition, or not registered, so
  the bill says "Tax invoice", "Bill of supply" with the composition
  sentence, or "Bill" ([Indian billing](indian-billing.md#a-restaurant-without-gst-registration-or-under-composition)).
- **Service charge:** left out of V1 because the law allows it only when the
  guest chooses it ([Indian billing](indian-billing.md#service-charge)).
- **One bill number series or one per order type** (one by default).
- **Legal parts of the bill can't be hidden:** this page proposes that the
  bill design editor can't hide the GSTIN, the FSSAI number, the bill number,
  the date or the tax lines, and that a branch can't issue its first bill
  without an FSSAI number.
- **Kitchen late time:** 20 minutes (plan) or 15 (prototype), from the kitchen
  alerts spec.

The specs list more open questions of their own (see `docs/specs/README.md`,
"Open questions across specs").
