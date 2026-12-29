# Menu items, categories and the billing catalogue

| Key        | Value                                                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- |
| Module     | Menu (feature plan, Module 2, items 1, 2, 3, 6, 8)                                                                      |
| Build plan | 2.1 `feature/menu-schema`, 2.2 `feature/menu-items-api`, W2 (screens)                                                   |
| Screens    | Menu items `menu-items`, item editor `menu-editor`, phone `menu-phone`                                                  |
| Depends on | [Business and tax settings](settings-business-tax-numbering.md) (tax rates), [Stations](everyday-printing.md)           |
| Status     | Built: tables (2.1) and the routes, translations and catalogue (2.2). Photos built in 2.2b. Base prices only until 2.3. |

## What it does

The owner keeps one menu for the business: nested categories, and items with
a short code, GST rate, veg or non-veg mark, photo, description, kitchen
station, at least one variant (sizes like Half and Full, or "Regular") and
names in all 9 languages. Billing and captain phones read the menu as one
"catalogue" made for their branch and order type, and update the moment the
menu changes.

## User flow

```mermaid
flowchart TD
  s1[["Menu, Items (menu-items)"]] --> d0{"What now?"}
  d0 -->|Categories| c1["Add, rename or drag categories into order"]
  c1 --> c2{"Removing a category with items?"}
  c2 -->|Yes| c3["App: Refused, move the items first"]
  c2 -->|No| sv
  d0 -->|New item or Edit| e1[["Item editor (menu-editor)"]]
  e1 --> e2["Basics: photo, name, code, category, station, food type, GST rate, description"]
  e2 --> e3["Variants: at least one, one shown first"]
  e3 --> e4["Translations: names in the 9 languages"]
  e4 --> d1{"Valid? (code not taken, a variant, a station, a tax rate)"}
  d1 -->|No| e5["App: Shows the field and why"]
  e5 --> e2
  d1 -->|Yes| sv["Save"]
  sv --> e6["App: Billing tiles and captain phones change at once"]
  e6 --> e7(["Open bills keep their old prices"])
```

1. Menu, **Items**. Categories on the left (drag to reorder, add a
   category); items in a table with photo, code, name, price, GST, station
   and an Available switch. Filter by station; search with the icon on the
   heading row.
2. **New item** (or Edit) opens the item editor with main cards on the left
   (Basics, Variants, Add-on groups) and side cards on the right (Prices by
   branch, Availability, Recipe, Translations).
3. Basics: photo, name, short code, category, kitchen station, food type
   (veg, non-veg, egg), GST rate, description.
4. Variants: at least one; one is "shown first" on the billing tile.
5. Translations: the name (and description) in each of the 9 languages.
6. **Save item.** Billing tiles change on every device at once.

Add-ons and prices are in [Add-ons and prices](menu-addons-and-prices.md),
availability in [Sold out](menu-availability.md), recipes in
[Recipes](inventory-recipes-and-deduction.md).

## Data flow

### Save an item

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Item editor (menu-editor)
  participant API as PUT /api/v1/menu-items/:itemId
  participant SVC as menu.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Counters, captain phones, menu screens
  P->>UI: Changes the Full price to 240, adds a Tamil name, Save item
  UI->>API: saveMenuItemBodySchema (whole item with variants and translations)
  API->>SVC: saveMenuItem(staff, itemId, body)
  SVC->>DB: Read the item, its variants, code uniqueness, category, station, tax rate
  alt Code already used by another item
    SVC-->>UI: 409 menu.code_taken
  else No variant
    SVC-->>UI: 400 validation.failed
  end
  SVC->>DB: Transaction: MenuItem, ItemVariant (create, update, soft-delete), Translation rows, AuditLog, Event
  SVC-->>UI: 200 IMenuItemDetail
  SVC-)RT: After commit: menu.changed (item id and the new tile)
  RT-)O: The tile and price change, open bills keep their old prices
```

### Load the catalogue for billing

```mermaid
sequenceDiagram
  autonumber
  participant UI as Counter (f-bill) or captain phone
  participant API as GET /api/v1/menu/catalogue?orderType=&lang=
  participant SVC as catalogue.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  UI->>API: On open, and when the order type changes
  API->>SVC: getCatalogue(staff, query)
  SVC->>DB: Categories, items, variants, add-on groups, combos, PriceOverride, BranchItem, Translation
  SVC-->>UI: IMenuCatalogue (prices for this branch and order type, sold out marks)
  RT-)UI: menu.changed, dish.availability
  UI->>UI: Update the one tile in place
```

## API

| Method | Path                                    | Permission    | Body                          | Answer                |
| ------ | --------------------------------------- | ------------- | ----------------------------- | --------------------- |
| GET    | `/menu/catalogue?orderType=&lang=`      | `menu.view`   | none                          | `IMenuCatalogue`      |
| GET    | `/categories`                           | `menu.manage` | none                          | `ICategory[]`         |
| POST   | `/categories`                           | `menu.manage` | `saveCategoryBodySchema`      | `201 ICategory`       |
| PUT    | `/categories/:categoryId`               | `menu.manage` | `saveCategoryBodySchema`      | `ICategory`           |
| PUT    | `/category-order`                       | `menu.manage` | `reorderCategoriesBodySchema` | `ICategory[]`         |
| DELETE | `/categories/:categoryId`               | `menu.manage` | none                          | `204`                 |
| GET    | `/menu-items?categoryId=&stationId=&q=` | `menu.manage` | none                          | `IMenuItemRow[]`      |
| GET    | `/menu-items/:itemId`                   | `menu.manage` | none                          | `IMenuItemDetail`     |
| POST   | `/menu-items`                           | `menu.manage` | `saveMenuItemBodySchema`      | `201 IMenuItemDetail` |
| PUT    | `/menu-items/:itemId`                   | `menu.manage` | `saveMenuItemBodySchema`      | `IMenuItemDetail`     |
| DELETE | `/menu-items/:itemId`                   | `menu.manage` | none                          | `204`                 |
| POST   | `/menu-items/:itemId/photo`             | `menu.manage` | the picture itself (raw body) | `{ photoUrl }`        |
| DELETE | `/menu-items/:itemId/photo`             | `menu.manage` | none                          | `204`                 |

```ts
saveMenuItemBodySchema = z.object({
  id: z.uuid(), // made on the device for a new item
  categoryId: z.uuid(),
  code: z.string().trim().min(1).max(8), // short code, unique in the business
  name: z.string().trim().min(1).max(80), // English, the default
  description: z.string().max(300).optional(),
  foodType: z.enum(['veg', 'non_veg', 'egg']),
  taxRateId: z.uuid(),
  stationId: z.uuid(),
  serving: servingSchema, // when it can be ordered, see menu-availability.md
  variants: z
    .array(
      z.object({
        id: z.uuid(),
        name: z.string().min(1).max(30),
        pricePaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE),
        isDefault: z.boolean(),
      }),
    )
    .min(1),
  translations: z.array(
    z.object({
      language: languageSchema,
      field: z.enum(['name', 'description']),
      value: z.string().max(300),
    }),
  ),
});

interface IMenuCatalogue {
  orderType: TOrderType;
  language: string;
  categories: {
    id: string;
    name: string;
    parentId: string | null;
    colour: string | null;
    sortOrder: number;
  }[];
  items: {
    id: string;
    code: string;
    name: string; // in the asked language, English if missing
    categoryId: string;
    foodType: 'veg' | 'non_veg' | 'egg';
    photoUrl: string | null;
    isCombo: boolean;
    serving: TServing;
    isAvailable: boolean;
    unavailableUntil: string | null;
    quickKey: number | null; // 1 to 0, the best sellers
    variants: {
      id: string;
      name: string;
      pricePaise: number;
      isDefault: boolean;
    }[];
    addonGroupIds: string[];
  }[];
  addonGroups: IAddonGroup[]; // see the add-ons spec
  combos: ICatalogueCombo[]; // see the combos spec
  version: number; // the last menu event seq it includes
}
```

### What 2.2 built, and how it differs from the plan above

- The schemas are in `packages/shared/src/menu.ts`. The nine languages are `MENU_LANGUAGES` (decision 74).
- **POST with an id that exists** answers 409 `request.conflict`. **PUT** takes the id from the path (decision 77).
- `PUT /category-order` takes `{ parentId, ids }`: all the live categories under that parent, in the new order, or it answers 409.
- A category can sit at most **3 levels deep**, and cannot move inside itself (400 `menu.category_cycle`).
- The catalogue gives **base prices** and every dish as available until 2.3 (prices by order type and branch) and 2.4 (sold out). `quickKey` is `null`, `addonGroups` and `combos` are empty until those features.
- `version` is the number of the last `menu.changed` event of the branch (0 if none).
- A removed GST rate is refused while a live dish uses it (409 `tax_rate.in_use`, in the business save).

| Code                      | Status | When                                                                      |
| ------------------------- | ------ | ------------------------------------------------------------------------- |
| `menu.code_taken`         | 409    | Another live dish has the short code (any letter case)                    |
| `menu.category_not_empty` | 409    | The category still has dishes or sub-categories (`{ items, categories }`) |
| `menu.category_cycle`     | 400    | The move puts a category inside itself, or deeper than 3 levels           |
| `menu.unknown_reference`  | 400    | The category, parent, GST rate or station does not exist (`{ field }`)    |
| `tax_rate.in_use`         | 409    | A GST rate that live dishes use was removed (`{ items }`)                 |

Since 2.5 the dish list leaves combos out, and the dish calls refuse to change
or remove a combo, or to remove a dish or size a combo uses (see the
[combos spec](menu-combos.md)).

## Data

| Table                       | Reads or writes | What changes                                     |
| --------------------------- | --------------- | ------------------------------------------------ |
| Category                    | writes          | Created, renamed, moved, reordered, soft-deleted |
| MenuItem, ItemVariant       | writes          | Created, changed, soft-deleted                   |
| Translation                 | writes          | One row per language and field                   |
| TaxRate, Station            | reads           | Checked on save                                  |
| PriceOverride, BranchItem   | reads           | For the catalogue                                |
| AuditLog, Event, SyncOutbox | writes          | One each                                         |

## Live events

| Event                | Sent when                                                                                    | Screens that update                                        |
| -------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `menu.changed` (new) | A category or item is saved, moved or removed. Payload `{ kind: 'category' \| 'item', ids }` | Billing tiles, captain phones, menu screens, sold out list |

## Permissions

`menu.view` to see the billing catalogue (`/menu/catalogue`) and what is sold
out (`/menu/availability`); `menu.manage` to change the menu and to read the
editor's lists (`/categories`, `/menu-items`, `/menu-items/:itemId`), which hold
every branch's prices, hidden lists, codes and translations that billing,
captains and the kitchen don't use (security review, 29 Dec 2026).

## Rules and edge cases

- **The catalogue is cached** in memory, one copy per branch, order type and
  language (decision 131). Saving a `menu.changed` or `dish.availability`
  event drops that branch's copies once the change is committed. Nothing in the
  catalogue comes from a tax rate or a setting, so those leave it alone; a
  change that adds one must drop the copy too. A copy also ends when its first
  sold-out dish is due back. Devices that ask while it is being built share
  that build, so many reloading at once cost one.
- **Every item has at least one variant;** an item with no sizes has one named
  "Regular", so prices, recipes and bill lines always point to a variant.
- **Short codes are unique** across the business (case does not matter), so
  "CB" always finds one dish.
- **Removing** is a soft delete. An item on an open bill can be removed; the
  bill keeps its snapshot. A category with items can't be removed (409).
- **Prices are paise** and never negative.
- **Translations:** a missing language falls back to English on every screen
  and print.
- **Quick keys 1 to 0** are the ten best sellers of the last 7 days in this
  branch (this spec's proposal), worked out when the catalogue loads.
- **Photos** (2.2b): the picture is the request body, sent with its own
  Content-Type (`image/*`, or `application/octet-stream`), up to 8 MB and 50
  megapixels. The server reads the real content (a cut-off picture, an SVG or a
  GIF is refused with 400 `menu.photo_invalid`), turns it the right way up,
  makes it fit inside 800 x 800 px (never bigger), drops the camera data and
  saves it as WebP in `MEDIA_DIR` (Docker: `/data/media`, so backups include
  it). Every upload gets a new file name and the old file is removed. `DELETE`
  takes the photo off. Files are served under `/media`. Removing a dish keeps
  its file.
- **Catalogue size:** one call returns the whole menu (a restaurant menu is a
  few hundred items), so billing search is instant on the device.

## Done when

- [x] An item without a variant, a repeated code, or a missing station or tax
      rate is refused.
- [x] Saving changes variants, translations and basics in one transaction
      with one audit row.
- [ ] The catalogue gives the parcel price for parcel orders and the branch
      price where one is set. (Waits for 2.3; 2.2 gives base prices.)
- [x] A missing translation falls back to English.
- [ ] An item on an open bill can be removed and the bill keeps its line. (Waits for billing; removing is a soft delete and the size rows stay.)
- [x] `menu.changed` is sent with the ids (the screen that listens comes with the menu screens).
- [x] A translation for an unknown language or field is refused. The owner is always the one being saved, so it cannot point elsewhere.

## Open questions

- **Quick keys:** decided in decision 73 (worked out by the app). Built later.
- **Favourites** (feature plan item 3, "favourites" in fast item entry): set
  by the owner, or per cashier? No table holds them yet.
- **Category icon or colour:** the data model has `colour` only; the plan says
  "an icon or colour".
