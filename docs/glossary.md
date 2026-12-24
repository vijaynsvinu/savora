# Glossary

The words used in Savora's docs, specs, code and screens, so each one means
the same thing everywhere. When code needs a name, use the code name in the
second column.

| Word                    | In code                             | Means                                                                                                                                               |
| ----------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add-on                  | `Addon`, `AddonGroup`               | An extra on a dish with its own price, like Extra butter on a dosa. Groups set how many may be picked. Its price is added to the line's unit price  |
| Area                    | `DiningArea`                        | A part of the restaurant on the floor plan, like Main hall or Family room                                                                           |
| Audit log               | `AuditLog`, `writeAuditLog`         | A row for every change that matters (who, what, before, after, reason). Never edited                                                                |
| Basis points            | `rateBp`, `...Bp`                   | Hundredths of a percent. 5% is 500, 10% is 1000, 100% is 10000. Every tax rate and percent discount is stored this way                              |
| Bill                    | `Bill`                              | The numbered tax invoice, made when the order is paid. Never edited or deleted; a mistake is cancelled and a new bill made                          |
| Bill of supply          |                                     | What a business under the GST composition scheme issues instead of a tax invoice; it shows no GST                                                   |
| Bill number             | `billNo`                            | The invoice number, like `MN/26-27/00001`: at most 16 characters, unique in the financial year, restarts on 1 April                                 |
| Branch                  | `Branch`, `branchId`                | One restaurant location with its own PC. Every record of branch data carries `branchId`. Savora starts with one                                     |
| Business date           | `getBusinessDate`                   | The restaurant's own date for a bill or report (India time), which can differ from the UTC date                                                     |
| Captain                 | role `captain`                      | The waiter in charge of tables, who seats guests and takes orders on a phone. The prototype's "Waiter" is a captain (open question)                 |
| Captain order           |                                     | An order taken on a captain's phone; its dishes reach the bill and the kitchen in one step                                                          |
| Cash book               |                                     | A report of each day's opening cash, cash sales, cash expenses and closing cash. Built from payments, expenses and shifts, with no table of its own |
| CGST, SGST              | `cgstPaise`, `sgstPaise`            | The central and state halves of GST on a bill within one state. Always equal                                                                        |
| Combo                   | `MenuItem.isCombo`                  | A dish made of fixed parts plus choice groups, like a Thali, sold at one price plus the extras picked                                               |
| Serving time            | `ItemServingTime`, `serving`        | A named time of day a dish or combo can be ordered, like Lunch 12:00 to 15:30, on its serving days                                                  |
| Choice group            | `ComboChoiceGroup`                  | A pick inside a combo, like "Choose a drink", with a least and most number of options                                                               |
| Counter                 | client kind `counter`               | The billing screen at the cash desk (computer or tablet)                                                                                            |
| Day close               |                                     | Closing the shift: counting the cash against what is expected, with totals by payment method                                                        |
| Device                  | `Device`                            | A phone, tablet or computer approved to connect. A lost one is blocked                                                                              |
| Discount                | `BillDiscount`                      | Money off a line or the whole bill, percent (basis points) or flat (paise), with a reason. Over a role's limit, a manager PIN approves it           |
| Event                   | `Event`, `ILiveEvent`               | A numbered record of a change, sent live to every device. Its number (`seq`) always goes up                                                         |
| Financial year          | `getFinancialYear`                  | 1 April to 31 March. Bill numbers and the GST report follow it                                                                                      |
| Floor plan              |                                     | The map of areas and tables, drawn in plan units so it fits every screen                                                                            |
| FSSAI number            | `Branch.fssaiNo`                    | The 14 digit food licence or registration number, which must be on every bill                                                                       |
| GSTIN                   | `gstin`                             | The 15 character GST registration number, printed on every tax invoice                                                                              |
| Held                    | order status `held`                 | A bill parked at the counter so the cashier can serve someone else. It stays in the open bills strip                                                |
| KOT                     | `Kot`, `KotLine`                    | Kitchen order ticket: the dishes one station must cook for one order, printed and shown on the kitchen screen. Types: new, additional, cancel       |
| Kitchen screen          | client kind `kitchen`               | The tablet or TV with three lanes, New, Cooking and Ready                                                                                           |
| Lane                    | `KotLane`                           | Where a KOT sits: new, cooking, ready, picked up                                                                                                    |
| Late                    | `kitchen.rules.lateMinutes`         | A KOT not ready after the set minutes (20 by default in the plan). The server decides, and the table turns red                                      |
| Live updates            | Socket.IO, `saveAndEmitEvent`       | Every change shows on every device at once, like a chat app                                                                                         |
| Manager PIN             | `APPROVABLE_PERMISSIONS`            | A manager or owner typing their PIN on someone else's screen to approve one action, like a big discount or a cancel                                 |
| Open bills              |                                     | The strip along the top of billing with every running table and token bill                                                                          |
| Order                   | `Order`                             | The working cart before payment. Becomes a Bill when paid                                                                                           |
| Order line              | `OrderLine`                         | One dish on an order, with its quantity and a copy of its name, price and tax rate                                                                  |
| Order type              | `orderType`                         | table, token, parcel or delivery, chosen when a new bill starts                                                                                     |
| Paise                   | `...Paise`                          | Hundredths of a rupee. Every amount is a whole number of paise: ₹45.50 is 4550                                                                      |
| Parcel                  | order type `parcel`                 | Food packed to take away. Can have its own price (a parcel price override). The prototype's "Takeaway" means parcel (open question)                 |
| Pay first               | `service.style.tokens.payFirst`     | For tokens: the guest pays before the kitchen gets the order                                                                                        |
| Permission              | `TPermission`                       | One action a role may do, written `area.action`, like `bill.cancel`                                                                                 |
| Points                  | `CustomerPoints`, `customer.points` | Loyalty points a customer earns on bills and uses as a discount. Off until a rule is set                                                            |
| Pre-bill                |                                     | The bill printed before payment, with no number, marked "Not a tax invoice". The table turns "wants bill"                                           |
| Price mode              | `tax.setup.priceMode`               | Whether menu prices exclude GST (added on top) or include it                                                                                        |
| Price override          | `PriceOverride`                     | A different price for a size at one branch, for one order type, or both                                                                             |
| Quantity in thousandths | `...Milli`                          | Stock amounts in thousandths of a base unit: 2.5 kg of rice stored in grams is 2500000. Dishes on a bill are whole numbers                          |
| Recall last             |                                     | The kitchen's undo: brings the last picked-up KOT back to Ready                                                                                     |
| Round-off               | `roundOffPaise`                     | The difference when the total is rounded to the nearest rupee, at most 50 paise either way                                                          |
| SAC                     |                                     | The service code on a GST invoice. Restaurant service is 9963                                                                                       |
| Service style           | `service.style`                     | How the restaurant serves: table service, counter and token, or both. Screens a style doesn't need are hidden                                       |
| Shift                   | `Shift`                             | One opening of the cash drawer, from start of shift (opening cash) to day close. No bill can be made without an open shift                          |
| Snapshot                |                                     | A copy of a name, price or tax rate saved on a line, so later menu changes never alter the bill                                                     |
| Sold out                | `dish.availability`                 | A dish that can't be ordered now, until a set time, the end of the day or until turned back on                                                      |
| Split payment           |                                     | One bill paid by more than one method. In V1, cash plus UPI                                                                                         |
| Station                 | `Station`                           | A cooking place with its own printer or screen, like Tandoor. Each dish belongs to one, so KOTs are split by station                                |
| Table status            | `deriveTableStatus`                 | The table's colour: free, ordering, eating, food ready, wants bill, late. Worked out by the server                                                  |
| Taxable value           | `taxableValuePaise`                 | The amount GST is worked out on, after discounts and without the tax                                                                                |
| Token                   | order type `token`, `tokenNo`       | A counter order with a number the guest waits for. Numbers restart each day                                                                         |
| Token screen            | client kind `token_screen`          | The customer TV showing tokens being made and ready                                                                                                 |
| Variant                 | `ItemVariant`                       | A size or kind of a dish with its own price, like Half and Full. Every dish has at least one ("Regular")                                            |
| Void                    |                                     | Not used in Savora: say "cancel a dish" (before payment) or "cancel a bill" (after payment)                                                         |
| Wastage                 |                                     | Stock thrown away, with a reason. A dish cancelled after cooking becomes wastage                                                                    |
