# Low stock, reorder and dish costing

| Key        | Value                                                                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Inventory (feature plan, Module 4, items 8 and 9)                                                                                                         |
| Build plan | 7.5 `feature/low-stock-costing`, W5 and M3 (screens)                                                                                                      |
| Screens    | Reorder and costing `inv-reorder`, phone low stock `inv-ph-low`                                                                                           |
| Depends on | [Materials and stock](inventory-materials-and-stock.md), [Recipes](inventory-recipes-and-deduction.md), [Purchases](inventory-purchases-and-suppliers.md) |
| Status     | Not built                                                                                                                                                 |

## What it does

Lists materials at or under their minimum, grouped by supplier, with how much
to order to get back to the order-up-to level. Fixed suppliers' lists become
purchase orders; market items go on the phone's shopping list to tick off.
Dish costing shows what each dish costs to make (from its recipe and average
costs), its price and its margin.

## User flow

```mermaid
flowchart TD
  s1[["Reorder and costing (inv-reorder)"]] --> a1["App: Running low, grouped by usual supplier, quantity to order"]
  a1 --> d1{"Market item?"}
  d1 -->|Yes| m1["App: Goes on the phone's Low stock list"]
  m1 --> m2(["Buyer ticks what was bought"])
  d1 -->|No| p1["Make a purchase order for that supplier"]
  p1 --> p2(["Share or print it"])
  s1 --> c1["Dish costing"]
  c1 --> c2["App: Cost, price, margin and food cost percent for each dish"]
  c2 --> d2{"Dish without a recipe?"}
  d2 -->|Yes| c3(["App: Marked no recipe"])
  d2 -->|No| c4(["Highest food cost first"])
```

1. Stock, **Reorder and costing**. "Running low" groups materials by usual
   supplier, each with what is left, the minimum and the quantity to order.
2. Make a **purchase order** for a supplier from its group, and share or print
   it.
3. Market items (tomato) go on the phone's **Low stock** list, where the buyer
   ticks what was bought.
4. **Dish costing** lists each dish (and variant) with cost, price, margin
   and food cost percent, highest food cost first.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Manager
  participant UI as Reorder and costing (inv-reorder)
  participant API as GET /api/v1/stock/low and /costing
  participant SVC as reorder.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  UI->>API: GET /stock/low
  API->>SVC: listLowStock(staff)
  SVC->>DB: StockBalance under minStock, each material's last supplier and rate
  SVC->>SVC: Order quantity = orderUpTo - quantity, rounded up to the buying unit
  SVC-->>UI: ILowStockGroup[] by supplier, market items apart
  UI->>API: GET /costing
  API->>SVC: listDishCosts(staff)
  SVC->>DB: Variants with RecipeLines and average costs, prices
  SVC-->>UI: IDishCost[]
  RT-)UI: stock.changed, menu.changed
  UI->>UI: Recalculate the changed rows
```

## API

| Method | Path                   | Permission       | Body | Answer             |
| ------ | ---------------------- | ---------------- | ---- | ------------------ |
| GET    | `/stock/low`           | `inventory.view` | none | `ILowStockGroup[]` |
| GET    | `/costing?categoryId=` | `inventory.view` | none | `IDishCost[]`      |

```ts
interface ILowStockGroup {
  supplier: { id: string; name: string; isMarket: boolean } | null;
  items: {
    materialId: string;
    name: string;
    quantityMilli: number;
    minStockMilli: number;
    orderQuantityMilli: number;
    orderInUnit: { unitName: string; count: number } | null; // "2 bags"
    lastRatePaise: number | null;
    estimatePaise: number | null;
  }[];
}

interface IDishCost {
  variantId: string;
  name: string;
  costPaise: number;
  pricePaise: number;
  marginPaise: number;
  foodCostBp: number; // cost / price, in basis points
  hasRecipe: boolean;
}
```

## Data

| Table                                   | Reads or writes | What changes           |
| --------------------------------------- | --------------- | ---------------------- |
| StockBalance, RawMaterial, MaterialUnit | reads           | Levels and units       |
| PurchaseLine, Supplier                  | reads           | Last supplier and rate |
| RecipeLine, ItemVariant                 | reads           | Costing                |

## Live events

Listens to `stock.changed` and `menu.changed`; sends none.

## Permissions

`inventory.view`.

## Rules and edge cases

- **Usual supplier** = the supplier of the material's last purchase; market
  items (`isMarketItem`) always go to the market list.
- **Order quantity** rounds up to whole buying units when the material has
  one ("2 bags (50 kg)").
- **Food cost percent** is in basis points; a dish with price 0 shows no
  percent.
- **Below zero** materials are on the list too, marked.

## Done when

- [ ] The low list holds only materials at or under minimum, grouped by last
      supplier, market items apart.
- [ ] Order quantities fill up to order-up-to, rounded up to buying units.
- [ ] Costing equals recipe quantities times average costs, with margin and
      food cost percent.

## Open questions

- **Purchase orders:** the prototype shows numbered purchase orders
  (PO-0042) and a "Purchase orders" list, but the data model has no purchase
  order table. Add `PurchaseOrder` and `PurchaseOrderLine` (with a status and
  a number series), or is a purchase order only a printed or shared list?
- **Ticking the phone's low-stock list:** does a tick save anything (a market
  buy), or is it only a shopping list on the phone?
