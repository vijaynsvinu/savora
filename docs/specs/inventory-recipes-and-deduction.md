# Recipes and stock deduction on every bill

| Key        | Value                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Inventory (feature plan, Module 4, item 3); Menu item 7                                                                            |
| Build plan | 7.3 `feature/recipes-and-deduction`                                                                                                |
| Screens    | Recipe card in the item editor `menu-editor`                                                                                       |
| Depends on | [Materials and stock](inventory-materials-and-stock.md), [Menu items](menu-items-and-categories.md), [Payment](billing-payment.md) |
| Status     | Not built                                                                                                                          |

## What it does

Each dish variant (and each add-on) has a recipe: the raw materials it uses
and how much. When a bill is issued, the stock of every material used is
deducted automatically. If the bill is cancelled, the stock goes back; dishes
already cooked for a cancelled order go to wastage. Stock may go below zero
and is flagged, so billing is never blocked.

## User flow

```mermaid
flowchart TD
  s1[["Item editor, Recipe (menu-editor)"]] --> a1["For each variant: add materials and quantities"]
  a1 --> a2["App: Shows the dish cost from average costs"]
  a2 --> a3["Save"]
  a3 --> b0["Later: a bill is paid"]
  b0 --> d1{"Dish has a recipe?"}
  d1 -->|No| b1["App: No deduction, marked no recipe in costing"]
  d1 -->|Yes| b2["App: Deducts each material: recipe times quantity, with add-ons and combo parts"]
  b2 --> d2{"Stock goes below zero?"}
  d2 -->|Yes| b3["App: Allowed and flagged, the bill is never blocked"]
  d2 -->|No| b4(["Stock updates on every device"])
  b3 --> b4
  c0["A bill is cancelled"] --> c1["App: Stock put back; dishes already cooked go to wastage"]
```

1. In the item editor, **Recipe**: for each variant, add materials and
   quantities (Seeraga samba rice 200 g, chicken 250 g). The card shows the
   cost of the dish from the current average costs.
2. Save. From the next bill on, every sale of the dish deducts those
   quantities.
3. Nothing else for the cashier to do: the deduction happens in the payment.

## Data flow

### Save a recipe

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Item editor, Recipe (menu-editor)
  participant API as PUT /api/v1/variants/:variantId/recipe
  participant SVC as recipes.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  P->>UI: Rice 200 g, chicken 250 g, Save
  UI->>API: saveRecipeBodySchema (lines)
  API->>SVC: saveRecipe(staff, variantId, body)
  SVC->>DB: Transaction: replace RecipeLine rows, AuditLog, Event
  SVC-->>UI: 200 IRecipe with costPaise
  SVC-)RT: After commit: menu.changed (costing)
```

### Deduct on a bill

```mermaid
sequenceDiagram
  autonumber
  participant BILL as bills.service (inside the payment transaction)
  participant SVC as recipes.service
  participant POST as lib/stockPosting
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Stock screens, owner phone
  BILL->>SVC: deductForBill(tx, bill)
  SVC->>DB: RecipeLines of each line's variant, add-ons and combo parts
  SVC->>SVC: Material quantity = recipe quantity times the dish quantity, summed per material
  SVC->>POST: postStockMovements (type sale, source bill, negative quantities)
  POST->>DB: StockMovement, StockBalance (may go below zero)
  SVC-->>BILL: Done
  BILL-)RT: After commit: stock.changed
  RT-)O: Stock and low-stock lists update
```

A cancel (see [Bill changes](billing-bill-changes.md)) posts the opposite
`sale` movements, and `wastage` movements for dishes already cooked.

## API

| Method | Path                          | Permission    | Body                   | Answer    |
| ------ | ----------------------------- | ------------- | ---------------------- | --------- |
| GET    | `/variants/:variantId/recipe` | `menu.view`   | none                   | `IRecipe` |
| PUT    | `/variants/:variantId/recipe` | `menu.manage` | `saveRecipeBodySchema` | `IRecipe` |
| GET    | `/addons/:addonId/recipe`     | `menu.view`   | none                   | `IRecipe` |
| PUT    | `/addons/:addonId/recipe`     | `menu.manage` | `saveRecipeBodySchema` | `IRecipe` |

```ts
saveRecipeBodySchema = z.object({
  lines: z.array(
    z.object({
      materialId: z.uuid(),
      baseQuantityMilli: z.number().int().positive().max(MAX_QUANTITY_MILLI),
    }),
  ),
});

interface IRecipe {
  lines: {
    materialId: string;
    name: string;
    baseUnit: string;
    baseQuantityMilli: number;
    costPaise: number;
  }[];
  costPaise: number; // at current average costs
}
```

## Data

| Table                                      | Reads or writes | What changes                                     |
| ------------------------------------------ | --------------- | ------------------------------------------------ |
| RecipeLine                                 | writes          | Recipe of a variant or an add-on                 |
| StockMovement, StockBalance                | writes          | `sale` on bill, reversal and `wastage` on cancel |
| OrderLine, OrderLineAddon, OrderLineChoice | reads           | What was sold                                    |
| AuditLog, Event, SyncOutbox                | writes          | One each                                         |

## Live events

| Event                 | Sent when                          | Screens that update           |
| --------------------- | ---------------------------------- | ----------------------------- |
| `menu.changed` (new)  | A recipe is saved                  | Item editor, costing          |
| `stock.changed` (new) | A bill deducts or a cancel returns | Stock, low stock, owner today |

## Permissions

`menu.manage` to change recipes. Deduction needs no permission (it runs in
the payment).

## Rules and edge cases

- **When:** stock is deducted when the bill is issued (at payment), in the
  same transaction, as the data model says. Not at KOT time.
- **Combos:** each fixed part and each picked option deducts its own recipe.
- **Add-ons** deduct their own recipe, times their quantity, times the dish
  quantity.
- **No recipe** means no deduction (and a "no recipe" mark in costing).
- **Below zero** is allowed and flagged, never blocking the bill.
- **Recipe changes** apply to bills issued after the save; past movements are
  never changed.
- **Cost of a sale** uses the material's average cost at that moment, saved on
  the movement, so food cost reports don't change later.

## Done when

- [ ] A recipe saves and shows its cost from average costs.
- [ ] Paying a bill posts one `sale` movement per material with the summed
      quantity, including add-ons and combo parts.
- [ ] Stock may go below zero and the bill still saves.
- [ ] Cancelling a bill posts exact opposite movements; cooked dishes become
      wastage.
- [ ] A failure in posting rolls back the whole payment.

## Open questions

- **Which dishes count as "already cooked"** on a cancel: KOT lane cooking or
  ready (this spec), or only ready?
- **Recipe per variant:** does a variant without its own recipe use the
  item's "Regular" recipe? This spec says no recipe means no deduction.
