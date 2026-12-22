# Money and GST

**Code:** `packages/shared/src/money/`. **Built in:** item 0.4. It is used by the server, the web app and the phone app, so every screen shows the same numbers.

## What it does

All the arithmetic for a bill, in one place, and always in whole numbers:

- **Money is in paise.** ₹120 is `12000`. There are no decimals anywhere, so there are no tiny rounding errors.
- **Tax is in basis points.** 5% is `500`, 18% is `1800`.
- **GST is split in two equal halves:** CGST and SGST are always equal.
- **Prices can be tax-exclusive** (GST is added on top) **or tax-inclusive** (the menu price already has GST in it).
- **Discounts** are a percent or a flat amount, on a line or on the whole bill.
- **Round-off** brings the total to a whole rupee (50 paise goes up), and the difference is shown as its own line.

## How to try it

There is no screen yet, so this is the one feature you check by reading worked examples and running the tests. The numbers below come from the real code. Check them with a calculator, and tell me if any looks wrong for your accounts.

Run all the money tests: `pnpm --filter @savora/shared test` (63 tests, about 2 seconds).

### Worked example A: plain bill, GST added on top

2 Masala Dosa at ₹120 and 3 Filter Coffee at ₹40, all at 5% GST.

| Line         | Amount      |
| ------------ | ----------- |
| 2 × ₹120     | ₹240.00     |
| 3 × ₹40      | ₹120.00     |
| **Subtotal** | ₹360.00     |
| CGST 2.5%    | ₹9.00       |
| SGST 2.5%    | ₹9.00       |
| Round-off    | ₹0.00       |
| **Total**    | **₹378.00** |

### Worked example B: with a ₹25 discount on the whole bill

Same bill, ₹25 off. The discount comes off **before** tax, so the tax is smaller too.

| Line              | Amount      |
| ----------------- | ----------- |
| Subtotal          | ₹360.00     |
| Discount          | −₹25.00     |
| Taxable value     | ₹335.00     |
| CGST 2.5% of ₹335 | ₹8.38       |
| SGST 2.5% of ₹335 | ₹8.38       |
| Before round-off  | ₹351.76     |
| Round-off         | +₹0.24      |
| **Total**         | **₹352.00** |

The ₹25 is shared over the two lines (₹16.67 and ₹8.33 off), so each tax rate gets its fair part when a bill has more than one rate.

### Worked example C: tax-inclusive price

A dish sold at ₹105 **including** 5% GST.

| Line          | Amount                                                 |
| ------------- | ------------------------------------------------------ |
| Taxable value | ₹100.00                                                |
| CGST          | ₹2.50                                                  |
| SGST          | ₹2.50                                                  |
| **Total**     | **₹105.00** (the customer pays exactly the menu price) |

### Worked example D: the odd paisa

GST must split into **two equal halves**. Take ₹1.05 including 5% GST: the tax is 5 paise, which cannot be halved. The rule: **the odd paisa goes to the taxable value**, never to one tax half.

| Line          | Amount    |
| ------------- | --------- |
| Taxable value | ₹1.01     |
| CGST          | ₹0.02     |
| SGST          | ₹0.02     |
| **Total**     | **₹1.05** |

### Worked example E: two tax rates on one bill

₹120 at 5% and ₹50 at 18%. GST is worked out **once for each rate**, for the whole bill (this is what the GST report needs):

| Rate      | Taxable | CGST  | SGST  |
| --------- | ------- | ----- | ----- |
| 5%        | ₹120.00 | ₹3.00 | ₹3.00 |
| 18%       | ₹50.00  | ₹4.50 | ₹4.50 |
| **Total** | ₹170.00 | ₹7.50 | ₹7.50 | **₹185.00** |

### Showing money

Amounts are written with Indian grouping: `123456789` paise shows as **₹12,34,567.89**.

### Typing an amount

A typed amount may have the ₹ sign and commas, but the commas must sit where Indian (`12,34,567`) or Western (`1,234,567`) grouping puts them. A slip like `1,00` or `5,0` is **refused** instead of being read as ₹100 or ₹50, so a cashier never takes the wrong amount without noticing.

### Bad numbers stop loudly

The bill calculation refuses a negative price or quantity, a tax rate over 100%, a percent discount over 100%, and a line too big to add up exactly. Sharing a discount over the lines and printing an amount also refuse anything that is not a whole number of paise. The API checks the same things first; this is the second lock.

## Tested automatically

(`packages/shared/tests/money/`)

- the examples above and more, checked to the paisa
- 400 random bills in both price modes, checking every time that the pieces add up exactly, CGST equals SGST, and the total is a whole rupee
- rounding of halves (50 paise goes up), negative and zero amounts, and fractions refused with a clear error
- reading typed rupees (`₹1,234.50`), refusing nonsense and misplaced commas, and refusing impossible dates

I also **broke the rounding on purpose** to prove the tests notice: 7 tests failed straight away.

## Rules to confirm with your accountant

I chose these. They are the accounting decisions in this feature, so please check them once:

1. **Rounding:** halves round away from zero (₹0.50 up to ₹1).
2. **CGST always equals SGST.** The odd paisa moves to the taxable value (example D).
3. **GST is worked out per tax rate for the whole bill**, not per line.
4. **A bill discount is shared over the lines**, so each rate's tax is on the discounted amount.
5. **Round-off** to the nearest rupee, shown as a separate line, or switched off.

## Good to know

- A bill **line quantity is a whole number** of dishes. Stock quantities (kilograms and the like) use thousandths. If you ever sell a dish by weight, tell me, because bill lines would then need thousandths too.
- A business that is not registered for GST, or is on the composition scheme, uses tax rate 0. The settings for this come with the settings screens (1.7).
