# Add-ons, prices by order type and branch overrides

| Key        | Value                                                                                  |
| ---------- | -------------------------------------------------------------------------------------- |
| Module     | Menu (feature plan, Module 2, items 3, 5 and 9)                                        |
| Build plan | 2.3 `feature/menu-addons-prices`                                                       |
| Screens    | Item editor `menu-editor` (Add-on groups, Prices by branch), dish picker `menu-picker` |
| Depends on | [Menu items](menu-items-and-categories.md)                                             |
| Status     | Built (2.3). The pick check is built and waits for billing to use it.                  |

## What it does

Add-on groups (like "Extras: pick 0 to 3") hold add-ons with their own price
(Extra raita +₹20) and can be offered on many items. A variant can have a
different price for parcel or takeaway, and each branch can set its own price
or hide an item, while the menu stays one shared menu.

## User flow

```mermaid
flowchart TD
  s1[["Item editor (menu-editor)"]] --> d0{"Which card?"}
  d0 -->|Add-on groups| a1["Pick groups or make one: name, pick at least and at most, add-ons with prices"]
  a1 --> d1{"Max below min, or no add-ons?"}
  d1 -->|Yes| a2["App: Shows the problem"]
  d1 -->|No| sv
  d0 -->|Prices by branch| p1["Per variant: normal price, parcel price, price per branch"]
  p1 --> sv
  d0 -->|Hide in a branch| h1["Hide the item in that branch"]
  h1 --> sv["Save"]
  sv --> a3["App: Each branch's catalogue changes at once"]
  a3 --> b1[["At billing: tap a dish with add-ons (menu-picker)"]]
  b1 --> b2["Pick portion and add-ons, the line price adds up"]
  b2 --> d2{"Picks within the group's min and max?"}
  d2 -->|No| b3["App: Add stays disabled"]
  d2 -->|Yes| b4(["Line added with the right price for this branch and order type"])
```

1. In the item editor, **Add-on groups**: pick existing groups or make one
   (name, pick at least and at most, add-ons with prices).
2. **Prices by branch**: a small table per variant with the normal price, a
   parcel price, and a price per branch (empty means "same as normal").
3. **Hide in this branch** on the item takes it off that branch's billing.
4. At billing, tapping a dish with add-ons opens the picker: portion (Half or
   Full), add-ons with + prices, and the line price adds up.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Item editor (menu-editor)
  participant API as PUT /api/v1/menu-items/:itemId/pricing
  participant SVC as menuPricing.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Counters and captain phones
  P->>UI: Parcel price of Full biryani 250, hide Kulfi in Branch 2
  UI->>API: saveItemPricingBodySchema (overrides, branch items, addon group ids)
  API->>SVC: saveItemPricing(staff, itemId, body)
  SVC->>DB: Transaction: PriceOverride rows, BranchItem.isHidden, ItemAddonGroup links, AuditLog, Event
  SVC-->>UI: 200 IMenuItemDetail
  SVC-)RT: After commit: menu.changed
  RT-)O: The catalogue tile for that branch and order type changes
```

Add-on groups have their own routes (`/addon-groups`) and send `menu.changed`
the same way.

## API

| Method | Path                          | Permission    | Body                        | Answer            |
| ------ | ----------------------------- | ------------- | --------------------------- | ----------------- |
| GET    | `/addon-groups`               | `menu.manage` | none                        | `IAddonGroup[]`   |
| POST   | `/addon-groups`               | `menu.manage` | `saveAddonGroupBodySchema`  | `201 IAddonGroup` |
| PUT    | `/addon-groups/:groupId`      | `menu.manage` | `saveAddonGroupBodySchema`  | `IAddonGroup`     |
| DELETE | `/addon-groups/:groupId`      | `menu.manage` | none                        | `204`             |
| PUT    | `/menu-items/:itemId/pricing` | `menu.manage` | `saveItemPricingBodySchema` | `IMenuItemDetail` |

```ts
saveAddonGroupBodySchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(60),
  minPick: z.number().int().min(0),
  maxPick: z.number().int().min(1), // at least minPick
  addons: z
    .array(
      z.object({
        id: z.uuid(),
        name: z.string().min(1).max(40),
        pricePaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE),
      }),
    )
    .min(1),
});

saveItemPricingBodySchema = z.object({
  addonGroupIds: z.array(z.uuid()),
  overrides: z.array(
    z.object({
      variantId: z.uuid(),
      branchId: z.uuid().nullable(), // null = every branch
      orderType: orderTypeSchema.nullable(), // null = every order type
      pricePaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE),
    }),
  ),
  hiddenInBranchIds: z.array(z.uuid()),
});

interface IAddonGroup {
  id: string;
  name: string;
  minPick: number;
  maxPick: number;
  addons: { id: string; name: string; pricePaise: number }[];
}
```

### What 2.3 built, and how it differs from the plan above

- Schemas are in `packages/shared/src/menu.ts`. A group name and an add-on name are up to 60 characters (the stored shape in `schemas/menu.ts`), not 40.
- The group rules are checked on save: the most picks is not below the fewest, the fewest is not more than the add-ons there are, add-on names are not repeated (any letter case), at most 40 add-ons in a group, at most 10 groups on a dish (decision 89).
- `PUT /addon-groups/:groupId` takes the id from the path. `POST` with an id that exists answers 409. A save replaces the add-ons; an add-on that belongs to another group answers 409.
- `PUT /menu-items/:itemId/pricing` **replaces all three lists**. A price is identified by size, branch and order type, and at most one is kept for each. A price needs a branch, an order type, or both (with neither it would be the size's own price). A size, branch or group that does not exist answers 400 `menu.unknown_reference` with `{ field }`.
- `IMenuItemDetail` now also carries `addonGroupIds` (in order), `overrides` and `hiddenInBranchIds`, so the editor can load and save them.
- The catalogue gives each size's price for the asked branch and order type (the rule below), leaves out dishes hidden in that branch, and carries `addonGroupIds` per dish and the `addonGroups` those dishes use.
- `menu.changed` for a group has `kind: 'addon_group'` and the group id. Removing a group takes it off every dish, and also sends the dishes that offered it. Every menu change is saved and sent for every branch of the business (decision 93).
- Removing a size, or a dish, removes its prices. Takeaway has no price of its own (decision 86), and an add-on takes the dish's GST rate (decision 87).
- The picks check is `checkAddonPicks` in `packages/shared`. Billing calls it when it adds a line (decision 92).

## Data

| Table                       | Reads or writes | What changes                    |
| --------------------------- | --------------- | ------------------------------- |
| AddonGroup, Addon           | writes          | Groups and their add-ons        |
| ItemAddonGroup              | writes          | Which groups an item offers     |
| PriceOverride               | writes          | Prices by branch and order type |
| BranchItem                  | writes          | `isHidden` per branch           |
| AuditLog, Event, SyncOutbox | writes          | One each                        |

## Live events

| Event                | Sent when                        | Screens that update                      |
| -------------------- | -------------------------------- | ---------------------------------------- |
| `menu.changed` (new) | Prices, add-ons or hiding change | Billing tiles and picker, captain phones |

## Permissions

`menu.manage` to change and to read the editor's lists (billing reads add-ons in the catalogue on `menu.view`) (security review, 29 Dec 2026). Prices by branch and hiding are for **the person's own branch only**, unless they hold `branch.all` (the Owner): another branch, or "every branch", answers 403 (decision 94).

## Rules and edge cases

- **Which price wins** (worked out when a line is added, in this order): the
  override for this branch and this order type, then this branch and any
  type, then any branch and this order type, then the variant's own price.
- **Add-on picks** must stay within the group's min and max, or the line is
  refused (400).
- **Add-on prices** are added to the line's unit price; their tax is the
  dish's rate.
- **Hidden** items are not in that branch's catalogue at all (different from
  sold out, which shows grey).
- **Removing an add-on group** used by items unlinks it; open bill lines keep
  their snapshots.
- **Price changes never touch open bills** (lines keep their snapshot).

## Done when

- [x] The price order above is followed for every combination.
- [ ] Add-on picks outside min and max are refused. (`checkAddonPicks` is built and tested; billing refuses the line with it when bill lines exist.)
- [x] A hidden item is left out of that branch's catalogue only.
- [ ] A price change leaves an open bill's lines as they were. (Waits for billing: a line keeps a snapshot of its price.)
- [x] `menu.changed` is sent for prices, add-ons and hiding (the screens that listen come with the menu and billing screens).

## Open questions

- **Takeaway and parcel:** decided in decision 86: parcel is the one price for both.
- **Add-on tax:** decided in decision 87: the dish's GST rate.
