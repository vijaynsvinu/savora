# Customers on a bill

A bill can carry a customer's phone number. The server finds them by it, or
makes them, and shows their name, visits, points and usual dish. A delivery
does this by itself from the phone typed with the bill. Visits and points will
change when payment is built.

## Try it

Run `pnpm db:migrate`, `pnpm db:seed` and `pnpm dev`, then send the calls in
[docs/api/customers.http](../../../api/customers.http) from top to bottom.

| Step | Call               | You should see                         |
| ---- | ------------------ | -------------------------------------- |
| 1    | Asha signs in      | A token                                |
| 2    | Open the shift     | `201`, or `409` if one is already open |
| 3    | Look up 9811111111 | Kiran, 0 visits, no usual dish yet     |
| 4    | A token bill       | `201`                                  |
| 5    | Add the customer   | The bill now shows Kiran               |
| 6    | Take them off      | The customer is `null`                 |
| 7    | A 5 digit number   | `400`                                  |

## Who sees the customer

With `customer.manage` (owner, manager, cashier). A captain does not. A
delivery's name, phone and address also show to whoever may open bills.

## What is refused

| Answer                           | When                                      |
| -------------------------------- | ----------------------------------------- |
| `400`                            | The phone is not a 10 digit mobile number |
| `403`                            | No `customer.manage`                      |
| `404 request.not_found`          | The bill is not in your branch            |
| `409 order.closed`               | The bill is billed or cancelled           |
| `409 order.delivery_needs_phone` | Removing a delivery's phone               |

## Points

Turn the rule on first (`PUT /settings/customer.points`). Then, on a bill with a
customer, `PUT /orders/:orderId/points` takes their points off and
`DELETE` puts them back. Paying counts the visit and earns points, listed by
`GET /customers/:customerId/points`.

| Answer                      | When                                  |
| --------------------------- | ------------------------------------- |
| `409 order.no_customer`     | No customer on the bill               |
| `409 points.off`            | The points rule is off                |
| `409 points.too_few`        | Under the minimum, or spent already   |
| `409 points.bill_too_small` | The bill needs fewer than the minimum |

Only the owner may change the points rule.
