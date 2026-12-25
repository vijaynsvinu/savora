# Inventory reports and staff reports

| Key        | Value                                                                                                                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Module     | Expenses and reports (feature plan, Module 6, items 6 and 7)                                                                                                                                                                                           |
| Build plan | 9.4 `feature/reports-stock-staff`, W7 (screens)                                                                                                                                                                                                        |
| Screens    | Inventory reports `rep-inv`, staff reports `rep-staff`                                                                                                                                                                                                 |
| Depends on | [Materials and stock](inventory-materials-and-stock.md), [Purchases](inventory-purchases-and-suppliers.md), [Attendance](staff-attendance.md), [Payroll](staff-payroll.md), [Discounts](billing-discounts.md), [Bill changes](billing-bill-changes.md) |
| Status     | Not built                                                                                                                                                                                                                                              |

## What it does

Inventory reports: stock and its value, consumption, wastage, purchases and
amounts owed to suppliers, for any dates. Staff reports: attendance, the
salary sheet, advances, and discounts and cancels by person.

## User flow

```mermaid
flowchart TD
  s1[["Reports, Inventory (rep-inv) or Staff (rep-staff)"]] --> a1["Pick a report and dates"]
  a1 --> d1{"Which report?"}
  d1 -->|Stock value| r1["App: Each material, quantity, average cost, value"]
  d1 -->|Consumption| r2["App: Used by sales per material, with cost"]
  d1 -->|Wastage| r3["App: Wasted per material and reason, with value"]
  d1 -->|Purchases and owed| r4["App: Purchases per supplier, paid, still owed"]
  d1 -->|Attendance| r5["App: Days present, late, half, absent, leave per person"]
  d1 -->|Salary sheet| r6["App: The month's payslips as one table"]
  d1 -->|Advances| r7["App: Given, taken back, left per person"]
  d1 -->|Discounts and cancels| r8["App: Count and amount per person, with reasons"]
  r1 --> x1(["Export as PDF or Excel"])
  r2 --> x1
  r3 --> x1
  r4 --> x1
  r5 --> x1
  r6 --> x1
  r7 --> x1
  r8 --> x1
```

1. Reports, **Inventory** or **Staff**. Pick the report and the dates.
2. The table shows the figures; tap a row for the detail (movements, bills,
   attendance days).
3. Export as PDF or Excel.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant UI as Reports (rep-inv or rep-staff)
  participant API as GET /api/v1/reports/:report
  participant SVC as reports.service
  participant DB as SQLite (Prisma)
  UI->>API: report name, from, to
  API->>SVC: runReport(staff, report, query)
  SVC->>DB: StockMovement and StockBalance, or Purchase and SupplierPayment, or Attendance, Payslip, Advance, BillDiscount, AuditLog
  SVC->>SVC: Group and sum (paise, thousandths)
  SVC-->>UI: IReportTable (columns, rows, totals)
```

## API

| Method | Path                                   | Permission    | Body | Answer         |
| ------ | -------------------------------------- | ------------- | ---- | -------------- |
| GET    | `/reports/stock-value?date=`           | `report.view` | none | `IReportTable` |
| GET    | `/reports/consumption?from=&to=`       | `report.view` | none | `IReportTable` |
| GET    | `/reports/wastage?from=&to=`           | `report.view` | none | `IReportTable` |
| GET    | `/reports/purchases?from=&to=`         | `report.view` | none | `IReportTable` |
| GET    | `/reports/attendance?month=`           | `report.view` | none | `IReportTable` |
| GET    | `/reports/salary-sheet?month=`         | `report.view` | none | `IReportTable` |
| GET    | `/reports/advances`                    | `report.view` | none | `IReportTable` |
| GET    | `/reports/discounts-cancels?from=&to=` | `report.view` | none | `IReportTable` |

```ts
interface IReportTable {
  title: string; // i18n key
  columns: {
    key: string;
    label: string;
    kind: 'text' | 'paise' | 'milli' | 'count' | 'date';
  }[];
  rows: Record<string, string | number | null>[];
  totals: Record<string, number> | null;
}
```

One shape for every report keeps the screens and the [export](reports-export.md)
simple.

## Data

All read only: StockMovement, StockBalance, RawMaterial, Purchase,
PurchaseLine, SupplierPayment, Attendance, Payslip, PayslipLine, Advance,
BillDiscount, Bill, AuditLog, Staff.

## Live events

None.

## Permissions

`report.view`; the salary sheet and advances also need `payroll.manage`.

## Rules and edge cases

- **Stock value on a past date** is rebuilt from movements up to that date.
- **Consumption** is `sale` movements; wastage is `wastage` movements.
- **Discounts and cancels by person** count who gave them and who approved.
- **Attendance over a range** reads the attendance totals
  ([Report totals](reports-summary-totals.md)); stock value on a past date and
  other long reads run in a [worker thread](everyday-heavy-jobs.md).
- **Quantities** show in the material's base unit, converted for display.

## Done when

- [ ] Each report matches hand-checked sample data.
- [ ] Stock value on a past date equals the balance rebuilt to that date.
- [ ] Salary sheet totals equal the payroll run.
- [ ] A cashier without `payroll.manage` can't open the salary sheet.

## Open questions

- None beyond those in the feature specs these reports read.
