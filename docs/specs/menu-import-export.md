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
  d0 -->|No| a3["App: Checks every row: 55 new, 7 will update, 2 need fixing"]
  a3 --> d1{"Problems?"}
  d1 -->|Yes| d2{"Skip them or fix the sheet?"}
  d2 -->|Fix| a2
  d2 -->|Skip| a4
  d1 -->|No| a4["Import"]
  a4 --> d3{"Menu changed since the check?"}
  d3 -->|Yes| e1["App: Check again"]
  e1 --> a3
  d3 -->|No| a5(["App: Imported, every catalogue reloads"])
  x1["Export"] --> x2(["App: Excel with items, variants, add-ons and prices"])
```

1. Menu, **Import from Excel**.
2. **Download** the template (it holds the current menu, so it also works for
   bulk price changes).
3. Upload the filled sheet. The app checks it and shows counts and each
   problem by row: "Row 14, Paneer 65: the price is empty."
4. **Skip the 2 rows** or fix the sheet and upload again.
5. **Import 62 items.** Billing updates on every device.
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
  UI->>API: POST /menu/import/check (file)
  API->>SVC: checkImport(staff, file)
  SVC->>XL: Read rows
  SVC->>DB: Read categories, stations, tax rates, codes
  SVC->>SVC: Match each row by code: new, update or problem
  SVC->>DB: Save the checked plan for 30 minutes (importId)
  SVC-->>UI: IImportCheck (counts, problems by row, importId)
  P->>UI: Skip the 2 rows, Import 62 items
  UI->>API: POST /menu/import/:importId/apply (skipProblems true)
  API->>SVC: applyImport(staff, importId)
  alt Menu changed since the check
    SVC-->>UI: 409 import.stale, check again
  end
  SVC->>DB: Transaction: categories, items, variants, prices, AuditLog (one row with counts), Event
  SVC-->>UI: 200 IImportResult
  SVC-)RT: After commit: menu.changed (reload the catalogue)
  RT-)O: The whole catalogue reloads
```

## API

| Method | Path                           | Permission    | Body                                                       | Answer          |
| ------ | ------------------------------ | ------------- | ---------------------------------------------------------- | --------------- |
| GET    | `/menu/export?format=xlsx`     | `menu.view`   | none                                                       | Excel file      |
| GET    | `/menu/import/template`        | `menu.manage` | none                                                       | Excel file      |
| POST   | `/menu/import/check`           | `menu.manage` | Excel file (multipart, up to 5 MB)                         | `IImportCheck`  |
| POST   | `/menu/import/:importId/apply` | `menu.manage` | `{ skipProblems: boolean }`                                | `IImportResult` |
| POST   | `/menu/sample`                 | `menu.manage` | `{ template: 'south_indian' \| 'north_indian' \| 'cafe' }` | `IImportResult` |

```ts
interface IImportCheck {
  importId: string;
  newCount: number;
  updateCount: number;
  problems: { row: number; item: string; message: string }[]; // plain words
}
interface IImportResult {
  created: number;
  updated: number;
  skipped: number;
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
- **All or nothing:** the apply step is one transaction.
- **Big files** over 5 MB or 2000 rows are refused with a plain message.
- **Combos** are not imported in V1 (made in the combo editor), but are
  exported.

## Done when

- [ ] Template download holds the current menu.
- [ ] Check finds empty prices, unknown stations, unknown categories (offered
      as new), repeated codes, and bad GST rates, each with its row.
- [ ] Apply creates and updates the right counts in one transaction.
- [ ] A menu changed between check and apply gives 409 `import.stale`.
- [ ] Export opens in Excel with items, variants, add-ons and prices.

## Open questions

- **The Excel library** is decision D8, chosen at the start of 2.6.
- **Sample menus:** which templates ship with V1 (south Indian, north Indian,
  café are this spec's guesses)?
- **Unknown category in the sheet:** create it (this spec) or a problem row?
