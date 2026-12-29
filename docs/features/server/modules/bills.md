# Bills

The numbered GST bill. It is made by payment, which is not built yet (4.7), so
today there is no way to make one by hand. The tests in
`apps/server/tests/modules/bills.test.ts` cover it.

## What it does

- Gives the next number of the shared series, like `MN/26-27/00001`.
- Saves subtotal, discount, CGST, SGST, round-off and total, and what each
  discount took off.
- Locks the order: no dish, discount or hold change after it.
- A reprint counts one more print. Printing itself comes with 6.1.

## Calls

| Call                          | Needs          | Answer  |
| ----------------------------- | -------------- | ------- |
| `GET /bills/:billId`          | `bill.create`  | `IBill` |
| `POST /bills/:billId/reprint` | `bill.reprint` | `IBill` |

## What is refused

| Answer                     | When                                     |
| -------------------------- | ---------------------------------------- |
| `404 request.not_found`    | No such bill in your branch              |
| `409 order.held`           | Making a bill from a held order          |
| `409 order.empty`          | The order has no dishes                  |
| `409 order.closed`         | Already billed or cancelled              |
| `409 bill.number_too_long` | The numbering format has run out of room |
| `409 branch.fssai_missing` | The branch has no FSSAI number yet       |
