# Combos

| Key        | Value                                                                                 |
| ---------- | ------------------------------------------------------------------------------------- |
| Module     | Menu (feature plan, Module 2, item 10)                                                |
| Build plan | 2.5 `feature/menu-combos`                                                             |
| Screens    | Combos `menu-combos`, combo editor `menu-combo-editor`, combo dialog in `menu-picker` |
| Depends on | [Menu items](menu-items-and-categories.md), [New bill](billing-new-bill.md)           |
| Status     | Server built (2.5). Screens come with the web work; serving times built (2.5b)        |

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
  e1 --> e2["Name, code, category, combo price, GST rate, on sale"]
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
2. **New combo** or **Edit** opens the editor: name, short code, category,
   combo price, GST rate, on sale. Hiding it in a branch is the dish pricing
   call; "When" and "Days" are its serving times.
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
  SVC->>DB: Check the category, GST rate, code, and that every size used exists and is not a combo's
  alt A part is itself a combo, or a dish no longer exists
    SVC-->>UI: 400 menu.combo_in_combo or menu.unknown_reference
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
| GET    | `/combos`               | `menu.manage` | none                  | `IComboRow[]` |
| GET    | `/combos/:comboId`      | `menu.manage` | none                  | `ICombo`      |
| POST   | `/combos`               | `menu.manage` | `saveComboBodySchema` | `201 ICombo`  |
| PUT    | `/combos/:comboId`      | `menu.manage` | `saveComboBodySchema` | `ICombo`      |
| POST   | `/combos/:comboId/copy` | `menu.manage` | `{ newId }`           | `201 ICombo`  |
| DELETE | `/combos/:comboId`      | `menu.manage` | none                  | `204`         |

```ts
saveComboBodySchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  code: z.string().trim().toUpperCase(), // 1 to 8 letters or digits, one for dishes and combos
  categoryId: z.uuid(),
  pricePaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE),
  taxRateId: z.uuid(),
  isOnSale: z.boolean(),
  serving: servingSchema, // when it can be ordered, see menu-availability.md
  fixedParts: z.array(
    z.object({
      variantId: z.uuid(),
      quantity: z.number().int().min(1).max(99),
    }),
  ), // up to 30, a size once; needs a part, or a group with minPick 1 or more
  choiceGroups: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().trim().min(1).max(60),
      minPick: z.number().int().min(0).max(20),
      maxPick: z.number().int().min(1).max(20),
      options: z
        .array(
          z.object({
            id: z.uuid(),
            variantId: z.uuid(),
            extraPricePaise: z.number().int().min(0).max(MAX_AMOUNT_PAISE),
          }),
        )
        .min(1)
        .max(40), // a size once; minPick not above the number of options
    }),
  ), // up to 10
  translations: z.array(z.object({ language, value })), // names in other languages
});
```

`ICombo` returns the same shape (parts and options with their dish and size
names and own prices) plus `variantId` (the combo's one size, for branch
prices), `foodType`, `photoUrl`, `hiddenInBranchIds`,
`separatePricePaise` (fixed parts plus the first option of each group, at their
own prices) and `savingPaise` (that, less the combo price and those options'
extra charges). `IComboRow` is one line of the list. A combo that is not there,
or an id that is a dish, answers 404. In the catalogue each `combos[]` entry is
an `ICatalogueCombo`: whether the combo can be sold, and for every part and
option its dish, name and whether it is sold out.

| Code                     | Status | When                                                          |
| ------------------------ | ------ | ------------------------------------------------------------- |
| `menu.combo_in_combo`    | 400    | A part or option is a combo                                   |
| `menu.unknown_reference` | 400    | The category, GST rate or a size does not exist (`{ field }`) |
| `menu.code_taken`        | 409    | Another dish or combo has the code                            |
| `menu.used_in_combo`     | 409    | Removing a dish or size that a combo uses (`{ combos }`)      |
| `menu.is_combo`          | 409    | A dish save or removal on a combo, or add-on groups on one    |
| `request.conflict`       | 409    | The id exists, or a group or option id is of another combo    |
| `dish.not_served_now`    | 409    | A combo is added outside its serving times                    |

## Data

| Table                               | Reads or writes  | What changes                                    |
| ----------------------------------- | ---------------- | ----------------------------------------------- |
| MenuItem (isCombo), ItemVariant     | writes           | The combo is an item with one "Regular" variant |
| ComboComponent                      | writes           | Fixed parts                                     |
| ComboChoiceGroup, ComboChoiceOption | writes           | Groups and options with extra charges           |
| MenuItem (isOnSale)                 | writes           | Off leaves the combo out of the catalogue       |
| OrderLineChoice                     | writes (billing) | Picks on a bill, with snapshots                 |
| AuditLog, Event, SyncOutbox         | writes           | One each                                        |

## Live events

| Event          | Sent when                                                    | Screens that update                            |
| -------------- | ------------------------------------------------------------ | ---------------------------------------------- |
| `menu.changed` | A combo is saved, copied or removed, or a dish in it changes | Billing tiles and combo dialog, captain phones |

## Permissions

`menu.manage` to change and to read the editor's combo lists, which hold every
branch's prices (security review, 29 Dec 2026). Billing reads combos in the catalogue on
`menu.view`.

## Rules and edge cases

- **Price on a bill:** combo price plus the extra charges of the picked
  options, times the quantity. GST at the combo's rate.
- **Parts can't be combos** (no combo inside a combo).
- **Something is always served:** a fixed part, or a group the guest must pick
  from.
- **No add-on groups on a combo** (409 `menu.is_combo`); choice groups do that.
- **An option is picked once;** `checkComboPicks` in `packages/shared` is the
  rule billing and the dialog use.
- **Food mark:** the strictest of its dishes (non-veg, egg, veg).
- **Dishes in a combo** can't be removed, and the dish calls don't change a
  combo.
- **Branches:** a combo is hidden in a branch, or priced for a branch or order
  type, with the dish pricing call. A dish hidden in a branch can still be sold
  inside a combo there.
- **Copy** starts off sale with a new code.
- **KOT:** each fixed part and picked option prints on its own dish's
  station, under the combo's name (see
  [KOT creation](kitchen-kot-creation-and-routing.md)).
- **Stock:** each part's recipe is deducted (see
  [Recipes](inventory-recipes-and-deduction.md)).
- **Sold out:** a combo greys out when a fixed part is sold out; a sold-out
  option is greyed in the dialog.
- **On sale off** keeps the combo but hides it from billing.
- **Refused for a bill:** `assertDishAvailable` gives 409 `dish.unavailable` for
  a combo that is removed, hidden in the branch, off sale or has a sold-out fixed
  or picked dish, and 409 `dish.not_served_now` outside the combo's own serving
  times.

## Done when

- [x] A combo saves its parts, groups and options in one transaction.
- [x] A group with min above its option count, or a combo part, is refused.
- [x] Billing refuses picks outside a group's min and max. (The rule,
      `checkComboPicks`, is built and tested; billing calls it when built.)
- [x] The bill line price is combo price plus extras. (`calculateComboUnitPrice`;
      billing calls it when built.)
- [x] Separate price and saving are worked out right.
- [x] Copy makes a new combo with new ids.

## Answers to the open questions

- **"When" and "Days":** built in 2.5b, for dishes and combos (decisions 105
  to 108). Only the combo's own times count.
- **Combo GST:** one rate for the whole combo (decision 100).
