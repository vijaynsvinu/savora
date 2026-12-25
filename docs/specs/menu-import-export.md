# Menu import and export (Excel)

| Key        | Value                                                                                                                      |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| Module     | Menu (feature plan, Module 2, item 11); first-run setup's menu step                                                        |
| Build plan | 2.6 `feature/menu-import-export`                                                                                           |
| Screens    | Import and export cards in `menu-combo-editor`, Import from Excel and Export on `menu-items`, setup step in `common-setup` |
| Depends on | [Menu items](menu-items-and-categories.md), [Add-ons and prices](menu-addons-and-prices.md)                                |
| Status     | Not built                                                                                                                  |

## What it does

The owner downloads a template (with the current menu in it), fills it in
Excel, uploads it, sees what will change ("55 new, 7 will update, 2 need
fixing") with the exact rows to fix, and imports. The menu can also be
exported to Excel. First-run setup uses the same import, or a sample menu.

## User flow

```mermaid
flowchart TD
  s1[["Menu, Import from Excel"]] --> a1["Download the template (holds the current menu)"]
  a1 --> a2["Fill it in Excel, upload it"]
  a2 --> d0{"File too big or not Excel?"}
  d0 -->|Yes| e0["App: Says why in plain words"]
  d0 -->|No| dr{"More than 500 rows?"}
  dr -->|Yes| er["App: At most 500 rows in one upload, split the sheet"]
  dr -->|No| a3["App: Checks every row with the shared rules"]
  a3 --> d1{"Any row wrong?"}
  d1 -->|Yes| e1["App: Nothing saved; each problem by row, fix the sheet and upload again"]
  e1 --> a2
  d1 -->|No| a4["App: Saves every row in one transaction"]
  a4 --> d3{"Did the save fail?"}
  d3 -->|Yes| e2["App: Nothing saved, says why, upload again"]
  d3 -->|No| a5(["App: Imported 62 items, every catalogue reloads"])
  x1["Export"] --> x2(["App: Excel with items, variants, add-ons and prices"])
```

1. Menu, **Import from Excel**.
2. **Download** the template (it holds the current menu, so it also works for
   bulk price changes; a menu over 500 rows comes as several parts of up to
   500 rows, each with its dishes' sizes and prices, and each part is uploaded
   on its own).
3. Upload the filled sheet, at most 500 rows. The app checks every row first.
4. If any row is wrong, **nothing is saved**, and the app lists each problem by
   row: "Row 14, Paneer 65: the price is empty." Fix the sheet and upload
   again.
5. If every row is right, all of them are saved together: "Imported 62 items."
   Billing updates on every device.
6. **Export** gives the menu as an Excel file, with sheets for items,
   variants and add-ons, and prices by branch.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Import (menu-combo-editor)
  participant API as /api/v1/menu/import
  participant SVC as menuImport.service
  participant XL as Excel library (D8)
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Counters and captain phones
  P->>UI: Uploads menu-december.xlsx
  UI->>API: POST /menu/import (file)
  API->>SVC: importMenu(staff, file)
  SVC->>XL: Read rows
  alt More than 500 rows
    SVC-->>UI: 400 import.too_many_rows (stop)
  end
  SVC->>DB: Read categories, stations, tax rates, codes
  SVC->>SVC: Check every row with the shared Zod rules, match each by code: new or update
  alt Any row wrong
    SVC-->>UI: 400 import.rows_invalid with every problem by row, nothing saved (stop)
  end
  SVC->>DB: One transaction: categories, items, variants, prices, one AuditLog row with counts, one Event
  SVC-->>UI: 200 IImportResult
  SVC-)RT: After commit: menu.changed (reload the catalogue)
  RT-)O: The whole catalogue reloads
```

## API

| Method | Path                       | Permission    | Body                                                       | Answer          |
| ------ | -------------------------- | ------------- | ---------------------------------------------------------- | --------------- |
| GET    | `/menu/export?format=xlsx` | `menu.view`   | none                                                       | Excel file      |
| GET    | `/menu/import/template`    | `menu.manage` | none                                                       | Excel file      |
| POST   | `/menu/import`             | `menu.manage` | Excel file (multipart, up to 1 MB, at most 500 rows)       | `IImportResult` |
| POST   | `/menu/sample`             | `menu.manage` | `{ template: 'south_indian' \| 'north_indian' \| 'cafe' }` | `IImportResult` |

```ts
// 400 import.rows_invalid carries details.problems: IImportProblem[]
interface IImportProblem {
  row: number;
  item: string;
  message: string; // plain words
}
interface IImportResult {
  created: number;
  updated: number;
}
```

## Data

| Table                           | Reads or writes | What changes                  |
| ------------------------------- | --------------- | ----------------------------- |
| Category, MenuItem, ItemVariant | writes          | Created and updated by code   |
| PriceOverride, Translation      | writes          | From their columns            |
| Station, TaxRate                | reads           | Names in the sheet must match |
| AuditLog, Event, SyncOutbox     | writes          | One audit row per import      |

## Live events

| Event                | Sent when            | Screens that update     |
| -------------------- | -------------------- | ----------------------- |
| `menu.changed` (new) | An import is applied | Every catalogue reloads |

## Permissions

`menu.manage` to import, `menu.view` to export.

## Rules and edge cases

- **Rows match by short code:** a known code updates, a new code creates.
  Import never deletes items missing from the sheet.
- **Prices in the sheet are rupees** (like 220 or 220.50) and are turned into
  paise with `parseRupeesToPaise`; anything else is a problem row.
- **GST rate** is written as a percent (5) and matched to a tax rate.
- **At most 500 rows** in one upload (decision 119), counted across every
  sheet (dishes, sizes and prices); a dish's sizes and prices always stay in
  the same file as the dish, so the check and the save
  are quick and run in the main process, with no worker, batches or undo. A
  bigger menu goes in as several uploads. Files over 1 MB are refused at the door, and the sheet is read with a
  streaming reader that stops at row 501. An .xlsx file is a zip, so before
  reading, its entries' listed unpacked sizes must add up to 10 MB or less,
  and while reading, the bytes really unpacked are counted too and the read
  stops at 10 MB whatever the file claims, so it never blocks the server.
- **Check first, then all or nothing:** every row is checked with the shared
  Zod rules before anything is written. If any row is wrong, nothing is saved
  and every problem comes back by row. A good upload is saved in one
  transaction, with one `menu.changed` event and one audit row at the end; if
  the save fails, nothing is saved.
- **Combos** are not imported in V1 (made in the combo editor), but are
  exported.

## Done when

- [ ] Template download holds the current menu.
- [ ] The check finds empty prices, unknown stations, repeated codes and bad
      GST rates, each with its row, and saves nothing.
- [ ] A category named in the sheet that does not exist is created in the same
      transaction (see the open question).
- [ ] 501 rows are refused with `import.too_many_rows`.
- [ ] A good upload creates and updates the right counts in one transaction,
      with one event and one audit row; a failure halfway leaves the menu as it
      was.
- [ ] Export opens in Excel with items, variants, add-ons and prices.

## Open questions

- **The Excel library** is decision D8, chosen at the start of 2.6.
- **Sample menus:** which templates ship with V1 (south Indian, north Indian,
  café are this spec's guesses)?
- **Unknown category in the sheet:** create it (this spec) or a problem row?
