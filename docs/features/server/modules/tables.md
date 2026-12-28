# Tables: the plan, seating and moving a party

The server gives every table by area with its colour, its bill and the counts,
seats a party (which opens its bill) and moves a party to a free table. For
now a table is only free or ordering. The other colours arrive with the kitchen
tickets, the pre-bill and payment.

## Try it

Run `pnpm db:migrate`, `pnpm db:seed` and `pnpm dev`, then send the calls in
[docs/api/tables.http](../../../api/tables.http) from top to bottom.

| Step | Call                 | You should see                               |
| ---- | -------------------- | -------------------------------------------- |
| 1    | Asha signs in        | A token                                      |
| 2    | Open the shift       | `201`, or `409` if one is already open       |
| 3    | The table plan       | Areas, tables and counts                     |
| 4    | Seat 3 guests at T3  | `201`, the new bill for T3                   |
| 5    | Seat another at T3   | `409`, with the id of the bill already there |
| 6    | Move the party to T4 | `200`, the bill now says T4                  |
| 7    | The plan again       | T3 free, T4 ordering with 3 guests           |

To run it again, start from a fresh database or use the Tables screen once it
exists: the party stays at T4, so call 4 answers the saved bill (`200`).

## What is refused

| Answer                  | When                                                |
| ----------------------- | --------------------------------------------------- |
| `403`                   | Seating needs `table.manage` and `bill.create`      |
| `404 request.not_found` | The table or bill is not in your branch, or removed |
| `409 table.occupied`    | The table already has a bill                        |
| `409 order.no_table`    | Moving a token, parcel or delivery bill             |
| `409 order.closed`      | Moving a billed or cancelled bill                   |
| `409 shift.not_open`    | Seating before the shift is opened                  |
