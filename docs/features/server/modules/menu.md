# Menu: categories, dishes and the catalogue

**Code:** `apps/server/src/modules/menu/`, `packages/shared/src/menu.ts`. **Built in:** item 2.2 (the tables are 2.1). **Spec:** [menu-items-and-categories](../../../specs/menu-items-and-categories.md).

## What it does

One menu for the whole business (decision 68).

- **Categories** nest up to 3 levels. They have a name, an optional colour and names in the nine menu languages. They can be moved and put in order. One that still holds dishes or sub-categories cannot be removed (409).
- **Dishes** have a short code (kept in capitals, unique among live dishes in any letter case), a name, description, food type (veg, non-veg, egg), GST rate, kitchen station, **at least one size** with a price in paise (exactly one is "shown first"), and translations of the name and description.
- **A save replaces everything in one go:** the dish, its sizes and its translations, with one audit row and one `menu.changed` event. Sizes you leave out are kept as removed, so an old bill line can still point to one.
- **The catalogue** (`GET /menu/catalogue`) is the whole menu in one call for billing and captain phones, with names in the asked language and English where a name is missing. It gives the price for the asked branch and order type, the add-on groups, what is sold out, and what is in each combo. It is built once and kept in memory until the menu changes or a dish is switched, so restart the server after changing the database by hand or with `pnpm db:seed`.
- **`menu.view` reads the billing catalogue and what is sold out; `menu.manage` is needed to change the menu, and to read the editor's lists** (`/categories`, `/menu-items`, `/combos`, `/addon-groups` and the Excel export), which hold every branch's prices (security review, 29 Dec 2026). The owner and manager have both by default.
- **Add-on groups** ("Extras: pick 0 to 3") hold add-ons with their own price. A group can be offered on many dishes. The rules are checked on save (the most is not below the fewest, the fewest is not more than the add-ons there are, no repeated names). Removing a group takes it off every dish.
- **Pricing of a dish** (`PUT /menu-items/:itemId/pricing`) saves, in one go: which groups it offers, a price per size for a branch, an order type or both, and the branches that hide it. What is not sent is removed. A hidden dish is not in that branch's catalogue at all.
- **Who may set a branch's prices or hide a dish:** a branch manager only for their own branch; the owner (permission `branch.all`) for every branch and for "every branch" prices. A manager's save never removes what the owner set for other branches.
- **Which price wins:** this branch and order type, then this branch (any type), then every branch for this order type, then the size's own price. The catalogue works this out for the asked branch and order type.
- A GST rate that a live dish uses can no longer be removed (409 `tax_rate.in_use`).
- **Photos (2.2b):** send the picture as the body of `POST /menu-items/:itemId/photo` (JPEG, PNG or WebP, up to 8 MB). It is turned the right way up, made to fit 800 px, stripped of camera data and saved as WebP in the media folder (`MEDIA_DIR`, in Docker `/data/media`). A new upload replaces the old file. `DELETE` on the same path takes the photo off. The picture is shown at the `photoUrl` the dish and the catalogue give (`/media/...`).

- **Sold out (2.4):** a cook, cashier or captain (`dish.availability`) switches a dish off for **one hour**, **the rest of today** (until midnight, India time) or **until turned on**: `PUT /menu-items/:itemId/availability`. It is for their own branch only; the other branches still sell the dish. `GET /menu/availability` lists what is off now, and `POST /menu/availability/turn-all-on` clears every switch of the branch. The catalogue shows an off dish as `isAvailable: false` (grey, not left out; a dish hidden in the branch is left out). A check every minute turns a dish back on when its time ends and sends the same `dish.availability` event as a person's switch, so every screen agrees; a dish whose time has passed already counts as on before that check runs. Billing calls `assertDishAvailable` before it adds a dish to a bill, and a sold-out dish gives 409 `dish.unavailable` even when a phone's screen is out of date. Low stock never turns a dish off (decision 96). Dishes shown only at certain times have their own setting, below.
- **Serving times (2.5b):** every dish and combo save sends `serving`: up to 6 named times (`{ "name": "Lunch", "from": "12:00", "to": "15:30" }`, none means all day) and the days. An end before the start runs past midnight. The catalogue still lists the dish at other times and gives `serving`, so screens hide it with `isServedAt`; billing's `assertDishAvailable` refuses it with 409 `dish.not_served_now`.
- **Combos (2.5):** `/combos` makes a combo: a price, a GST rate, items always in it, and choice groups ("pick 1 drink") whose options can cost extra. Each answer says what the same food costs bought one by one and what the guest saves. **Copy** makes a new one with a new code, off sale. **On sale off** keeps a combo and leaves it out of billing. To hide a combo in a branch, or give it a branch or parcel price, use the dish pricing call with the combo's id (and its `variantId`). A combo cannot hold a combo. A dish or size that is in a combo cannot be removed (409 `menu.used_in_combo`), and a combo cannot be changed through the dish calls (409 `menu.is_combo`). In the catalogue a combo greys out when a dish that is always in it is sold out, or a group has too few options left.

- **Menu as Excel (2.6):** `GET /menu/export` (`menu.manage`) downloads `menu.xlsx` (dishes, sizes, prices, add-ons, combos; add `?translations=true` for the other languages, `variants=false` or `prices=false` to leave parts out). `GET /menu/import/template` (`menu.manage`) downloads the sheet to fill in, holding the current menu and a Help sheet. A menu over 500 rows comes in parts: add `?part=2`, and the `X-Template-Parts` header says how many there are.
- **Import (2.6b):** `POST /menu/import/check` with the filled .xlsx file as the body answers with three lists, **ready**, **warnings** and **errors**, and saves nothing. `POST /menu/import/:importId/apply` then writes the ready and warning rows at once; error rows are left out. One upload takes 500 rows and 1 MB. An untouched template changes nothing. Rows match by short code; nothing is ever deleted; an empty cell keeps what the dish has.

- **Sample menu (2.6c):** `POST /menu/sample` with `{ "template": "south_indian" }` puts 48 vegetarian dishes into an empty menu (409 `menu.not_empty` otherwise). First-run setup offers the same as its menu step.

## Try it by hand

1. `pnpm db:seed` (it adds a "Main kitchen" station and a "GST 5%" rate), then `pnpm dev`.
2. Open [docs/api/menu.http](../../../api/menu.http) in VS Code (REST Client) and send the calls from top to bottom.
3. You should see: the category and the dish saved (the code `msd` comes back as `MSD`), the dish in the list, the catalogue in Kannada with the Kannada names, the same code refused with 409, a dish with no size refused with 400, the dish switched off until midnight and shown grey in the catalogue, then the whole branch turned back on, a combo made, listed, copied and shown in the catalogue, the dish refused for removal while the combo uses it, both combos removed, the category refused with 409 while it holds the dish, then both removed with 204.
4. Sign in as a cashier (PIN) and try a save: it answers 403.
5. For Excel: send the two download calls (9i2 and 9i3), use **Save Response Body** and name the files `.xlsx`. Open them in Excel: each dish is one row on the Dishes sheet, its other sizes are on Sizes.
6. In the downloaded template change a price, add a row with a new category, and save it as `menu-filled.xlsx` in `docs/api/`. Send 9i4: you should see 1 to update and 1 new. Put its `importId` into 9i5 and send it. Delete the file afterwards.

## Good to know

- Saves from the screens will use ids the device makes (UUID v7). A POST with an id that exists answers 409; on a PUT the id in the path wins.
- Open bills are not touched by a menu change: a bill keeps the price it was made with.
- The catalogue's `version` is the number of the last `menu.changed` event, so a screen can tell whether it is up to date.
