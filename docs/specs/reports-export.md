# Export reports as PDF or Excel

| Key        | Value                                                  |
| ---------- | ------------------------------------------------------ |
| Module     | Expenses and reports (feature plan, Module 6, item 10) |
| Build plan | 9.6 `feature/reports-export`                           |
| Screens    | Export on every report page (`rep-*`)                  |
| Depends on | Every report spec (they share `IReportTable`)          |
| Status     | Not built                                              |

## What it does

Every report can be downloaded as a PDF (to print or send to the accountant)
or an Excel file (to work with), with the business name, branch, dates and
totals.

## User flow

```mermaid
flowchart TD
  s1[["Any report page"]] --> a1["Tap Export, pick PDF or Excel"]
  a1 --> d1{"Over the row limit? (Excel 200,000, PDF 10,000)"}
  d1 -->|Yes| w1["App: Asks for a shorter date range"]
  d1 -->|No| a2["App: Makes the file in a worker thread on the main computer"]
  a2 --> d2{"On a phone?"}
  d2 -->|Yes| a3["App: Opens the share sheet (WhatsApp, email, save)"]
  d2 -->|No| a4["App: Downloads the file"]
  a3 --> e1(["Done"])
  a4 --> e1
```

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant UI as Report page
  participant API as GET /api/v1/reports/:report/export?format=
  participant SVC as reportExport.service
  participant REP as reports.service
  participant LIB as PDF and Excel libraries (D8)
  UI->>API: Same query as the report, format pdf or xlsx
  API->>SVC: exportReport(staff, report, query, format)
  SVC->>REP: runReport (the same function the screen uses)
  REP-->>SVC: IReportTable
  SVC->>LIB: Render with the business header, dates and totals
  LIB-->>SVC: File bytes
  SVC-->>UI: 200 file (savora-sales-2026-12-01-to-2026-12-22.pdf)
```

## API

| Method | Path                                           | Permission    | Body | Answer |
| ------ | ---------------------------------------------- | ------------- | ---- | ------ |
| GET    | `/reports/:report/export?format=pdf\|xlsx&...` | `report.view` | none | File   |

## Data

Reads the same tables as the report. Writes an AuditLog row (who exported
what), since exports carry money and staff data off the computer.

## Live events

None.

## Permissions

The report's own permission (`report.view`, plus `payroll.manage` for salary
reports).

## Rules and edge cases

- **Built in a worker thread** ([Heavy jobs](everyday-heavy-jobs.md)), so
  billing never waits for a PDF or Excel file. Rows are streamed to the file
  in pages of 1,000; up to 200,000 rows in Excel and 10,000 in a PDF, 30
  seconds per 10,000 rows.
- **Same numbers as the screen:** the export calls the report function the
  screen uses.
- **Money** shows as rupees with two decimals in Excel cells that are numbers
  (not text), so totals work in Excel.
- **Language:** the report's labels in the screen language; numbers in Indian
  grouping (1,00,000) in the PDF.
- **Phone numbers** keep their last 4 digits only.

## Done when

- [ ] PDF and Excel of each report hold the same rows and totals as the
      screen.
- [ ] Excel money cells are numbers.
- [ ] Each export writes an audit row.

## Open questions

- **PDF and Excel libraries** are decision D8.
