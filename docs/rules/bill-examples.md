# Worked bill examples

Every number here comes from `calculateBillTotals` in `packages/shared`, and
each example is a test in
[`packages/shared/tests/rules/billExamples.test.ts`](../../packages/shared/tests/rules/billExamples.test.ts)
with the same id (BE-01 and so on). If a rule changes, the test and this page
change in the same pull request.

The dishes and prices are the [sample restaurant's](sample-restaurant.md).
Every dish is GST 5% (CGST 2.5% plus SGST 2.5%) unless the example says
otherwise.

## How a bill is worked out

The same four steps, in this order, on every screen and on the server
(`packages/shared/src/money/billTotals.ts`):

1. **Each line:** unit price (with add-ons and combo extras) times quantity,
   minus that line's own discount.
2. **Bill discount:** shared over the lines by their amounts, so each tax rate
   gets its fair part. Paise left over go to the biggest remainders.
3. **GST, once per rate:** on that rate's total after discounts. CGST and SGST
   are each half, worked out as `amount × rate ÷ 20000` and rounded half up,
   so they are always equal. With prices that include GST, the tax is taken
   out of the price instead, and an odd paisa moves to the taxable value.
4. **Round-off:** the total is rounded to the nearest rupee (50 paise goes
   up) when the tax setup says so. The difference is the round-off line, at
   most 50 paise either way.

Rules that hold for every bill:

- Money is whole paise. A screen may show its own preview with the same
  helper, but the server's answer is the one that is saved.
- **Taxable value + CGST + SGST + round-off = total.** CGST always equals SGST.
- A discount never takes a line or the bill below zero.
- The unit price, name and tax rate are copied onto the line when it is
  added, so a later menu change never alters an open or paid bill.
- A ₹0 line is not allowed for a free dish: give a 100% line discount
  instead (BE-18), so the dish still shows in sales and stock.

## BE-01 An everyday table bill

Table T3: 2 Masala Dosa (₹80) and 2 Filter Coffee (₹30). Prices without GST.

| Step              | Amount      |
| ----------------- | ----------- |
| 2 × ₹80 + 2 × ₹30 | ₹220.00     |
| CGST 2.5%         | ₹5.50       |
| SGST 2.5%         | ₹5.50       |
| Round-off         | ₹0.00       |
| **Total**         | **₹231.00** |

Paid in cash with ₹500: change ₹269.00. The change is never saved as income.

## BE-02 Half paise round up, then the total rounds to the rupee

Token: Idli ₹40, Medu Vada ₹35, Filter Coffee ₹30, Gulab Jamun ₹50.

| Step             | Working                                | Amount      |
| ---------------- | -------------------------------------- | ----------- |
| Subtotal         |                                        | ₹155.00     |
| CGST             | 15500 × 500 ÷ 20000 = 387.5, rounds up | ₹3.88       |
| SGST             | the same                               | ₹3.88       |
| Before round-off |                                        | ₹162.76     |
| Round-off        | to the nearest rupee                   | +₹0.24      |
| **Total**        |                                        | **₹163.00** |

With round-off set to none, the total is ₹162.76 and there is no round-off
line.

## BE-03 Prices that include GST

The same four dishes, with the tax setup set to "prices include GST". The
guest pays exactly the menu prices.

| Step          | Working                                          | Amount       |
| ------------- | ------------------------------------------------ | ------------ |
| Menu total    |                                                  | ₹155.00      |
| Taxable value | 15500 × 10000 ÷ 10500 = 14761.9, rounds to 14762 | ₹147.62      |
| GST           | 15500 − 14762 = 738                              | ₹7.38        |
| CGST, SGST    | half each                                        | ₹3.69, ₹3.69 |
| **Total**     |                                                  | **₹155.00**  |

## BE-04 An odd paisa moves to the taxable value

One Medu Vada at ₹35, prices include GST. 3500 × 10000 ÷ 10500 = 3333.3, so
3333 and tax 167. 167 can't be split into two equal halves, so one paisa
moves to the taxable value: **taxable ₹33.34, CGST ₹0.83, SGST ₹0.83, total
₹35.00.**

## BE-05 A discount on one line

2 Paneer Butter Masala, Full (₹240) with 10% off that line, and 4 Butter Naan
(₹45).

| Line            | Gross   | Discount | Net            |
| --------------- | ------- | -------- | -------------- |
| 2 × PBM Full    | ₹480.00 | ₹48.00   | ₹432.00        |
| 4 × Butter Naan | ₹180.00 |          | ₹180.00        |
| Taxable value   |         |          | ₹612.00        |
| CGST, SGST      |         |          | ₹15.30, ₹15.30 |
| Round-off       |         |          | +₹0.40         |
| **Total**       |         |          | **₹643.00**    |

## BE-06 A flat bill discount shared over the lines

Chicken Biryani Full ₹260, 2 Butter Naan ₹90, Mango Lassi ₹70, and ₹50 off
the bill ("Late order").

| Line            | Amount  | Share of ₹50 | Net          |
| --------------- | ------- | ------------ | ------------ |
| Chicken Biryani | ₹260.00 | ₹30.95       | ₹229.05      |
| 2 × Butter Naan | ₹90.00  | ₹10.72       | ₹79.28       |
| Mango Lassi     | ₹70.00  | ₹8.33        | ₹61.67       |
| Taxable value   |         |              | ₹370.00      |
| CGST, SGST      |         |              | ₹9.25, ₹9.25 |
| Round-off       |         |              | +₹0.50       |
| **Total**       |         |              | **₹389.00**  |

The shares add up to exactly ₹50.00. The leftover paisa went to the line with
the biggest remainder.

## BE-07 A line discount and a bill discount together

PBM Full ₹240 with ₹20 off that line, Dal Tadka ₹150, 3 Tandoori Roti ₹75,
then 10% off the bill.

1. Lines after their own discount: ₹220 + ₹150 + ₹75 = ₹445.00.
2. Bill discount 10% of ₹445 = ₹44.50, shared: ₹22.00, ₹15.00, ₹7.50.
3. Taxable value ₹400.50. CGST 40050 × 500 ÷ 20000 = 1001.25, so ₹10.01, and
   SGST ₹10.01.
4. ₹420.52, round-off +₹0.48, **total ₹421.00**. Discounts on the bill:
   ₹64.50 (₹20 line + ₹44.50 bill).

## BE-08 Two tax rates on one bill (maths only)

Every dish in a standalone restaurant is 5% (see
[Indian billing](indian-billing.md)), so this one only proves the maths for a
branch that ever sells something at another rate: 2 Chicken Biryani Half
(₹160) at 5%, one ₹99 item at 18%, and ₹30 off the bill.

| Rate | Amount before | Share of ₹30 | Taxable | CGST  | SGST  |
| ---- | ------------- | ------------ | ------- | ----- | ----- |
| 5%   | ₹320.00       | ₹22.91       | ₹297.09 | ₹7.43 | ₹7.43 |
| 18%  | ₹99.00        | ₹7.09        | ₹91.91  | ₹8.27 | ₹8.27 |

Taxable ₹389.00, tax ₹31.40, before round-off ₹420.40, round-off −₹0.40,
**total ₹420.00**. The bill prints one tax line per rate.

## BE-09 Combos with choices

South Indian Breakfast combo is ₹120 (Idli and Medu Vada, plus a drink). The
drink choice is Filter Coffee or Masala Chai at no extra, or Mango Lassi for
+₹30.

| Line                                       | Unit    | Qty | Amount         |
| ------------------------------------------ | ------- | --- | -------------- |
| South Indian Breakfast, with Mango Lassi   | ₹150.00 | 2   | ₹300.00        |
| South Indian Breakfast, with Filter Coffee | ₹120.00 | 1   | ₹120.00        |
| CGST, SGST                                 |         |     | ₹10.50, ₹10.50 |
| **Total**                                  |         |     | **₹441.00**    |

A combo is one bill line (the combo price plus the extras picked). Different
picks make different lines. The kitchen still gets each part on its own
station's KOT.

## BE-10 Add-ons are part of the unit price

3 Masala Dosa with Extra butter (₹80 + ₹15 = ₹95) and 3 Filter Coffee.
Subtotal ₹375.00, CGST and SGST 37500 × 500 ÷ 20000 = 937.5, so ₹9.38 each,
before round-off ₹392.76, round-off +₹0.24, **total ₹394.00**. The add-on
takes the dish's tax rate.

## BE-11 Parcel prices

2 Chicken Biryani Full as a parcel. The parcel price override is ₹270 (₹260
plus ₹10 for the box), so the line uses ₹270. With 2 Mango Lassi: subtotal
₹680.00, CGST and SGST ₹17.00 each, **total ₹714.00**. A packing charge is
part of the same supply, so it is in the price and taxed at the dish's rate,
never a separate line.

Which price wins, in order: this branch and this order type, then this
branch and any type, then any branch and this order type, then the
variant's own price (`resolveVariantPricePaise`).

## BE-12 A split payment

The BE-06 bill (₹389.00) paid as ₹200 cash and the rest by UPI. The guest
hands over ₹500 for the cash part.

| Payment | Amount      | Tendered | Change  |
| ------- | ----------- | -------- | ------- |
| Cash    | ₹200.00     | ₹500.00  | ₹300.00 |
| UPI     | ₹189.00     |          |         |
| **Sum** | **₹389.00** |          |         |

The payments must add up to exactly the total, or the server refuses the
payment. A split in V1 is cash plus UPI. The day close counts ₹200 as cash
in, not ₹500.

## BE-13 A dish cancelled after its KOT

Table T6 orders 3 Butter Naan and PBM Full, and both go to the kitchen. The
guest then cancels 1 naan with the reason "Customer changed their mind".

- A **Cancelled KOT** for 1 Butter Naan goes to the Tandoor station.
- The line keeps quantity 3, sent 3, with 1 cancelled, so reports can show
  the cancel by person.
- The bill charges 2 naan: ₹90 + ₹240 = ₹330.00, CGST and SGST ₹8.25 each,
  before round-off ₹346.50, round-off +₹0.50, **total ₹347.00**.
- If the Tandoor had already marked that naan cooking or ready, its stock goes
  to wastage with the reason "Cancelled after cooking".
- With `billing.rules.sentDishCancelNeedsApproval` on (the default), a
  manager types their PIN.

## BE-14 A ₹0 bill

Masala Dosa and Filter Coffee with a 100% bill discount (manager approved,
"Staff meal"). Subtotal ₹110.00, discount ₹110.00, tax ₹0.00, **total
₹0.00**. The bill is still issued with a number and no payment rows, so the
dishes count in item sales and stock.

## BE-15 Round-off up, down and at exactly 50 paise

| Id     | Dish            | Before round-off | Round-off | Total   |
| ------ | --------------- | ---------------- | --------- | ------- |
| BE-15a | Any ₹99 dish    | ₹103.96          | +₹0.04    | ₹104.00 |
| BE-15b | Butter Naan ₹45 | ₹47.26           | −₹0.26    | ₹47.00  |
| BE-15c | An item at ₹10  | ₹10.50           | +₹0.50    | ₹11.00  |

## BE-16 No GSTIN: a bill of supply

A restaurant without GST registration (or under the composition scheme)
can't charge GST. Every rate is 0: 2 Veg Biryani and 2 Filter Coffee,
**total ₹420.00**, no tax lines, and the bill says "Bill of supply" (see
[Indian billing](indian-billing.md)).

## BE-17 Prices with GST and a bill discount

Prices include GST. 2 Chicken Biryani Full ₹260, 4 Butter Naan ₹45, 2 Gulab
Jamun ₹50, and 5% off the bill.

1. Menu total ₹800.00, discount ₹40.00, so ₹760.00 to pay.
2. Tax is taken out of ₹760: taxable ₹723.82, GST ₹36.18, so CGST and SGST
   ₹18.09 each.
3. **Total ₹760.00**, round-off ₹0.00.

## BE-18 A free dish

3 Veg Thali (₹199) and one complimentary Gulab Jamun given as a 100% line
discount. Subtotal ₹647.00, discount ₹50.00, taxable ₹597.00, CGST and SGST
₹14.93 each, round-off +₹0.14, **total ₹627.00**.

## What happens to the money and stock after payment

| Event                 | Sales and GST report         | Cash in the drawer                                                 | Stock                        | Points (when on)        |
| --------------------- | ---------------------------- | ------------------------------------------------------------------ | ---------------------------- | ----------------------- |
| Bill paid             | Counted on its business date | Cash parts only                                                    | Recipe quantities deducted   | Earned on the total     |
| Bill cancelled (paid) | Not counted                  | Cash parts given back (setting `billing.rules.cancelledBillMoney`) | Sale reversed                | Taken back by a new row |
| Open order cancelled  | Nothing to count             | Nothing                                                            | Cooked dishes become wastage | Nothing                 |
| Reprint               | Nothing changes              | Nothing                                                            | Nothing                      | Nothing                 |

## Points (only once switched on)

Points are off by default (`customer.points.enabled` is false), because no
rule has been chosen yet. With the proposed rule (1 point for every ₹100 of
the total, rounded down), the BE-06 bill of ₹389.00 earns **3 points**, and a
₹99 bill earns none. Used points come off the bill before GST, so GST is
worked out on the lower amount; they are not counted as a discount (BE-19). See the open questions in
[the rules index](README.md#open-questions).

## Service charge

Not in version 1. Indian consumer rules forbid adding a service charge to a
bill by default (see [Indian billing](indian-billing.md#service-charge)), so
if it is ever added, it must be something the guest chooses, unticked to
start with, and GST applies to it. This is an open question, not a setting.

## BE-19 Points on a bill

Exclusive prices. A ₹200 dish at 5% and a ₹100 dish at 18%, with 120 points
used (₹1 each).

| Step                     | Amount      |
| ------------------------ | ----------- |
| Subtotal                 | ₹300.00     |
| Points, shared 80 : 40   | −₹120.00    |
| Taxable: ₹120 + ₹60      | ₹180.00     |
| CGST + SGST: ₹6 + ₹10.80 | ₹16.80      |
| Round-off                | +₹0.20      |
| **Total**                | **₹197.00** |
