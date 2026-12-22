# Clashes and failures

What happens when two people change the same thing, a device drops off the
Wi-Fi, a printer fails, or a request is sent twice. Each rule is written so it
becomes a test: "given, when, then". The feature specs in `docs/specs/` hold
the detail for each feature; this page gathers the rules that cross features,
so every feature handles them the same way.

## The five rules behind everything else

1. **One writer, arrival order.** Only the server on the restaurant PC writes
   to the database. It applies changes one at a time in the order they
   arrive. Screens never merge two versions of a bill.
2. **Small changes, not whole carts.** Every route changes one thing (add a
   line, set a quantity, move a ticket). Two people adding dishes to one table
   at the same moment both succeed, and every screen shows both.
3. **Ids made on the device.** Orders, lines, sends and payments carry an id
   the device made (decision D6). A repeat of a saved id answers the saved
   result and writes nothing, so a resend after a dropped connection is safe.
4. **Saved first, then sent.** Each change is saved with its audit row and
   live event in one transaction. The event goes out only after the commit,
   so a change that fails sends nothing. Printing and WhatsApp run after the
   commit too, and their failure never undoes the save.
5. **Check the status, answer 409.** A change that no longer makes sense
   (the bill was paid, the ticket already moved, the table is taken) gets 409
   with the current state, and the screen shows it in plain words.

## Two people at once

| Id    | Given                                                 | When                                               | Then                                                                                                                                          |
| ----- | ----------------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| CL-01 | Captain Imran and the counter both have table T6 open | Both add a dish within the same second             | Both lines are saved; both screens show both lines; one `bill.item_added` each                                                                |
| CL-02 | Both have T6 open, a line of 2 Butter Naan unsent     | Imran sets it to 3 and the counter sets it to 4    | The last one to arrive wins (4); both screens show 4. Quantities are absolute, never "+1"                                                     |
| CL-03 | Two captains walk up to free table T4                 | Both tap Seat                                      | The first gets the order; the second gets 409 `table.occupied` and opens the existing order                                                   |
| CL-04 | Counter 1 and Counter 2 both have T3's bill on screen | Both press Pay                                     | The first pays; the second gets 409 `order.closed`, "This bill was paid on Counter 1", and no second bill is made                             |
| CL-05 | The counter shows a total of ₹389 for T3              | A captain adds a dish just before the cashier pays | Payment carries `expectedTotalPaise`; it no longer matches, so 409 and the new total is shown. Nobody is charged a total they did not see     |
| CL-06 | Two cooks see KOT K-118 in Cooking                    | Both tap Ready                                     | The first moves it; the second gets 409 and the screen shows Ready                                                                            |
| CL-07 | A cashier is giving a discount on T5                  | A manager cancels T5's order                       | The discount gets 409 `order.closed`                                                                                                          |
| CL-08 | Two managers edit the same setting                    | Both press Save                                    | The setting carries a version; the second gets 409 `setting.changed_elsewhere` with the new value                                             |
| CL-09 | A cook marks Butter Naan sold out                     | A captain sends a naan at the same moment          | Whichever arrives second decides: if sold out was first, the send is refused whole (nothing half saved) and the phone asks to change the dish |
| CL-10 | A table is held at the counter                        | A captain adds a dish                              | Allowed (hold is a counter mark). Send and pay stay refused until resumed (409 `order.held`)                                                  |

## Offline devices

The restaurant Wi-Fi and the PC are the whole system. The internet is only for
the owner's phone outside and cloud backups.

| Id    | Given                                              | When                                                                   | Then                                                                                                                                                   |
| ----- | -------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OF-01 | A captain's phone loses Wi-Fi                      | The captain seats T2 and sends 3 dishes                                | The phone shows Offline and "2 waiting"; the seat and the send wait in its outbox, in tap order, kept in phone storage (closing the app loses nothing) |
| OF-02 | The phone from OF-01 comes back                    | The outbox sends                                                       | Oldest first. A 2xx or "already saved" removes the item. Then it asks `events.since` for everything it missed                                          |
| OF-03 | While the phone was offline, the counter seated T2 | The queued seat arrives                                                | 409 `table.occupied` with the existing order; the phone asks the captain whether to add the dishes to it                                               |
| OF-04 | While offline, T2 was paid at the counter          | The queued send arrives                                                | 409 `order.closed`; the phone keeps the dishes so the captain can start a new bill                                                                     |
| OF-05 | While offline, a dish went sold out                | The queued send arrives                                                | The whole send is refused; the phone asks the captain to change or drop the dish, then sends again                                                     |
| OF-06 | A counter loses its connection                     | The cashier tries to pay                                               | The pay button is off and says why. Payment, day close and start of shift need the PC, because bill numbers and "paid once" live there                 |
| OF-07 | The kitchen screen goes offline                    | A cook taps Ready                                                      | The tap waits in its outbox; printed KOTs keep the kitchen going; on reconnect the taps go in order, then `events.since`                               |
| OF-08 | A screen was away a long time                      | It reconnects                                                          | `events.since` answers at most 1000 events. If `hasMore` is true, the screen reloads its data instead                                                  |
| OF-09 | The PC was restored from an older backup           | A screen reconnects with a higher number than the server's `latestSeq` | The screen reloads its data; it never trusts its own newer copy                                                                                        |
| OF-10 | The token TV goes offline                          | Tokens become ready                                                    | It keeps its last board with a small Offline mark, and catches up on reconnect                                                                         |
| OF-11 | The internet is down (Wi-Fi fine)                  | Anything at the restaurant                                             | Everything works. Only the owner's phone outside and the cloud backup wait                                                                             |

## Printers

| Id    | Given                                      | When                   | Then                                                                                                                                     |
| ----- | ------------------------------------------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| PR-01 | The Tandoor printer is off                 | A KOT for naan is sent | The KOT is saved and shows on the kitchen screen; it prints on the backup printer; the counter gets a `printer.alert` and a notification |
| PR-02 | The Tandoor printer and its backup are off | A KOT is sent          | Saved and on screen; the counter gets an alert; the KOT can be reprinted later                                                           |
| PR-03 | The bill printer is out of paper           | The cashier pays       | The payment and bill are saved; the alert says so; reprint from Bills today prints "Duplicate"                                           |
| PR-04 | No printer is set up                       | Print is pressed       | The browser's own print opens (the fallback)                                                                                             |
| PR-05 | A bill was printed once                    | It is printed again    | `printCount` goes up and the print says "Duplicate"                                                                                      |

## Payments and money

| Id    | Given                                                      | When                                       | Then                                                                                                                                                           |
| ----- | ---------------------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PM-01 | Payment for T3 was sent                                    | The answer is lost and the counter resends | Same payment id, so the saved bill is returned; one bill, one number, one set of payments                                                                      |
| PM-02 | A payment transaction fails half way                       | Anything inside it errors                  | Nothing is saved, the bill number is not used (no gap), no event, no print                                                                                     |
| PM-03 | Payments don't add up to the total                         | Pay is pressed                             | 400; nothing saved                                                                                                                                             |
| PM-04 | UPI is chosen                                              | The QR is shown                            | V1 has no gateway check: the cashier taps Done once the money shows on the shop's phone                                                                        |
| PM-05 | A paid cash bill is cancelled                              | The cancel is saved                        | The cash given back is taken from the **current** shift's expected cash, even if the bill was from a closed shift (setting `billing.rules.cancelledBillMoney`) |
| PM-06 | A bill is older than `billing.rules.billCancelMaxDaysBack` | Someone tries to cancel it                 | 409; only the owner can change the setting                                                                                                                     |
| PM-07 | The day close count is short                               | The cashier closes                         | Allowed with a reason; the difference shows on the cash book and the owner's day                                                                               |
| PM-08 | Bills are open or held                                     | Day close is pressed                       | 409, with the list of open bills                                                                                                                               |

## Numbers

| Id    | Rule                                                                                                                                |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------- |
| NU-01 | Bill, KOT and token numbers come only from `lib/numbering`, raised inside the transaction that uses them, never `count + 1`         |
| NU-02 | Fifty payments at the same moment get fifty different bill numbers in order, with no gap and no repeat (a test fires them together) |
| NU-03 | Bill numbers restart only on 1 April (financial year), never daily. KOT and token numbers may restart daily                         |
| NU-04 | A cancelled bill keeps its number. A pre-bill has no number                                                                         |

## Sign in and devices

| Id    | Rule                                                                                                                                                  |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| SI-01 | Three wrong PINs in a row lock that name for 5 minutes; 30 guesses at once still check only 3 (built)                                                 |
| SI-02 | A deactivated person is refused on their next request and their sockets close, not 12 hours later                                                     |
| SI-03 | A blocked device is cut off at once                                                                                                                   |
| SI-04 | A role or permission change takes effect on the person's next request (decision 43)                                                                   |
| SI-05 | Ten wrong PINs within 15 minutes on one device, across any names, lock its PIN pad for 15 minutes; a right PIN in between does not clear them (built) |

## Time and dates

| Id    | Rule                                                                                                                                                                                 |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| TD-01 | Every time is saved in UTC. The branch's own day comes from `getBusinessDate` (India, UTC + 5:30)                                                                                    |
| TD-02 | A bill after midnight belongs to the business date of its shift (setting `billing.rules.businessDate`, default `shift_opened`), so a shift that closes at 1 AM is one day in reports |
| TD-03 | The financial year for bill numbers and the GST report is April to March (decision D9)                                                                                               |
| TD-04 | "Late" is checked by the server's clock, never a screen's, so every device agrees                                                                                                    |
| TD-05 | After a server restart, the first late check catches up every KOT that turned late while it was down                                                                                 |

## Stock

| Id    | Rule                                                                                                     |
| ----- | -------------------------------------------------------------------------------------------------------- |
| ST-01 | Stock may go negative; it is flagged, and billing is never blocked by stock                              |
| ST-02 | Stock is deducted when a bill is paid and reversed if the bill is cancelled                              |
| ST-03 | A dish cancelled after cooking (its KOT was cooking or ready) becomes wastage, "Cancelled after cooking" |
| ST-04 | `StockBalance` is a cached total; rebuilding it from the movements gives the same numbers                |
