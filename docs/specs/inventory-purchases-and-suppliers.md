# Purchases and suppliers

| Key        | Value                                                                                              |
| ---------- | -------------------------------------------------------------------------------------------------- |
| Module     | Inventory (feature plan, Module 4, items 4, 5 and 8 phone market buys)                             |
| Build plan | 7.2 `feature/purchases`, W5 and M3 (screens)                                                       |
| Screens    | Purchases `inv-purchases`, suppliers `inv-suppliers`, phone market buy `inv-ph-buy`                |
| Depends on | [Materials and stock](inventory-materials-and-stock.md), [Expenses](expenses-add-and-recurring.md) |
| Status     | Not built                                                                                          |

## What it does

Two ways to record buying: a full supplier invoice (invoice number, lines with
quantity, unit, rate and GST, paid now and the balance owed), and a quick
market buy on the phone (snap the bill, add what was bought, under the general
"Market" supplier). Both add to stock. Suppliers keep contacts, what they
supply, past rates and what is owed; payments to suppliers bring the amount
owed down and go in the expenses.

## User flow

```mermaid
flowchart TD
  s0{"How was it bought?"} -->|From a fixed supplier| a1[["Purchases, Supplier invoice (inv-purchases)"]]
  s0 -->|At the market| m1[["Phone, Market buy (inv-ph-buy)"]]
  a1 --> a2["Supplier, invoice number and date, lines with quantity, unit, rate, GST"]
  a2 --> a3["App: Shows rate changes from last time, totals and round-off"]
  a3 --> a4["Paid now and how, balance due date"]
  a4 --> d1{"Save as draft or add to stock?"}
  d1 -->|Draft| a5(["Saved, nothing in stock yet"])
  d1 -->|Add to stock| d2{"Invoice number already saved for this supplier?"}
  d2 -->|Yes| a6["App: Refused, it may be a repeat"]
  d2 -->|No| a7["App: Stock goes up, paid part goes to expenses, the rest is owed"]
  m1 --> m2["Photo of the bill, materials and amounts"]
  m2 --> m3["App: Saved under the Market supplier, paid in cash, stock goes up"]
  s9[["Suppliers (inv-suppliers)"]] --> p1["Pay a supplier"]
  p1 --> p2(["App: Amount owed goes down, payment goes to expenses"])
```

1. Stock, **Purchases**, **Supplier invoice**: pick the supplier, type the
   invoice number and date, add lines (material, quantity, unit, rate, GST).
   Each line shows "₹2 less than last time" when the rate changed.
2. Type **Paid now** and how (cash, UPI, bank) and when the balance is due.
   The card shows subtotal, CGST, SGST, round-off, total and still owed.
3. **Save and add to stock** (or **Save as draft**).
4. Phone, **Market buy**: take a photo of the bill, add the materials and
   amounts, save. It goes under the Market supplier, paid in cash.
5. **Suppliers**: each with phone, GSTIN, materials, amount owed and **Pay**,
   which records a supplier payment.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Manager
  participant UI as Purchases (inv-purchases)
  participant API as POST /api/v1/purchases
  participant SVC as purchases.service
  participant POST as lib/stockPosting
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Stock, suppliers, cash book, owner phone
  P->>UI: Invoice SMT-2291, 4 lines, paid 5,000 by UPI, Save and add to stock
  UI->>API: createPurchaseBodySchema
  API->>SVC: createPurchase(staff, body)
  SVC->>DB: Read supplier, materials, units
  alt Same supplier and invoice number already saved
    SVC-->>UI: 409 purchase.duplicate_invoice
  end
  SVC->>SVC: Line amounts, GST (calculateGst), total, round-off, baseQuantityMilli
  SVC->>DB: Transaction: Purchase, PurchaseLines, SupplierPayment for the paid part, Expense (source supplier) for the paid part
  SVC->>POST: postStockMovements (type purchase, with unit cost)
  SVC->>DB: AuditLog, Events
  SVC-->>UI: 201 IPurchase
  SVC-)RT: After commit: stock.changed, purchase.saved, expense.added
  RT-)O: Stock goes up, the supplier owes less, cash book shows the payment
```

The phone market buy (`POST /purchases/market`) uploads the photo first, then
saves a purchase with the Market supplier and full payment in cash.

## API

| Method | Path                               | Permission         | Body                        | Answer                 |
| ------ | ---------------------------------- | ------------------ | --------------------------- | ---------------------- |
| GET    | `/purchases?from=&to=&supplierId=` | `inventory.view`   | none                        | `IPurchaseRow[]`       |
| GET    | `/purchases/:purchaseId`           | `inventory.view`   | none                        | `IPurchase`            |
| POST   | `/purchases`                       | `inventory.manage` | `createPurchaseBodySchema`  | `201 IPurchase`        |
| POST   | `/purchases/market`                | `inventory.manage` | `createMarketBuyBodySchema` | `201 IPurchase`        |
| POST   | `/uploads/bill-photo`              | `inventory.manage` | image (multipart)           | `{ photoId }`          |
| GET    | `/suppliers`                       | `inventory.view`   | none                        | `ISupplierRow[]`       |
| POST   | `/suppliers`                       | `inventory.manage` | `saveSupplierBodySchema`    | `201 ISupplier`        |
| PUT    | `/suppliers/:supplierId`           | `inventory.manage` | `saveSupplierBodySchema`    | `ISupplier`            |
| POST   | `/suppliers/:supplierId/payments`  | `inventory.manage` | `supplierPaymentBodySchema` | `201 ISupplierPayment` |
| GET    | `/materials/:materialId/rates`     | `inventory.view`   | none                        | `IPastRate[]`          |

```ts
createPurchaseBodySchema = z.object({
  id: z.uuid(),
  supplierId: z.uuid(),
  invoiceNo: z.string().trim().min(1).max(40),
  date: z.iso.date(), // business date, 2026-12-19
  lines: z
    .array(
      z.object({
        materialId: z.uuid(),
        unitId: z.uuid().nullable(), // null = the base unit
        quantityMilli: z.number().int().positive().max(MAX_QUANTITY_MILLI), // in the chosen unit
        ratePaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE), // per chosen unit, before GST
        taxRateBp: z.number().int().min(0).max(10000),
      }),
    )
    .min(1),
  paidPaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE),
  paidMethod: z.enum(['cash', 'upi', 'bank']).optional(),
  dueDate: z.iso.date().optional(),
  billPhotoId: z.string().optional(),
  isDraft: z.boolean(),
});
// The server also checks that each line amount (quantity in the unit times
// rate) and the purchase total stay within MAX_AMOUNT_PAISE, and each
// base-unit quantity within MAX_QUANTITY_MILLI, so two big fields can't
// multiply past the limit.

createMarketBuyBodySchema = z.object({
  id: z.uuid(),
  billPhotoId: z.string().optional(),
  lines: z
    .array(
      z.object({
        materialId: z.uuid(),
        quantityMilli: z.number().int().positive().max(MAX_QUANTITY_MILLI),
        amountPaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE),
      }),
    )
    .min(1),
});

supplierPaymentBodySchema = z.object({
  id: z.uuid(),
  amountPaise: z.number().int().positive().max(MAX_AMOUNT_PAISE),
  method: z.enum(['cash', 'upi', 'bank']),
  purchaseId: z.uuid().optional(),
});
```

## Data

| Table                       | Reads or writes | What changes                                  |
| --------------------------- | --------------- | --------------------------------------------- |
| Purchase, PurchaseLine      | writes          | Invoice and lines with `baseQuantityMilli`    |
| Supplier                    | reads, writes   | Suppliers; one "Market" supplier per business |
| SupplierPayment             | writes          | Payments, against a purchase or on account    |
| StockMovement, StockBalance | writes          | `purchase` movements with unit cost           |
| Expense                     | writes          | The paid amount, `sourceType` supplier        |
| AuditLog, Event, SyncOutbox | writes          | One each                                      |

## Live events

| Event                  | Sent when                               | Screens that update                         |
| ---------------------- | --------------------------------------- | ------------------------------------------- |
| `stock.changed` (new)  | A purchase adds stock                   | Stock, low stock, owner today               |
| `purchase.saved` (new) | A purchase or supplier payment is saved | Purchases, suppliers (amount owed)          |
| `expense.added`        | A payment is recorded as an expense     | Expenses, cash book, owner today, day close |

## Permissions

`inventory.view` to see, `inventory.manage` to record purchases, suppliers
and payments.

## Rules and edge cases

- **Amount owed** for a supplier = purchase totals − supplier payments, worked
  out from the rows.
- **Stock** goes in base units: quantity × the unit's `baseUnitsMilli`. The
  unit cost per base unit is the line amount before GST divided by the base
  quantity.
- **Input GST** on purchases is saved per line for the GST report (input
  credit), but does not change the stock cost.
- **Drafts** add no stock and no payment until saved for real.
- **Repeated invoice number** from the same supplier is refused.
- **Totals stay within the limits:** each line amount and the purchase total
  must be at most `MAX_AMOUNT_PAISE`, and the base-unit quantity at most
  `MAX_QUANTITY_MILLI`, even when every field alone is within its own limit
  (400 otherwise).
- **Cash payments** reduce the day's expected cash (they are cash spent).
- **Market buys** always use the one Market supplier and are paid in full.

## Done when

- [ ] An invoice saves lines, GST, round-off, total and the stock movements.
- [ ] Paid part makes a supplier payment and an expense; the rest is owed.
- [ ] A repeated supplier invoice number gives 409.
- [ ] A draft adds no stock.
- [ ] Market buy goes under the Market supplier, paid in cash.
- [ ] A supplier payment brings the amount owed down.
- [ ] `stock.changed` and `purchase.saved` reach other devices.

## Open questions

- **Drafts:** the data model has no status on Purchase. Add `status` (draft,
  saved)?
- **Due date** for the balance owed is shown in the prototype but is not in
  the data model.
- **Bank as a method:** payments in billing are cash, UPI and card; supplier
  payments in the prototype are cash, UPI and bank. Confirm the list.
