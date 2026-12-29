# Discounts

Money off one dish or the whole bill, as a percentage or an amount, with a
reason. Each role has a limit. Above it a manager types their PIN on the same
screen.

| Role    | Without a PIN, up to |
| ------- | -------------------- |
| Owner   | anything             |
| Manager | 50% or ₹1,000        |
| Cashier | 10% or ₹100          |

The limit covers all the discounts of a bill together. A percent above the
cashier’s limit stays at its rupees when dishes are added.

## Try it

Run `pnpm db:migrate`, `pnpm db:generate`, `pnpm db:seed` and `pnpm dev`, then
send the calls in [docs/api/discounts.http](../../../api/discounts.http) from
top to bottom, on a freshly seeded database.

| Step   | Call                            | You should see                |
| ------ | ------------------------------- | ----------------------------- |
| 1 to 7 | Sign in, menu, a bill, 4 dosas  | The bill and its total        |
| 8      | 10% off                         | `201`, a lower total          |
| 9      | 20% off                         | `403 discount.needs_approval` |
| 10     | 20% with the owner's PIN `1111` | `201`, approved by the owner  |
| 11     | Remove it                       | `200`, the first total again  |
| 12     | ₹50,000 off                     | `400 discount.too_large`      |
| 13     | Owner approves 20%              | `201`, ₹64 off                |
| 14     | 4 more dosa                     | `201`, still ₹64 off          |

A shop that was set up before this has no limits saved, so every discount asks
for a PIN that no one can satisfy. The owner saves the `discount.limits`
setting once, or starts again from a fresh database.

## What is refused

| Answer                        | When                                                                |
| ----------------------------- | ------------------------------------------------------------------- |
| `400 discount.too_large`      | A flat amount above the dish or bill, or a large percent on nothing |
| `401 auth.invalid_pin`        | Wrong manager PIN; it counts towards their lock                     |
| `403 discount.needs_approval` | Above your limit, or you may not give discounts                     |
| `403 discount.over_limit`     | The manager's own limit is too low                                  |
| `409 discount.remove_first`   | A dish change would leave too much discount                         |
| `409 order.closed`            | The bill is billed or cancelled                                     |
