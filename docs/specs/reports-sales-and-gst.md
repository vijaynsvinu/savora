# Sales reports and GST report

| Key        | Value                                                                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Expenses and reports (feature plan, Module 6, items 4 and 5)                                                                                                        |
| Build plan | 9.3 `feature/reports-sales-tax`, W7 (screens)                                                                                                                       |
| Screens    | Sales `rep-sales`, GST `rep-gst`, phone reports `rep-ph-reports`                                                                                                    |
| Depends on | [Bill, GST and numbering](billing-bill-and-tax.md), [Payment](billing-payment.md), [Report totals](reports-summary-totals.md), [Heavy jobs](everyday-heavy-jobs.md) |
| Status     | Not built                                                                                                                                                           |

## What it does

Sales by day, item, category, order type, payment mode and cashier, for
any date range. The GST report gives tax collected by rate for each month,
for the accountant: taxable value, CGST and SGST per rate, and the first and
last bill numbers with the count of cancelled bills.

## User flow

```mermaid
flowchart TD
  s1[["Reports, Sales (rep-sales)"]] --> a1["Pick dates and a view: day, item, category, order type, payment mode, cashier"]
  a1 --> d1{"Any bills in the range?"}
  d1 -->|No| e0["App: Empty state: No sales in these dates, pick other dates"]
  d1 -->|Yes| a2["App: Totals on top, chart, table"]
  a2 --> a3["Tap a row: drill into the bills behind it"]
  a3 --> x1(["Export as PDF or Excel"])
  s2[["Reports, GST (rep-gst)"]] --> b1["Pick the month"]
  b1 --> b2["App: Taxable value, CGST, SGST per rate; bill number range; cancelled count"]
  b2 --> d2{"Any bills with no GSTIN set?"}
  d2 -->|Yes| w1["App: Warns that bills were issued without a GSTIN"]
  d2 -->|No| x1
  w1 --> x1
```

1. Reports, **Sales**: pick the dates and the view. Totals (sales, bills,
   average bill, discounts) on top, a chart, then the table.
2. Tap a row to see the bills behind it.
3. Reports, **GST**: pick the month; one row per rate with taxable value,
   CGST, SGST and total tax; below, the first and last bill numbers, the
   count, and cancelled bills.
4. Export either as PDF or Excel.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant UI as Sales (rep-sales) or GST (rep-gst)
  participant API as GET /api/v1/reports/sales and /reports/gst
  participant SVC as reports.service
  participant DB as SQLite (Prisma)
  UI->>API: from, to, groupBy (or month for GST)
  API->>SVC: salesReport(staff, query) or gstReport(staff, query)
  SVC->>DB: By day, item, category, order type, payment mode and GST: readTotals (month and day rows, plus today's live bills)
  SVC->>DB: By cashier, and the bills behind a row: raw Bills, lines and payments, read in a worker thread
  SVC->>SVC: Group in paise, GST per rate from the saved bill values, not worked out again
  SVC-->>UI: ISalesReport or IGstReport
```

## API

| Method | Path                                                   | Permission    | Body | Answer          |
| ------ | ------------------------------------------------------ | ------------- | ---- | --------------- |
| GET    | `/reports/sales?from=&to=&groupBy=`                    | `report.view` | none | `ISalesReport`  |
| GET    | `/reports/sales/bills?from=&to=&groupBy=&key=&cursor=` | `report.view` | none | `IBillListPage` |
| GET    | `/reports/gst?month=2026-12`                           | `report.view` | none | `IGstReport`    |

```ts
type TSalesGroupBy =
  'day' | 'item' | 'category' | 'order_type' | 'payment_mode' | 'cashier';

interface ISalesReport {
  totals: {
    salesPaise: number;
    billCount: number;
    averageBillPaise: number;
    discountPaise: number;
    taxPaise: number;
  };
  rows: {
    key: string;
    label: string;
    salesPaise: number;
    billCount: number;
    quantity: number | null;
  }[];
}

interface IGstReport {
  month: string;
  byRate: {
    rateBp: number;
    taxableValuePaise: number;
    cgstPaise: number;
    sgstPaise: number;
  }[];
  totals: { taxableValuePaise: number; cgstPaise: number; sgstPaise: number };
  firstBillNo: string | null;
  lastBillNo: string | null;
  billCount: number;
  cancelledCount: number;
}
```

## Data

| Table                                         | Reads or writes | What changes |
| --------------------------------------------- | --------------- | ------------ |
| Bill, OrderLine, Payment, BillDiscount, Order | reads           | All figures  |

## Live events

None. Reports load on request; today's numbers live on the
[owner dashboard](reports-profit-and-dashboard.md).

## Permissions

`report.view`.

## Rules and edge cases

- **Paid bills only;** cancelled bills are counted apart.
- **Days are business days** in the branch's local time, from UTC, up to the
  branch's cut-off hour. A day is the smallest step: there is no report by
  hour (decision 120).
- **GST months follow invoice dates,** not business days: a bill at 00:40 on
  1 April is April's and the new GST year's (decision 121).
- **GST comes from the saved bills,** never worked out again, so the report
  matches the printed bills to the paisa.
- **Item sales** use the line snapshots (name and price at the time).
- **Big ranges:** day, item, category, order type, payment mode and GST read
  the [report totals](reports-summary-totals.md) through `readTotals`, so any
  range loads in milliseconds. Cashier and the bills behind a row read
  raw rows in a [worker thread](everyday-heavy-jobs.md), within the records
  window (this financial year and the 7 before) ([Keeping records](settings-records-and-archive.md)); a year of bills must still load in under 2 seconds on the mini PC.
- **Totals as of:** if a day in the range is marked for a rebuild, the report
  says "Totals as of" the last good day (decision 122).
- **Money sums** may pass ₹2 crore over long ranges; use `BigInt` for sums
  where needed (decision D4).

## Done when

- [ ] Each grouping matches a hand-checked set of sample bills.
- [ ] Cancelled bills are out of sales and in the cancelled count.
- [ ] The GST report equals the sum of the saved bill values per rate.
- [ ] A bill after midnight and before the branch's cut-off hour counts on
      the day before.

## Open questions

- **Purchases GST (input credit)** for the accountant: part of the GST report
  in V1, or only output GST from sales?
- **HSN codes:** the bill design can show an HSN code per item, but items have
  no HSN field. Add one to MenuItem for the GST report?
