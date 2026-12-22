# Indian billing rules

What an Indian restaurant bill must show, which GST rate applies, how bill
numbers work, and what the law says about service charge. Each rule names its
source, read on Dec 22, 2026. **This is a summary for building the app, not
tax or legal advice:** Vijay or the restaurant's accountant should confirm
the setup before the first real bill.

## GST rate for Savora

| Kind of restaurant                                                                                                                                                    | GST                            | Input tax credit |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ---------------- |
| A standalone restaurant, including takeaway (parcel) and food delivery                                                                                                | **5%** (CGST 2.5% + SGST 2.5%) | Not allowed      |
| A restaurant in "specified premises" (a hotel whose rooms were supplied above ₹7,500 per unit per day in the previous financial year, or that chose to be treated so) | 18% (CGST 9% + SGST 9%)        | Allowed          |

- Savora is a restaurant with no rooms, so **every dish is 5%** and the menu
  has one tax rate, `GST 5%` (500 basis points). The data model still allows
  more rates per item (`TaxRate`), and the bill maths handles several rates
  ([BE-08](bill-examples.md#be-08-two-tax-rates-on-one-bill-maths-only)), so a
  future rooms module or a change in law needs no new code.
- From 1 April 2025, "specified premises" depends on the value at which
  rooms were supplied in the previous financial year, or on the business
  choosing it, not on a declared tariff. Relevant only if rooms are ever
  added.
- The service code (SAC) for restaurant services is **9963**.
- Inside one state, GST is shown as CGST and SGST, always equal. A restaurant
  serves where it stands, so its bills are always within the state.

Sources: GST Council, [GST on restaurant services](https://gstcouncil.gov.in/sites/default/files/2024-04/restaurantservices_vns-i.pdf)
(rates, input tax credit, SAC 9963); CBIC, [Notification 05/2025-Central Tax (Rate)](https://gstcouncil.gov.in/sites/default/files/2025-01/ctr05-2025.pdf)
(the new meaning of specified premises from 1 April 2025).

## What a tax invoice must show

Rule 46 of the CGST Rules lists what a tax invoice holds. For a restaurant
selling to guests (who are not GST registered), the parts that apply are:

| Must show                                    | Where it comes from in Savora                                                                                               |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Supplier's name, address and GSTIN           | Business and Branch (`gstin`, `address`), from Settings, Business                                                           |
| A serial number (see below)                  | `Bill.billNo` from `lib/numbering`                                                                                          |
| Date of issue                                | `Bill.issuedAt`, printed in India time                                                                                      |
| Description, quantity and value of each item | The order lines (name, quantity, amount)                                                                                    |
| SAC code                                     | 9963 (one line in the bill footer, or per item)                                                                             |
| Taxable value after discount                 | `taxableValuePaise`                                                                                                         |
| Rate of tax, and the CGST and SGST amounts   | `gstByRate`, one line per rate                                                                                              |
| Total value                                  | `totalPaise`, with the round-off line                                                                                       |
| The guest's name and address                 | Only when the guest is registered, or asks for it, below ₹50,000 (Rule 46(f)); a registered guest's GSTIN when they give it |
| Signature                                    | Not needed on an electronic invoice; a printed bill carries the business name                                               |

- Rule 46 also allows one consolidated tax invoice at the end of each day for
  unregistered buyers who don't ask for one. Savora prints one bill per
  payment, which is always allowed; a daily consolidated invoice is not in V1.
- **Place of supply** is needed only for supplies between states, so a
  restaurant bill does not need it.

Source: CBIC, [CGST Rules, Rule 46 (tax invoice)](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter6/rule46_v1.00.html).

## Bill numbers

- **At most 16 characters**, using letters, digits, hyphens (-) and slashes
  (/), in one or more series, **unique within a financial year** (Rule 46(b)).
- The financial year is **1 April to 31 March** (decision D9), so bill numbers
  restart on 1 April and **never restart daily**.
- Savora's format is `<branch code>/<financial year>/<number>`, like
  **`MN/26-27/00001`** (14 characters), set in Settings, Numbering
  (`numbering.bill`: prefix up to 4 characters, year part, 4 to 6 digits). The
  settings screen refuses a format that could pass 16 characters.
- No gaps from failures: a number is taken inside the payment transaction, so
  a failed payment uses no number. A cancelled bill keeps its number. A
  pre-bill has no number and says "Not a tax invoice".
- Whether each order type gets its own series (allowed: "one or more series")
  is an open question; one series is the default.
- KOT and token numbers are not invoices, so they can restart each day.

## FSSAI number

Every food business must print its **14 digit FSSAI licence or registration
number** on cash receipts, bills and invoices, enforced from 1 January 2022.
No layout is set; Savora prints "FSSAI Lic. No." with `Branch.fssaiNo` under
the address. A branch can't issue its first bill without one (first-run setup
asks for it).

Source: FSSAI, [order on printing the licence number on invoices](https://mail.fssai.gov.in/upload/advisories/2021/10/6156936ac80bbOrder_License_Number_Print_01_10_2021.pdf)
(order of June 2021, enforcement moved to 1 January 2022).

## A restaurant without GST registration, or under composition

- **Not registered** (no GSTIN): the business can't charge GST. The bill
  shows no GSTIN and no tax lines, and every rate is 0
  ([BE-16](bill-examples.md#be-16-no-gstin-a-bill-of-supply)).
- **Composition scheme:** the business pays tax on its turnover itself and
  can't charge GST to the guest. It issues a **bill of supply**, and must
  print "composition taxable person, not eligible to collect tax on supplies"
  at the top of each one, and "composition taxable person" on its signboard.

Source: CBIC, [CGST Rules, Rule 5(1)(f) and (g)](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter2/rule5_v1.00.html).

The bill spec prints "Bill of supply" for any business without a GSTIN. For
composition that is right, with the sentence above; for an unregistered
business a plain "Bill" or "Cash memo" is more accurate. This is an open
question (the tax setup needs a third choice: registered, composition, not
registered).

## Service charge

- A restaurant **may not add a service charge to a bill by default**, may not
  make it a condition of entry, and may not collect it under another name.
  It may only be paid if the guest chooses to (Central Consumer Protection
  Authority guidelines of 4 July 2022).
- The Delhi High Court upheld those guidelines on 28 March 2025
  (National Restaurant Association of India v. Union of India), and said a
  voluntary tip is fine if the amount is left to the guest.
- So Savora has **no service charge in V1**. If it is added later, it must be
  off on each bill until the guest agrees, shown on its own line, with GST on
  it.

Source: SCC Online, [Delhi High Court upholds CCPA guidelines on service charge](https://www.scconline.com/blog/post/2025/04/01/delhi-high-court-mandatory-service-charge-unlawful-ccpa-guidelines-legal-news/);
the judgment itself is on the [Delhi High Court site](https://delhihighcourt.nic.in/app/showFileJudgment/PMS28032025CW106832022_170351.txt).

## What Savora's printed bill shows, top to bottom

1. Business name (or the name on bills), branch address, phone.
2. **GSTIN** (when registered) and **FSSAI Lic. No.**
3. "Tax invoice" (registered), "Bill of supply" (composition, with its
   sentence), or "Bill"; "Duplicate" on a reprint.
4. Bill number, date and time, order type with table or token, guests,
   cashier or captain.
5. Lines: dish (with size, add-ons, combo picks), quantity, rate, amount.
6. Subtotal, discounts (with reason), taxable value.
7. CGST and SGST per rate, with the rate. SAC 9963.
8. Round-off and **total**, payment methods, change.
9. Customer name and phone only when given (the phone in full only on this
   bill, the last 4 digits everywhere else), points earned when points are on.
10. A UPI QR on a pre-bill only, and the footer text from Bill design.

The bill design editor may hide or move sections, but it can't hide the
GSTIN, the FSSAI number, the bill number, the date or the tax lines on a tax
invoice.
