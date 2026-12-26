# Start of shift

Before the first bill, the cashier says how much cash is in the drawer. That
opens the shift. A branch has one drawer, so it has one open shift.

## Try it

Run `pnpm db:migrate`, `pnpm db:seed` and `pnpm dev`, then send the calls in
[docs/api/shifts.http](../../../api/shifts.http) from top to bottom.

| Step | Call                        | You should see                                 |
| ---- | --------------------------- | ---------------------------------------------- |
| 1    | Asha signs in               | A token                                        |
| 2    | `GET /shifts/current`       | `{ "shift": null }` on a fresh database        |
| 3    | `POST /shifts` with ₹4,530  | `201`, with the cash, the note and Asha's name |
| 4    | `GET /shifts/current` again | The same shift                                 |

## What is refused

- A second shift while one is open: `409 shift.already_open`.
- A negative amount, a part of a paisa, or a note over 300 letters: `400`.
- Anyone without `payment.take`, such as Ravi the cook: `403`.

To try opening again, run the server on a new database file (see
[before you try anything](../../README.md)).

## Tested automatically

`apps/server/tests/modules/shifts.test.ts`: the refusals above, two counters
opening at the same moment, branches kept apart, one audit row and one live
event for each shift.

## Not built yet

Closing the shift and counting the cash, comparing with last night's float and
telling the owner (all in 4.9). No screen yet.
