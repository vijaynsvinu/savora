# Payments

Paying a running bill: it gets its number, the money is recorded, the table
turns free and every screen sees it close.

## Try it

Run `pnpm db:migrate`, `pnpm db:seed` and `pnpm dev`, then send the calls in
[docs/api/payments.http](../../../api/payments.http) from top to bottom.

| Step | Call                        | You should see                      |
| ---- | --------------------------- | ----------------------------------- |
| 1    | Asha signs in               | A token                             |
| 2    | Open the shift              | `201`, or `409` if one is open      |
| 3    | A parcel bill with a dish   | The bill and its `totalPaise`       |
| 4    | Pay it, with step 3's total | `201`, the numbered bill and change |
| 5    | Send step 4 again           | `200`, the same bill                |

Put the dish id and the total from your own answers into the file first.

With pay first on (the default), a token or parcel can be paid by hand. A table
or delivery bill can't yet: its dishes must be sent to the kitchen first, which
comes with 5.1.

## What is refused

| Answer                        | When                                             |
| ----------------------------- | ------------------------------------------------ |
| `400 validation.failed`       | Cash given too low, or not a cash plus UPI split |
| `403`                         | No `payment.take`                                |
| `409 shift.not_open`          | No open shift                                    |
| `409 order.closed`            | Already paid: the answer says where              |
| `409 order.held`              | The bill is on hold                              |
| `409 order.unsent_items`      | Dishes not sent, unless paid first               |
| `409 payment.amount_mismatch` | The total changed, or the sum is wrong           |

## Not built yet

Visits and points, the kitchen ticket of a pay-first token, stock, printing and
WhatsApp.

## Cancel a bill (4.8)

Calls 5 and 6 in `docs/api/payments.http`. A manager (or anyone with a
manager's PIN) cancels a paid bill: it keeps its number, the cash leaves the
drawer and points go back. With `copy`, a new running bill has the same dishes.
`/orders/:orderId/cancel` throws away a bill not yet paid and frees its table.
