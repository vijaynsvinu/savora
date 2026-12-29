# Bills

The numbered GST bill. It is made by payment, which is not built yet (4.7), so
today there is no way to make one by hand. The pre-bill, the bill a guest checks
before paying, can be tried on a token, parcel or delivery order. A table bill
needs every dish sent to the kitchen, which comes with 5.1, so by hand it answers
`409 order.unsent_items` for now. The tests in
`apps/server/tests/modules/bills.test.ts` cover it.

## What it does

- Gives the next number of the shared series, like `MN/26-27/00001`.
- Saves subtotal, discount, CGST, SGST, round-off and total, and what each
  discount took off.
- Locks the order: no dish, discount or hold change after it.
- A pre-bill takes no number. It turns a table to "wants bill"; a token, parcel
  or delivery order touches no table. Its print comes with 6.1.
- A reprint counts one more print. Printing itself comes with 6.1.

## Calls

| Call                             | Needs          | Answer   |
| -------------------------------- | -------------- | -------- |
| `POST /orders/:orderId/pre-bill` | `bill.create`  | `IOrder` |
| `GET /bills/:billId`             | `bill.create`  | `IBill`  |
| `POST /bills/:billId/reprint`    | `bill.reprint` | `IBill`  |

## What is refused

| Answer                     | When                                     |
| -------------------------- | ---------------------------------------- |
| `404 request.not_found`    | No such bill or order in your branch     |
| `409 order.unsent_items`   | A table pre-bill with dishes not sent    |
| `409 order.held`           | A bill or pre-bill from a held order     |
| `409 order.empty`          | The order has no dishes                  |
| `409 order.closed`         | Already billed or cancelled              |
| `409 bill.number_too_long` | The numbering format has run out of room |
| `409 branch.fssai_missing` | The branch has no FSSAI number yet       |
