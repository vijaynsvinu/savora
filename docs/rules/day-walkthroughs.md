# A full day at the sample restaurant

Three walkthroughs of one business day, from opening to the day-end report,
crossing every V1 feature. Each one is written as an end-to-end test: a
numbered step says who does what, and **Check** says what must then be true
on the screens, in the data and in the live events. The numbers match the
[worked bill examples](bill-examples.md) and the
[sample restaurant](sample-restaurant.md).

How to use them:

- **Server tests** (from Phase 4): run the steps against the API with a fresh
  database seeded with the sample restaurant, using the routes in the specs.
  Every Check line becomes an `expect`.
- **Browser tests** (web phases W3 and W4): the same steps clicked through
  with Playwright, with the counter and a captain phone as two browser pages,
  so live updates are tested between them.
- A step that names a setting runs with that setting's default unless the
  step changes it.

Start state for all three: the sample restaurant on Wednesday, Dec 23, 2026,
service style **both**, prices without GST, round-off to the nearest rupee,
token numbers from 1, pay first on for tokens, every table free, no open
shift.

## Walkthrough 1: opening and the breakfast token rush

| #    | Who                       | Does                                                                 | Check                                                                                                                                                              |
| ---- | ------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1.1  | Asha (cashier)            | Signs in at Counter 1 with PIN 1234                                  | Signed in with the cashier's permissions; the token lasts 12 hours                                                                                                 |
| 1.2  | Asha                      | Tries New bill                                                       | Refused: 409 `shift.not_open`; the screen offers Start of shift                                                                                                    |
| 1.3  | Asha                      | Starts the shift, counts ₹3,000 opening cash                         | One open shift; `shift.opened`; billing unlocks on every counter                                                                                                   |
| 1.4  | Ravi (cook)               | Signs in on the kitchen tablet with PIN 5678                         | Kitchen screen shows three empty lanes                                                                                                                             |
| 1.5  | Ravi                      | Marks Rava Dosa sold out until 11:00                                 | `dish.availability`; the Rava Dosa tile is grey on Counter 1 and captain phones                                                                                    |
| 1.6  | Asha                      | New bill, Token: Masala Dosa, Filter Coffee                          | Token 1; total ₹116.00 (₹110 + ₹2.75 + ₹2.75, round-off +₹0.50); nothing sent to the kitchen yet (pay first)                                                       |
| 1.7  | Asha                      | Pays cash, ₹500 given                                                | Bill `MN/26-27/` next number; change ₹384.00; `payment.taken`; KOT for token 1 to Main kitchen and Beverages (`kot.created` ×2); token screen shows 1 as preparing |
| 1.8  | Asha                      | Token 2: 2 South Indian Breakfast, each with Filter Coffee, paid UPI | Total ₹252.00; one combo line ×2; the Idli and Vada go to Main kitchen, the coffee to Beverages                                                                    |
| 1.9  | Ravi                      | Moves token 1's Main kitchen KOT to Ready                            | Token 1 is still preparing on the token screen (Beverages not ready)                                                                                               |
| 1.10 | Lakshmi (cook, Beverages) | Moves token 1's Beverages KOT to Ready                               | Token 1 shows as ready on the token screen; `kot.status`                                                                                                           |
| 1.11 | Ravi                      | Moves both token 1 KOTs to Picked up                                 | Token 1 leaves the board (collected)                                                                                                                               |
| 1.12 | —                         | 10 minutes pass after token 2 is ready, nobody picks up              | Token 2 leaves the board by itself                                                                                                                                 |
| 1.13 | Asha                      | Tries to add Rava Dosa to a new token                                | Refused: sold out until 11:00                                                                                                                                      |
| 1.14 | —                         | 11:00 passes                                                         | Rava Dosa is available again by itself; `dish.availability`                                                                                                        |

## Walkthrough 2: lunch rush with tables and captains

| #    | Who               | Does                                                                                                       | Check                                                                                                                                                                 |
| ---- | ----------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1  | Imran K (captain) | Seats 3 guests at T3 on his phone                                                                          | T3 "3 of 4", status ordering; `table.seated`, `table.status`; one open order with `tableId`                                                                           |
| 2.2  | Imran             | Adds 2 Masala Dosa, 2 Filter Coffee and sends                                                              | One transaction: lines and KOTs together; Main kitchen and Beverages each get a New KOT; T3 turns eating; `bill.item_added`, `kot.created` ×2, `table.status`         |
| 2.3  | Divya S (captain) | Taps Seat on T3 at the same moment as 2.1 (run as a parallel request)                                      | 409 `table.occupied`; her phone opens the existing order (CL-03)                                                                                                      |
| 2.4  | Asha and Imran    | Both add a dish to T3 within the same second                                                               | Both lines saved, both screens show both (CL-01)                                                                                                                      |
| 2.5  | Imran             | Seats T6, sends 3 Butter Naan and PBM Full                                                                 | Tandoor gets the naan KOT, Main kitchen the curry                                                                                                                     |
| 2.6  | —                 | The Tandoor printer is switched off before 2.5                                                             | The naan KOT is saved and on the screen; it prints on the backup printer; the counter gets `printer.alert` and a notification (PR-01)                                 |
| 2.7  | Imran             | Cancels 1 Butter Naan from T6, reason "Customer changed their mind"                                        | A manager PIN is asked (`billing.rules.sentDishCancelNeedsApproval`); Meena types hers; a Cancelled KOT goes to Tandoor; audit row names Imran and Meena              |
| 2.8  | Ravi              | Moves T6's Main kitchen KOT to Ready                                                                       | T6 turns food ready (green); Imran's phone buzzes "T6 food ready"                                                                                                     |
| 2.9  | Imran             | Marks T6 served (the KOT is picked up)                                                                     | T6 back to eating                                                                                                                                                     |
| 2.10 | Asha              | Prints T6's pre-bill                                                                                       | No bill number, says "Not a tax invoice"; T6 turns wants bill; total ₹347.00 ([BE-13](bill-examples.md#be-13-a-dish-cancelled-after-its-kot))                         |
| 2.11 | Asha              | Takes payment for T6, cash ₹500                                                                            | Bill number is the next in the series; change ₹153.00; T6 free; `payment.taken`, `table.status`                                                                       |
| 2.12 | Imran             | Seats 4 at T4, sends Chicken Biryani Full, 2 Butter Naan, Mango Lassi                                      | T4 eating                                                                                                                                                             |
| 2.13 | Asha              | Gives ₹50 off T4's bill, reason "Late order"                                                               | Within the cashier's limit (₹100 flat); line shares ₹30.95, ₹10.72, ₹8.33; total ₹389.00 ([BE-06](bill-examples.md#be-06-a-flat-bill-discount-shared-over-the-lines)) |
| 2.14 | Asha              | Tries 15% off instead                                                                                      | Over her 10% limit: the manager PIN pad opens first                                                                                                                   |
| 2.15 | Imran             | Adds a Gulab Jamun to T4 just as Asha presses Pay for ₹389                                                 | Payment refused (409): the total she saw no longer matches; the panel shows the new total (CL-05)                                                                     |
| 2.16 | Asha              | Imran's dish was a mistake: removes the unsent Gulab Jamun (no reason needed), pays ₹200 cash and ₹189 UPI | Payments add to exactly ₹389.00; cash in the drawer +₹200 ([BE-12](bill-examples.md#be-12-a-split-payment))                                                           |
| 2.17 | Counter 2         | Presses Pay on T4 too, a moment later                                                                      | 409 `order.closed`, "This bill was paid on Counter 1"; no second bill (CL-04)                                                                                         |
| 2.18 | Asha              | New bill, Parcel: 2 Chicken Biryani Full, 2 Mango Lassi                                                    | Parcel price ₹270 is used; total ₹714.00 ([BE-11](bill-examples.md#be-11-parcel-prices))                                                                              |
| 2.19 | Divya             | Her phone loses Wi-Fi. She seats T2 and sends 2 Masala Dosa                                                | Phone shows Offline and "2 waiting" (OF-01)                                                                                                                           |
| 2.20 | Divya             | The phone comes back                                                                                       | The seat then the send go in order; the kitchen gets the KOT; the counter shows T2; `events.since` fills in what the phone missed (OF-02)                             |
| 2.21 | Divya's phone     | Resends the same send (the answer was lost)                                                                | The saved result comes back; no second KOT, no second line (PM-01)                                                                                                    |
| 2.22 | —                 | T2's Main kitchen KOT is not ready after `kitchen.rules.lateMinutes`                                       | The server marks it late; T2 turns late (red) on every screen; `kot.status` with `isLate`                                                                             |
| 2.23 | Ravi              | Moves the late KOT to Ready                                                                                | T2 turns food ready                                                                                                                                                   |

## Walkthrough 3: dinner service and closing the day

| #    | Who             | Does                                                                                    | Check                                                                                                                                                   |
| ---- | --------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3.1  | Imran           | Seats 4 at F2, sends 2 Masala Dosa with Extra butter, 2 Filter Coffee                   | Add-on price is part of the unit price (₹95)                                                                                                            |
| 3.2  | Imran           | The party asks for a bigger table; he moves F2 to F3                                    | F2 free, F3 eating; kitchen tickets now say F3; `table.moved`                                                                                           |
| 3.3  | Imran           | Tries to move F3 to T3, which is taken                                                  | Refused: move only to a free table                                                                                                                      |
| 3.4  | Asha            | Adds Kiran's phone 9811111111 to F3's bill                                              | The bill shows Kiran, visit count, usual dish; no points line (points are off by default)                                                               |
| 3.5  | Asha            | Holds F3's bill to serve a walk-in                                                      | F3's chip shows Held; Send and Pay are refused (409 `order.held`); Imran can still add a dish (CL-10)                                                   |
| 3.6  | Asha            | Resumes F3 and takes payment by card                                                    | Paid; Kiran's visit count +1; WhatsApp opens with the bill (a `wa.me` link); `bill.sent` once sent                                                      |
| 3.7  | Asha            | New bill, Delivery: phone 9844444444, name Rahul, address; 2 Egg Biryani, 2 Masala Chai | Delivery needs phone and address, or it is refused; a delivery order has its customer                                                                   |
| 3.8  | Asha            | Pays the delivery in cash                                                               | Paid; bill number next in the one series                                                                                                                |
| 3.9  | Meena (manager) | Cancels the delivery bill: "Wrong table or token"                                       | `bill.cancelled`; the bill keeps its number; it leaves sales and GST; the cash goes back out of the current shift's expected cash; stock sale reversed  |
| 3.10 | Asha            | Tries to cancel a bill from Dec 21                                                      | Refused: older than `billing.rules.billCancelMaxDaysBack` (0, today only)                                                                               |
| 3.11 | Asha            | Adds an expense: ₹350 cash for vegetables                                               | `expense.added`; the day close's expected cash goes down by ₹350 at once                                                                                |
| 3.12 | Asha            | Opens Day close while T2 is still open                                                  | Refused: 409 with the list of open bills (PM-08)                                                                                                        |
| 3.13 | Asha            | Pays T2, then opens Day close                                                           | Expected cash = ₹3,000 + every cash part paid today − cash given back on cancels − ₹350; totals by cash, UPI and card                                   |
| 3.14 | Asha            | Counts ₹20 less than expected, gives the reason "Change given wrong"                    | Allowed with the reason; the shift closes; `shift.closed`; billing locks on every counter                                                               |
| 3.15 | Asha            | Tries New bill                                                                          | Refused: no open shift                                                                                                                                  |
| 3.16 | Owner           | Opens the owner's day on his phone from home (Cloudflare Tunnel)                        | Today's sales leave out the cancelled bill; cash in hand shows the ₹20 short; "Needs you" lists the short count and anything left on the list           |
| 3.17 | Owner           | Opens the sales report and the GST report for today                                     | Sales by order type, payment method and cashier add up to the same total; GST by rate: one 5% line whose CGST equals SGST; cancelled bills listed apart |
| 3.18 | Owner           | Opens the cash book for today                                                           | Opening ₹3,000, sales in cash, expenses in cash, cash given back, closing counted, difference −₹20, matching the day close                              |
| 3.19 | Owner           | Checks the bill numbers for today                                                       | In order, no gaps, the cancelled one still listed; none longer than 16 characters                                                                       |

## What the three walkthroughs prove together

- No bill without a shift, no day close with open bills, no change to a paid
  bill.
- Money: line and bill discounts, round-off, parcel price, add-ons, combos,
  split payment and a ₹0 change on UPI all match the worked examples.
- Status: tables, tokens and KOTs always show what the server worked out, and
  a paid or cancelled table is always free.
- Clashes: two seats, two payments, a stale total and an offline resend each
  end with one record, never two.
- Live updates: every Check that names an event can be watched with
  `pnpm live:listen` while the steps run.
