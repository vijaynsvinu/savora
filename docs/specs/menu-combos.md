# Combos

| Key        | Value                                                                                 |
| ---------- | ------------------------------------------------------------------------------------- |
| Module     | Menu (feature plan, Module 2, item 10)                                                |
| Build plan | 2.5 `feature/menu-combos`                                                             |
| Screens    | Combos `menu-combos`, combo editor `menu-combo-editor`, combo dialog in `menu-picker` |
| Depends on | [Menu items](menu-items-and-categories.md), [New bill](billing-new-bill.md)           |
| Status     | Not built                                                                             |

## What it does

The owner makes combos like Meals or Thali: a combo price, some parts that are
always included, and any number of choice groups where the guest picks a set
number of options (each with an optional extra charge). At billing a combo
opens a dialog to pick the choices; the line shows the picks and the price.

## User flow

```mermaid
flowchart TD
  s1[["Menu, Combos (menu-combos)"]] --> a1["New combo or Edit"]
  a1 --> e1[["Combo editor (menu-combo-editor)"]]
  e1 --> e2["Name, category, combo price, branches, on sale"]
  e2 --> e3["Always included: add items"]
  e3 --> e4["Choice groups: name, guest picks from N to M, options with extra charges"]
  e4 --> e5["App: Shows price bought separately and what the guest saves"]
  e5 --> d1{"Valid? (enough options for each group, no combo inside a combo)"}
  d1 -->|No| e6["App: Shows the group and why"]
  e6 --> e4
  d1 -->|Yes| sv["Save combo"]
  sv --> b1[["At billing: tap the combo"]]
  b1 --> b2["Pick the choices in each group"]
  b2 --> d2{"Every group has enough picks?"}
  d2 -->|No| b3["App: Add stays disabled"]
  d2 -->|Yes| b4(["Line shows the picks and combo price plus extras"])
```

1. Menu, **Combos**: a list with name, price, "bought separately" price, how
   much the guest saves, and branches.
2. **New combo** or **Edit** opens the editor: name, category, combo price,
   branches, when and days, on sale.
3. **Always included:** add items (same for every guest).
4. **Choice groups:** name (Choose a drink), guest picks from N to M, options
   with an extra charge (+₹20).
5. The editor shows the combo price, the price bought separately with the
   first choices, and what the guest saves.
6. **Save combo.** At billing, tapping the combo opens the choice dialog;
   **Add** is enabled when every group has enough picks.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Combo editor (menu-combo-editor)
  participant API as PUT /api/v1/combos/:comboId
  participant SVC as combos.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Counters and captain phones
  P->>UI: Biryani Meal 289, raita always, choose 1 drink, Save
  UI->>API: saveComboBodySchema
  API->>SVC: saveCombo(staff, comboId, body)
  SVC->>DB: Read the variants used, check they exist and are not combos
  alt A group's min is above its options, or a part is itself a combo
    SVC-->>UI: 400 validation.failed
  end
  SVC->>DB: Transaction: MenuItem (isCombo), ItemVariant (Regular, combo price), ComboComponent, ComboChoiceGroup, ComboChoiceOption, AuditLog, Event
  SVC-->>UI: 200 ICombo
  SVC-)RT: After commit: menu.changed
  RT-)O: The combo tile and dialog change
```

On a bill, the picks go in `addOrderLineBodySchema.choices` (see
[New bill](billing-new-bill.md)); the server checks each group's min and max
and snapshots each option's name and extra charge into `OrderLineChoice`.

## API

| Method | Path                    | Permission    | Body                  | Answer        |
| ------ | ----------------------- | ------------- | --------------------- | ------------- |
| GET    | `/combos`               | `menu.view`   | none                  | `IComboRow[]` |
| GET    | `/combos/:comboId`      | `menu.view`   | none                  | `ICombo`      |
| POST   | `/combos`               | `menu.manage` | `saveComboBodySchema` | `201 ICombo`  |
| PUT    | `/combos/:comboId`      | `menu.manage` | `saveComboBodySchema` | `ICombo`      |
| POST   | `/combos/:comboId/copy` | `menu.manage` | `{ newId }`           | `201 ICombo`  |
| DELETE | `/combos/:comboId`      | `menu.manage` | none                  | `204`         |

```ts
saveComboBodySchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  code: z.string().trim().min(1).max(8),
  categoryId: z.uuid(),
  pricePaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE),
  taxRateId: z.uuid(),
  isOnSale: z.boolean(),
  fixedParts: z.array(
    z.object({
      variantId: z.uuid(),
      quantity: z.number().int().min(1).max(99),
    }),
  ),
  choiceGroups: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().min(1).max(40),
      minPick: z.number().int().min(0),
      maxPick: z.number().int().min(1),
      sortOrder: z.number().int(),
      options: z
        .array(
          z.object({
            id: z.uuid(),
            variantId: z.uuid(),
            extraPricePaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE),
          }),
        )
        .min(1),
    }),
  ),
});
```

`ICombo` returns the same shape plus `separatePricePaise` (fixed parts plus
the first option of each group, at their own prices) and `savingPaise`.

## Data

| Table                               | Reads or writes  | What changes                                    |
| ----------------------------------- | ---------------- | ----------------------------------------------- |
| MenuItem (isCombo), ItemVariant     | writes           | The combo is an item with one "Regular" variant |
| ComboComponent                      | writes           | Fixed parts                                     |
| ComboChoiceGroup, ComboChoiceOption | writes           | Groups and options with extra charges           |
| OrderLineChoice                     | writes (billing) | Picks on a bill, with snapshots                 |
| AuditLog, Event, SyncOutbox         | writes           | One each                                        |

## Live events

| Event                | Sent when        | Screens that update                            |
| -------------------- | ---------------- | ---------------------------------------------- |
| `menu.changed` (new) | A combo is saved | Billing tiles and combo dialog, captain phones |

## Permissions

`menu.manage` to change, `menu.view` to read.

## Rules and edge cases

- **Price on a bill:** combo price plus the extra charges of the picked
  options, times the quantity. GST at the combo's rate.
- **Parts can't be combos** (no combo inside a combo).
- **KOT:** each fixed part and picked option prints on its own dish's
  station, under the combo's name (see
  [KOT creation](kitchen-kot-creation-and-routing.md)).
- **Stock:** each part's recipe is deducted (see
  [Recipes](inventory-recipes-and-deduction.md)).
- **Sold out:** a combo greys out when a fixed part is sold out; a sold-out
  option is greyed in the dialog.
- **On sale off** keeps the combo but hides it from billing.

## Done when

- [ ] A combo saves its parts, groups and options in one transaction.
- [ ] A group with min above its option count, or a combo part, is refused.
- [ ] Billing refuses picks outside a group's min and max.
- [ ] The bill line price is combo price plus extras.
- [ ] Separate price and saving are worked out right.
- [ ] Copy makes a new combo with new ids.

## Open questions

- **"When" and "Days" in the combo editor** (lunch and dinner, weekends only)
  need fields the data model does not have (also asked in
  [Sold out](menu-availability.md)).
- **Combo GST:** one rate for the whole combo (this spec), or each part at its
  own rate?
