# Bills: opening, dishes and hold

Every sale starts as a bill for a table, a token, a parcel or a delivery. So
far the server opens the bill, adds dishes with their sizes, add-ons and combo
choices, changes or removes a line, lists the running bills and holds one.

## Try it

Run `pnpm db:migrate`, `pnpm db:seed` and `pnpm dev`, then send the calls in
[docs/api/orders.http](../../../api/orders.http) from top to bottom, on the same
day.

| Step | Call                       | You should see                           |
| ---- | -------------------------- | ---------------------------------------- |
| 1    | Asha signs in              | A token                                  |
| 2    | Open the shift             | `201`, or `409` if one is already open   |
| 3    | A table bill for T1        | `201`, the table and 3 guests            |
| 4    | A token bill, then parcel  | Token numbers one after the other        |
| 5    | A delivery                 | `201`, with the customer and the address |
| 6    | Read the table bill        | The same bill                            |
| 7    | Load the sample menu       | Dishes added (skipped if already there)  |
| 8    | 2 Masala Dosa, 2 coffee    | The table bill totals ₹221.00            |
| 9    | Send the coffee line again | `200`, and still two lines               |
| 10   | Extra butter, on the dosa  | The group and the dish offering it       |
| 11   | A dosa with extra butter   | Unit price ₹95.00, total ₹320.00         |
| 12   | A combo with a drink pick  | Unit price ₹120.00, total ₹446.00        |
| 13   | The combo with no pick     | `400`, a drink must be picked            |
| 14   | 3 coffees and a new note   | `200`, total ₹473.00                     |
| 15   | Take the combo off         | `200`, total ₹347.00                     |
| 16   | Take it off again          | `200`, and nothing changes               |
| 17   | Turn tables off            | `409`, T1 has a bill open                |
| 18   | Table service only         | `200`, then a token bill is `409`        |
| 19   | Both, first token 101      | `200`, and the next token is 101         |
| 20   | List the open bills        | Every running bill, newest first         |
| 21   | Hold T1, then hold again   | `200`, then `409`                        |
| 22   | A dish on the held bill    | `201`                                    |
| 23   | Resume it                  | `200`, open again                        |

## What is refused

- A bill with no shift open: `409 shift.not_open`.
- A kind of bill the service style does not offer:
  `409 service_style.not_allowed`.
- A second bill for a taken table: `409 table.occupied`.
- Holding a held bill (`409 order.not_open`), resuming one that is not held
  (`409 order.not_held`), or either on a paid bill (`409 order.closed`).
- A field of another order type, or a delivery without phone, name and
  address: `400`.
- Anyone without `bill.create`, such as Ravi the cook: `403`.
- A dish on a paid bill (`409 order.closed`), a sold out dish
  (`409 dish.unavailable`) or one outside its times (`409 dish.not_served_now`).
- Picks under a group's minimum or over its maximum, another dish's add-on,
  or a choice on a dish that is not a combo: `400`.
- A combo with a sold out dish in it: `409 dish.unavailable`.
- More of a dish that has sold out: `409`. Fewer, or removing it, still works.
- Fewer than were sent to the kitchen, a new note on a sent dish, or removing
  it: `409 line.sent`.

## Tested automatically

`apps/server/tests/modules/orderLines.test.ts` covers the dishes: prices,
totals, tax settings, add-ons, combos, changing and removing, and each
refusal.

`apps/server/tests/modules/orders.test.ts`: the refusals above, twenty bills at
once getting different numbers, two bills racing for one table, a bill sent
twice, branches kept apart, and no customer details in the live event.

`apps/server/tests/modules/openOrders.test.ts`: the list, hold and resume, two
devices at the same moment, and what the other screens are told.

## Not built yet

Sending to the kitchen and cancelling a sent dish (5.1), payment (4.7), and any
screen. Both 5.1 and 4.7 must refuse a held bill.
