# Raw materials, units and the stock ledger

| Key        | Value                                                   |
| ---------- | ------------------------------------------------------- |
| Module     | Inventory (feature plan, Module 4, items 1 and 2)       |
| Build plan | 7.1 `feature/inventory-schema`, W5 (screens)            |
| Screens    | Stock `inv-stock`, material editor `inv-material`       |
| Depends on | [Business settings](settings-business-tax-numbering.md) |
| Status     | Not built                                               |

## What it does

Keeps the list of raw materials (rice, chicken, oil) with a category, a base
unit (g, ml or piece), the units they are bought in (a 25 kg bag, a 15 L tin),
a minimum level and an order-up-to level. Stock is a ledger: every change is
a movement row, and the balance per material is a cached total that can be
rebuilt. The Stock screen shows what is in stock, its value, what is low and
what has gone below zero.

## User flow

```mermaid
flowchart TD
  s1[["Stock (inv-stock)"]] --> a1["App: Stock value, running low, below zero, bought today; the materials table"]
  a1 --> d0{"What now?"}
  d0 -->|Filter or search| f1["Category, Low or Below zero, or the search icon"]
  d0 -->|History| h1["App: Every movement: purchase, sale, wastage, count, with who and why"]
  d0 -->|Add material| m1["Name, category, base unit, buying units, minimum, order-up-to, market item"]
  m1 --> d1{"Valid?"}
  d1 -->|No| m2["App: Shows the field and why"]
  m2 --> m1
  d1 -->|Yes| m3["Save"]
  m3 --> a1
  x0["App: Any sale, purchase, wastage or count moves stock"] --> x1{"Goes under its minimum or below zero?"}
  x1 -->|Yes| x2["App: Low stock notification, status turns Low or Below zero"]
  x1 -->|No| x3(["Rows update in place on every device"])
  x2 --> x3
```

1. Stock, **Stock**: four numbers on top (stock value, running low, below
   zero, bought today), filters by category, Low and Below zero, and a search
   icon on the heading row.
2. The table lists each material: in stock, a level bar, minimum, rate,
   value, status and a History button (the movements).
3. **Add material**: name, category, base unit, buying units with how many
   base units each holds, minimum, order-up-to, and "bought at the market".
4. **History** shows every movement (purchase, sale, wastage, count change)
   with who, when and why.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant ANY as Any service that moves stock (purchases, billing, wastage, counts)
  participant POST as lib/stockPosting
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Stock screens, low-stock list, owner phone
  ANY->>POST: postStockMovements(tx, branchId, movements)
  loop Each movement
    POST->>DB: StockMovement (type, signed quantityMilli, unitCostPaise, source, reason, userId)
    POST->>DB: StockBalance: quantity + movement, averageCost updated on purchases
  end
  POST->>POST: Which materials crossed their minimum or went below zero
  POST->>DB: Notification (kind stock) for newly low materials
  POST-->>ANY: Changed balances
  ANY-)RT: After commit: stock.changed (changed balances)
  RT-)O: Rows, value and low counts update in place
```

Saving a material (`POST` or `PUT /materials`) is a plain change with an audit
row and a `stock.changed` event for that material.

## API

| Method | Path                                       | Permission         | Body                     | Answer                  |
| ------ | ------------------------------------------ | ------------------ | ------------------------ | ----------------------- |
| GET    | `/stock?category=&status=&q=`              | `inventory.view`   | none                     | `IStockView`            |
| GET    | `/materials/:materialId`                   | `inventory.view`   | none                     | `IMaterial`             |
| POST   | `/materials`                               | `inventory.manage` | `saveMaterialBodySchema` | `201 IMaterial`         |
| PUT    | `/materials/:materialId`                   | `inventory.manage` | `saveMaterialBodySchema` | `IMaterial`             |
| DELETE | `/materials/:materialId`                   | `inventory.manage` | none                     | `204`                   |
| GET    | `/materials/:materialId/movements?cursor=` | `inventory.view`   | none                     | `IStockMovementPage`    |
| POST   | `/stock/rebuild`                           | `inventory.manage` | none                     | `{ materials: number }` |

```ts
saveMaterialBodySchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(60),
  category: z.string().trim().min(1).max(30),
  baseUnit: z.enum(['g', 'ml', 'piece']),
  minStockMilli: z.number().int().min(0).max(MAX_QUANTITY_MILLI), // thousandths of the base unit
  orderUpToMilli: z.number().int().min(0).max(MAX_QUANTITY_MILLI),
  isMarketItem: z.boolean(),
  units: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().min(1).max(30),
      baseUnitsMilli: z.number().int().positive().max(MAX_QUANTITY_MILLI),
    }),
  ),
});

interface IStockRow {
  materialId: string;
  name: string;
  category: string;
  baseUnit: 'g' | 'ml' | 'piece';
  quantityMilli: number;
  minStockMilli: number;
  averageCostPaise: number; // per base unit
  valuePaise: number;
  status: 'ok' | 'low' | 'below_zero';
}
```

## Data

| Table                       | Reads or writes | What changes                                 |
| --------------------------- | --------------- | -------------------------------------------- |
| RawMaterial, MaterialUnit   | writes          | Materials and their buying units             |
| StockMovement               | writes          | One row per change, never updated or deleted |
| StockBalance                | writes          | Cached quantity and average cost per branch  |
| Notification                | writes          | Low stock alerts                             |
| AuditLog, Event, SyncOutbox | writes          | One each                                     |

## Live events

| Event                 | Sent when                            | Screens that update                                     |
| --------------------- | ------------------------------------ | ------------------------------------------------------- |
| `stock.changed` (new) | Any movement, or a material is saved | Stock, low-stock list, reorder, owner today (low stock) |

## Permissions

`inventory.view` to see, `inventory.manage` to change materials.

## Rules and edge cases

- **Quantities are thousandths of the base unit** (2.5 kg rice in grams is
  2,500,000; 2.5 g is 2,500). Units convert with `baseUnitsMilli`.
- **The ledger is the truth:** `StockBalance` can be rebuilt from movements at
  any time (`/stock/rebuild`), and a test proves the rebuild matches.
- **Below zero is allowed and flagged,** so billing is never blocked.
- **Average cost** is a weighted average updated on each purchase; sales and
  wastage use the current average.
- **Removing a material** used in a recipe is refused (409
  `material.in_recipe`).
- **Value** is quantity times average cost, rounded to paise by the shared
  helpers.

## Done when

- [ ] Material, units and levels save and validate (positive unit sizes).
- [ ] A movement updates the balance and a rebuild gives the same balance.
- [ ] Average cost follows weighted average on purchases.
- [ ] Low and below zero statuses are right and raise one notification when a
      material first goes low.
- [ ] A material in a recipe can't be removed.
- [ ] `stock.changed` updates another device's Stock screen.

## Open questions

- **Material categories:** free text (this spec) or a fixed list (Grains,
  Meat, Dairy, Vegetables, Others in the prototype)?
- **Raw materials are business-wide or per branch?** RawMaterial has no
  `branchId`; balances are per branch. This spec keeps materials shared.
