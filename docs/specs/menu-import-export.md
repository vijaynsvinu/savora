# Menu import and export (Excel)

| Key        | Value                                                                                                                      |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| Module     | Menu (feature plan, Module 2, item 11); first-run setup's menu step                                                        |
| Build plan | 2.6 `feature/menu-export`, 2.6b `feature/menu-import`, 2.6d `feature/menu-import-review`, 2.6c `feature/menu-sample`       |
| Screens    | Import and export cards in `menu-combo-editor`, Import from Excel and Export on `menu-items`, setup step in `common-setup` |
| Depends on | [Menu items](menu-items-and-categories.md), [Add-ons and prices](menu-addons-and-prices.md)                                |
| Status     | Export, template (2.6) and import (2.6b, 2.6d) built. The sample menu (2.6c) is built                                      |

## What it does

The owner downloads a template (with the current menu in it), fills it in
Excel and uploads it. The check shows three sections, **Ready**, **Warnings**
and **Errors**, and saves nothing. Import then saves the Ready and Warnings
rows; Errors rows are left out. The menu can also be exported to Excel.
First-run setup uses the same import, or a sample menu.

## User flow

```mermaid
flowchart TD
  s0[["Empty menu"]] --> d9{"Start with the sample menu?"}
  d9 -->|Yes| d8{"Still empty?"}
  d8 -->|Yes| a9(["App: 48 dishes added, every catalogue reloads"])
  d8 -->|No| e9["App: Says the sample is only for an empty menu"]
  s1[["Menu, Import from Excel"]] --> a1["Download the template (holds the current menu)"]
  a1 --> a2["Fill it in Excel, upload it"]
  a2 --> d0{"File too big, not Excel or over 500 rows?"}
  d0 -->|Yes| e0["App: Says why in plain words"]
  e0 --> a2
  d0 -->|No| a3["App: Shows Ready, Warnings and Errors, saves nothing"]
  a3 --> d1{"Fix the sheet first?"}
  d1 -->|Yes| a2
  d1 -->|No| a4["Import the Ready and Warnings rows"]
  a4 --> d3{"Menu changed since the check?"}
  d3 -->|Yes| e1["App: Check again"]
  e1 --> a3
  d3 -->|No| a5(["App: Imported, every catalogue reloads; Errors rows were left out"])
  x1["Export"] --> x3["Tick: sizes and add-ons, branch prices, other languages"]
  x3 --> x2(["App: Downloads menu.xlsx with those parts and the combos"])
```

1. Menu, **Import from Excel**.
2. **Download** the template (it holds the current menu, so it also works for
   bulk price changes). A menu over 500 rows comes as several parts of up to
   500 rows, each with its dishes' sizes and prices, and each part is uploaded
   on its own. A part leaves 50 rows free for new dishes. Download all the parts
   before uploading any, as a change to the menu can move a dish to another part.
   The export is for reading and keeping; over 500 rows it is too long to upload.
3. Upload the filled sheet, at most 500 rows.
4. The app shows three sections:
   - **Ready:** dishes that will be added or changed as they are.
   - **Warnings:** dishes that will be imported, but look first: "A new
     category "Starterz" will be made."
   - **Errors:** rows that will not be imported, by sheet and row: "Row 14,
     Paneer 65: the price is empty."
5. **Import** (the Ready and Warnings rows), or fix the sheet and upload again.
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
  participant XL as lib/excel (exceljs)
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Counters and captain phones
  P->>UI: Uploads menu-december.xlsx
  UI->>API: POST /menu/import/check (the file as the body)
  API->>SVC: checkImport(staff, file)
  SVC->>XL: Read rows
  alt Over 500 rows
    SVC-->>UI: 400 import.too_many_rows (stop)
  end
  SVC->>DB: Read the menu, categories, stations, tax rates, branches
  SVC->>SVC: Match each row by code: ready, warning, error or unchanged
  SVC->>SVC: Keep the sheet in memory for 30 minutes (importId)
  SVC-->>UI: IImportCheck (ready, warnings, errors, importId)
  P->>UI: Import
  UI->>API: POST /menu/import/:importId/apply
  API->>SVC: applyImport(staff, importId)
  alt Menu changed since the check
    SVC-->>UI: 409 import.stale, check again
  end
  SVC->>DB: Transaction: work the changes out again, then write categories, dishes,<br/>sizes, prices, translations, one AuditLog row and the Event
  SVC-->>UI: 200 IImportResult
  SVC-)RT: After commit: menu.changed (reload the catalogue)
  RT-)O: The whole catalogue reloads
```

Export and template (built in 2.6). They only read, so nothing is saved and no
event is sent:

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner or manager
  participant UI as Menu items or combo editor
  participant API as /api/v1/menu
  participant SVC as menuExport.service
  participant DB as SQLite (Prisma)
  participant XL as lib/excel (exceljs)
  P->>UI: Ticks what to include, taps Download
  UI->>API: GET /menu/export?variants&prices&translations (or /menu/import/template?part=)
  API->>SVC: exportMenu(staff, ticks) or buildImportTemplate(staff, part)
  SVC->>DB: One transaction: categories, dishes, sizes, prices, add-ons, combos
  SVC->>XL: writeWorkbook(sheets)
  API-->>UI: menu.xlsx or menu-template.xlsx (with X-Template-Parts)
```

The sample menu (built in 2.6c), from first-run setup or after signing in:

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Setup step 5, or an empty menu
  participant API as /api/v1
  participant SVC as menuSample.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  P->>UI: Start with the sample menu
  UI->>API: PUT /setup/steps/menu (setup code) or POST /menu/sample (signed in)
  API->>SVC: addSampleMenu(branch)
  alt The menu already has a dish
    SVC-->>UI: Setup: nothing changes. After signing in: 409 menu.not_empty
  end
  SVC->>DB: One transaction: Main kitchen station if none, categories, 48 dishes and sizes, AuditLog
  SVC-->>UI: ISetupStatus or IImportResult
  SVC-)RT: After signing in only: menu.changed (reload the catalogue)
```

## The sheets

The headings and the words in the cells are part of the file format (import
finds a column by its heading), so they are in English in every language. Money
is in rupees. The code column is text, so `007` stays `007`.

| Sheet   | In       | One row for            | Columns                                                                                                 |
| ------- | -------- | ---------------------- | ------------------------------------------------------------------------------------------------------- |
| Dishes  | both     | each dish              | Code, Name, Category, Food type, GST %, Station, Size, Price, Description (and other languages)         |
| Sizes   | both (1) | each other size        | Code, Size, Price                                                                                       |
| Prices  | both (2) | each special price     | Code, Size, Branch, Order type, Price                                                                   |
| Add-ons | export   | each add-on            | Group, Pick at least, Pick at most, Add-on, Price, Offered by (dish codes)                              |
| Combos  | export   | each combo             | Code, Name, Category, GST %, Price, On sale, Always included, Choices, Branch and order type prices (2) |
| Help    | template | the words to type with | Food type, GST %, Station, Category, Branch, Order type                                                 |

(1) In the export, with "Variants and add-ons" ticked. (2) With "Branch and
order type prices" ticked.

- **Size** and **Price** on the Dishes sheet are those of the size shown first.
- A category under another is written with its path: `Tiffin > Dosa`.
- **Branch** is a branch's name or `All branches`; **Order type** is Table,
  Token, Parcel, Delivery or `All order types`.
- Dishes are in the menu's category order, then by name.
- The other languages add a Name and a Description column each
  (`Name (Kannada)`) to the dishes and a Name column to the combos, only when
  ticked. Category and add-on names are not translated in the file. The
  template has no language columns.
- A choice reads like `Side (pick 0 to 2): Idli / Vada +30.00`.
- Without "Variants and add-ons", the Prices sheet holds the prices of the size
  shown first only.
- The columns people type words into are text, so a size like `1/2` does not
  become a date.
- Removed dishes, serving times, photos, hidden and sold-out marks are not in
  the file.

## Reading a sheet back

**Which rows.** The sheet named Dishes, or else the first sheet, so a person's
own list works. It needs the headings Name, Category and Price. Sizes and Prices
are read when they are there. Other sheets, and columns it does not know, are
ignored.

**What the file may hold.** At most 1 MB is uploaded, and at most 500 rows,
counted across the Dishes, Sizes and Prices sheets. The uploaded file is never opened by the Excel
library as it is. The server unpacks only the parts it reads (the workbook,
the sheets, their text and number formats), up to 10 MB and 500 such parts, and
hands the library a clean copy of those. A merged cell reads as its first
cell does (up to 20,000 merged ranges a sheet), and text longer than the
32,767 characters Excel allows is not read. Validations, column
settings, links, pictures and named ranges are passed over, so a range that
claims millions of cells costs nothing. The library's streaming reader is not
used (decision 109).

**An unchanged cell leaves the field alone** (decision 112), so an untouched
template changes nothing. Two categories can have the same path (a name may hold
`>`), two GST rates the same percent, and a dish shared by the branches can name
another branch's station. Only a changed cell is looked up: by path for a
category, by percent for a GST rate, and among the stations of the person's own
branch. A changed cell that fits two things, or none, is a problem row.

**A dish that is on the menu** (matched by code):

- An empty Name, Category, Food type, GST %, Station or Description keeps what it
  has. A sheet cannot clear a description. An empty Price is a problem.
- The Size and Price on the Dishes row are the size shown first. A size name it
  already has makes that size the one shown first; a new name renames the first.
- Sizes are matched by name. A new name adds a size. A size left out stays.
- Prices and translations are added or changed. One left out stays.
- Serving times, photo, add-on groups, hidden and sold-out marks are not touched.

**A new dish** needs a name, category, food type and price. The food type is
never guessed, because a wrong veg mark matters. GST % and Station may be empty
when there is only one to pick. An empty code is made from the name; if a dish of
that name exists, the row is a problem instead (a second upload would add it
again, and so is a row without a code whose name is on another row). It is served all day. A dish
holds at most 200 branch and order type prices, as in the item editor.

**A category that does not exist is made** (decision 113), up to three levels.
The check lists each under Warnings.

**Errors.** An error on any of a dish's rows leaves the whole dish out. Each
has the sheet, the row, a code (`IMPORT_PROBLEMS` in `packages/shared`) and
plain words.

**Warnings** (decision 173) keep the dish in: a new category, a price that at
least doubles or halves, a changed food type, a renamed size
(`IMPORT_WARNINGS`).

## API

| Method | Path                           | Permission    | Body                                             | Answer          |
| ------ | ------------------------------ | ------------- | ------------------------------------------------ | --------------- |
| GET    | `/menu/export`                 | `menu.manage` | query: `variants`, `prices` (on), `translations` | Excel file      |
| GET    | `/menu/import/template`        | `menu.manage` | query: `part` (1); header `X-Template-Parts`     | Excel file      |
| POST   | `/menu/import/check`           | `menu.manage` | the .xlsx file itself as the body, up to 1 MB    | `IImportCheck`  |
| POST   | `/menu/import/:importId/apply` | `menu.manage` | none                                             | `IImportResult` |
| POST   | `/menu/sample`                 | `menu.manage` | `{ template: 'south_indian' }` (others later)    | `IImportResult` |

```ts
interface IImportRow {
  sheet: string;
  row: number;
  item: string;
  action: 'new' | 'update';
}
interface IImportCheck {
  importId: string;
  newCount: number;
  updateCount: number;
  unchangedCount: number;
  errorCount: number; // dishes left out
  newCategories: string[]; // paths
  ready: IImportRow[];
  warnings: (IImportRow & { code: string; message: string })[];
  errors: {
    sheet: string;
    row: number;
    item: string;
    code: string; // TImportProblemCode
    message: string;
  }[];
}
interface IImportResult {
  created: number;
  updated: number;
  skipped: number;
}
```

| Error                    | Status | When                                    |
| ------------------------ | ------ | --------------------------------------- |
| `import.not_excel`       | 400    | The body is not an .xlsx file           |
| `import.missing_columns` | 400    | No Name, Category or Price heading      |
| `import.too_many_rows`   | 400    | Over 500 rows                           |
| `import.too_big`         | 413    | Over 10 MB unpacked                     |
| `validation.failed`      | 413    | The file is over 1 MB                   |
| `validation.failed`      | 400    | A template part that does not exist     |
| `import.stale`           | 409    | The menu changed since the check        |
| `menu.not_empty`         | 409    | The sample, over a menu with a dish     |
| `import.expired`         | 404    | Over 30 minutes, another person, or old |

## Data

| Table                           | Reads or writes | What changes                  |
| ------------------------------- | --------------- | ----------------------------- |
| Category, MenuItem, ItemVariant | writes          | Created and updated by code   |
| PriceOverride, Translation      | writes          | From their columns            |
| Station, TaxRate, Branch        | reads           | Names in the sheet must match |
| AuditLog, Event, SyncOutbox     | writes          | One audit row per import      |

## Live events

| Event          | Sent when                                                         | Screens that update     |
| -------------- | ----------------------------------------------------------------- | ----------------------- |
| `menu.changed` | An import changed something (`kind: 'catalogue'`, one per branch) | Every catalogue reloads |

## Permissions

`menu.manage` to import, for the template and to export. The export holds every
branch's names and prices, which only the menu editor reads (security review, 29 Dec 2026).

## Rules and edge cases

- **Rows match by short code:** a known code updates, a new code creates.
  Import never deletes items missing from the sheet.
- **Prices in the sheet are rupees** (like 220 or 220.50) and are turned into
  paise with `parseRupeesToPaise`; anything else is a problem row.
- **GST rate** is written as a percent (5) and matched to a tax rate.
- **Check first:** nothing is written until Import is pressed. The apply step
  is one transaction, so if the save fails nothing is saved.
- **Errors rows are never imported,** and need no tick to leave them out.
- **At most 500 rows** (decision 127), counted across the Dishes, Sizes and
  Prices sheets, those already on the menu too. A dish's sizes and prices stay
  in the same file as the dish.
- **One waiting sheet a person.** A new upload replaces it, and a restart of the
  server forgets it.
- **Asking to apply twice** gives the first answer again and writes once.
- **A branch manager** changes the prices of their own branch only (decision 94);
  a changed price for another branch is a problem row.
- **Combos** are not imported in V1 (made in the combo editor), but are
  exported.

- **The sample menu** is 48 vegetarian dishes and goes only into an empty menu
  (decision 174). A 5% or 0% rate is made if the shop has none.

## Done when

- [x] Template download holds the current menu.
- [x] The template and the export need `menu.manage`.
- [x] The export's ticks leave out or add their sheets and columns.
- [x] A code like 007 stays text, and a name starting with `=` is not a formula.
- [x] The check finds empty prices, unknown stations, repeated codes and bad
      GST rates, each with its row, under Errors.
- [x] A new category, a price that doubles or halves, a changed food type and a
      renamed size are under Warnings, and the dish is imported.
- [x] Error rows are never imported.
- [x] 501 rows are refused with `import.too_many_rows`.
- [x] A good upload creates and updates the right counts in one transaction,
      with one event and one audit row; a failure halfway leaves the menu as it
      was.
- [x] A menu changed between check and apply gives 409 `import.stale`.
- [x] A menu over 500 rows downloads as parts that each upload on their own.
- [x] An untouched template changes nothing, and so does an untouched export of
      up to 500 rows.
- [x] A branch manager cannot change another branch's prices.
- [x] The sample menu puts 48 dishes into an empty menu, and is refused with
      `menu.not_empty` when there is a dish.
- [x] Export opens in Excel with items, variants, add-ons and prices (checked
      by hand in Excel; the tests read the file back with the library).

## Open questions

- **The Excel library:** settled, exceljs (decision 109).
- **Sample menus:** settled, one South Indian menu of 48 dishes (decision 174).
- **Unknown category in the sheet:** settled, it is made (decision 113).
