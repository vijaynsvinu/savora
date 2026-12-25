# Menu import and export (Excel)

| Key        | Value                                                                                                                      |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| Module     | Menu (feature plan, Module 2, item 11); first-run setup's menu step                                                        |
| Build plan | 2.6 `feature/menu-export`, 2.6b `feature/menu-import`, 2.6c `feature/menu-sample`                                          |
| Screens    | Import and export cards in `menu-combo-editor`, Import from Excel and Export on `menu-items`, setup step in `common-setup` |
| Depends on | [Menu items](menu-items-and-categories.md), [Add-ons and prices](menu-addons-and-prices.md)                                |
| Status     | Export, template (2.6) and import (2.6b) built. Sample menus (2.6c) are not built                                          |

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
  x1["Export"] --> x3["Tick: sizes and add-ons, branch prices, other languages"]
  x3 --> x2(["App: Downloads menu.xlsx with those parts and the combos"])
```

1. Menu, **Import from Excel**.
2. **Download** the template (it holds the current menu, so it also works for
   bulk price changes).
3. Upload the filled sheet. The app checks it and shows counts, the categories
   it will make, and each problem by sheet and row: "Row 14, Paneer 65: the price
   is empty."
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
  participant XL as lib/excel (exceljs)
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Counters and captain phones
  P->>UI: Uploads menu-december.xlsx
  UI->>API: POST /menu/import/check (the file as the body)
  API->>SVC: checkImport(staff, file)
  SVC->>XL: Read rows
  SVC->>DB: Read the menu, categories, stations, tax rates, branches
  SVC->>SVC: Match each row by code: new, update, unchanged or problem
  SVC->>SVC: Keep the sheet in memory for 30 minutes (importId)
  SVC-->>UI: IImportCheck (counts, problems by row, importId)
  P->>UI: Skip the 2 rows, Import 62 items
  UI->>API: POST /menu/import/:importId/apply (skipProblems true)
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
  UI->>API: GET /menu/export?variants&prices&translations (or /menu/import/template)
  API->>SVC: exportMenu(staff, ticks) or buildImportTemplate(staff)
  SVC->>DB: One transaction: categories, dishes, sizes, prices, add-ons, combos
  SVC->>XL: writeWorkbook(sheets)
  API-->>UI: menu.xlsx or menu-template.xlsx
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

**What the file may hold.** The uploaded file is never opened by the Excel
library as it is. The server unpacks only the parts it reads (the workbook,
the sheets, their text and number formats), up to 60 MB and 500 such parts, and
hands the library a clean copy of those. A merged cell reads as its first
cell does (up to 20,000 merged ranges a sheet), and text longer than the
32,767 characters Excel allows is not read. Validations, column
settings, links, pictures and named ranges are passed over, so a range that
claims millions of cells costs nothing.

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
The check lists them first.

**Problems.** A problem on any of a dish's rows leaves the whole dish out. Each
has the sheet, the row, a code (`IMPORT_PROBLEMS` in `packages/shared`) and
plain words.

## API

| Method | Path                           | Permission    | Body                                                   | Answer          |
| ------ | ------------------------------ | ------------- | ------------------------------------------------------ | --------------- |
| GET    | `/menu/export`                 | `menu.view`   | query: `variants`, `prices` (on), `translations` (off) | Excel file      |
| GET    | `/menu/import/template`        | `menu.manage` | none                                                   | Excel file      |
| POST   | `/menu/import/check`           | `menu.manage` | the .xlsx file itself as the body, up to 5 MB          | `IImportCheck`  |
| POST   | `/menu/import/:importId/apply` | `menu.manage` | `{ skipProblems: boolean }`                            | `IImportResult` |
| POST   | `/menu/sample`                 | `menu.manage` | `{ template: 'south_indian' }` (others later)          | `IImportResult` |

```ts
interface IImportCheck {
  importId: string;
  newCount: number;
  updateCount: number;
  unchangedCount: number;
  skippedCount: number; // dishes left out because of a problem
  newCategories: string[]; // paths
  problems: {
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

| Error                    | Status | When                                               |
| ------------------------ | ------ | -------------------------------------------------- |
| `import.not_excel`       | 400    | The body is not an .xlsx file                      |
| `import.missing_columns` | 400    | No Name, Category or Price heading                 |
| `import.too_many_rows`   | 400    | Over 2000 rows of dishes, or 10000 sizes or prices |
| `import.too_big`         | 413    | Over 60 MB unpacked, 500 parts or 20,000 merges    |
| `validation.failed`      | 413    | The file is over 5 MB                              |
| `import.has_problems`    | 409    | Problems, and `skipProblems` is false              |
| `import.stale`           | 409    | The menu changed since the check                   |
| `import.expired`         | 404    | Over 30 minutes, another person, or a newer upload |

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

`menu.manage` to import and for the template, `menu.view` to export. The export
holds every branch's prices, which `menu.view` can already read on a dish.

## Rules and edge cases

- **Rows match by short code:** a known code updates, a new code creates.
  Import never deletes items missing from the sheet.
- **Prices in the sheet are rupees** (like 220 or 220.50) and are turned into
  paise with `parseRupeesToPaise`; anything else is a problem row.
- **GST rate** is written as a percent (5) and matched to a tax rate.
- **All or nothing:** the apply step is one transaction.
- **Big files** over 5 MB or 2000 rows are refused with a plain message. The
  2000 counts every dish on the sheet, those already on the menu too.
- **One waiting sheet a person.** A new upload replaces it, and a restart of the
  server forgets it.
- **Asking to apply twice** gives the first answer again and writes once.
- **A branch manager** changes the prices of their own branch only (decision 94);
  a changed price for another branch is a problem row.
- **Combos** are not imported in V1 (made in the combo editor), but are
  exported.

## Done when

- [x] Template download holds the current menu.
- [x] The template needs `menu.manage` and the export `menu.view`.
- [x] The export's ticks leave out or add their sheets and columns.
- [x] A code like 007 stays text, and a name starting with `=` is not a formula.
- [x] Check finds empty prices, unknown stations, unknown categories (offered
      as new), repeated codes, and bad GST rates, each with its row.
- [x] Apply creates and updates the right counts in one transaction.
- [x] A menu changed between check and apply gives 409 `import.stale`.
- [x] An untouched template or export changes nothing.
- [x] A branch manager cannot change another branch's prices.
- [x] Applying twice writes once.
- [x] Export opens in Excel with items, variants, add-ons and prices (checked
      by hand in Excel; the tests read the file back with the library).

## Open questions

- **The Excel library:** settled, exceljs (decision 109).
- **Sample menus (2.6c):** the prototype's setup screen offers one, a South
  Indian menu of 48 items, so only `south_indian` is planned for V1.
- **Unknown category in the sheet:** settled, it is made (decision 113).
