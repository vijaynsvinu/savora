# Search and commands (Ctrl K) and list search

| Key        | Value                                                                                     |
| ---------- | ----------------------------------------------------------------------------------------- |
| Module     | Everyday screens (feature plan, item 6); decisions.md rule 1                              |
| Build plan | 4.11 `feature/search` (the route), W1 (command search), W0 (the list heading search part) |
| Screens    | Search and commands `common-search`; the search icon on every long list's heading row     |
| Depends on | Every module's list routes                                                                |
| Status     | Not built                                                                                 |

## What it does

Two kinds of search, and no search box in the top bar:

- **Ctrl K** on any screen opens a command box that jumps to any screen or
  record: type "paneer", "18342" or "Ravi" and press Enter.
- **List search:** every long list has a search icon at the right end of its
  own heading row. It opens to the list's full width and filters only that
  list, showing how many match. Billing keeps its dish search box.

## User flow

```mermaid
flowchart TD
  k0["Press Ctrl K on any screen"] --> k1["App: Command box opens with recent screens"]
  k1 --> k2["Type paneer, 18342 or Ravi"]
  k2 --> k3["App: Groups results: screens, dishes, bills, staff, tables, materials"]
  k3 --> d1{"Results?"}
  d1 -->|None| k4["App: A friendly line, try another word"]
  d1 -->|Yes| k5["Arrow keys and Enter, or tap"]
  k5 --> k6(["Opens that screen or record"])
  l0[["A long list's heading row"]] --> l1["Tap the search icon"]
  l1 --> l2["App: The row turns into a search box the full width of the list"]
  l2 --> l3["Type: App filters only this list, shows how many match"]
  l3 --> d2{"Enter or Esc?"}
  d2 -->|Enter| l4(["Opens the first match"])
  d2 -->|Esc or the cross| l5(["Full list again"])
```

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Anyone
  participant UI as Command box (common-search)
  participant API as GET /api/v1/search?q=
  participant SVC as search.service
  participant DB as SQLite (Prisma)
  P->>UI: Ctrl K, types 18342
  UI->>UI: Screens match on the device (menu of screens the person may open)
  UI->>API: q=18342 (after 200 ms without typing)
  API->>SVC: search(staff, q)
  SVC->>DB: Bills by billSeq (exact, branchId + billSeq index), Customers by phoneLast4 or whole phone, MenuItem by name or code, Staff by name or code, DiningTable by label, RawMaterial by name, only what the person may see
  SVC-->>UI: ISearchResults (up to 5 per group, newest first, with a More link when there are more)
  P->>UI: Enter
  UI->>UI: Opens the bill
```

List search filters on the device when the whole list is loaded, and sends
`q` to the list's own route when the list is paged (bills, expenses,
activity).

## API

| Method | Path         | Permission | Body | Answer           |
| ------ | ------------ | ---------- | ---- | ---------------- |
| GET    | `/search?q=` | signed in  | none | `ISearchResults` |

```ts
interface ISearchResults {
  groups: {
    kind: 'bill' | 'dish' | 'staff' | 'table' | 'material' | 'customer';
    items: { id: string; title: string; subtitle: string; link: string }[];
  }[];
}
```

## Data

Reads Bill, MenuItem, Staff, DiningTable, RawMaterial and Customer of the
branch. Writes nothing.

## Live events

None.

## Permissions

Results are only from areas the person's permissions allow (no staff results
for a cook without `staff.view`).

## Rules and edge cases

- **No search in the top bar** (decisions.md rule 1, round 4): Ctrl K still
  works, but there is no box or icon in the header.
- **List search** matches what that list shows, case and accents ignored;
  "No one matches" with a way to clear.
- **Phone numbers:** spaces, `+91` and a leading 0 are dropped first. Then 4
  digits match the last 4 (`phoneLast4`) and 10 digits match the whole phone,
  both exact. Digits alone always look up the bill too (below), so 5 to 9
  digits still show any matching bill, with the line "To find a customer, type
  the last 4 digits or the whole number" under the bill results. Results show
  only the last 4.
- **Speed:** results in under 300 ms on the mini PC across the records window (this financial year and the 7 before).
- **Only indexed matches** (decision 132): a bill is found by its counting
  number (`billSeq`) when only digits are typed, an exact match through the
  `branchId, billSeq` index, or by its full number when a full number is typed,
  an exact match through the unique `branchId, financialYear, billNo` key for
  each GST year still live; every hit in
  the records window (this financial year and the 7 before) is listed with its date and full number, newest first (5 shown,
  then More); years kept for the GST limit are included. A customer by the
  last 4 digits of the phone (`phoneLast4`) or the whole phone; names in the
  small tables (dishes, staff, tables, materials) as they are. No starts-with
  or middle match on bill or phone numbers, since SQLite would read every row
  for it.

## Done when

- [ ] Ctrl K finds screens, bills by number, dishes by name or code, staff by
      name or staff ID and tables by label.
- [ ] Results leave out areas the person may not see.
- [ ] List search filters only its list, shows the count, Enter opens the
      first match and Esc clears.

## Open questions

- **Phones:** there is no Ctrl K on a phone and no search in the top bar. Do
  phones get command search at all, or only list search?
- **The prototype's search screen** still says "or tap the search bar at the
  top", which round 4 removed. This spec follows round 4.
