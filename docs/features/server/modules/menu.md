# Menu: categories, dishes and the catalogue

**Code:** `apps/server/src/modules/menu/`, `packages/shared/src/menu.ts`. **Built in:** item 2.2 (the tables are 2.1). **Spec:** [menu-items-and-categories](../../../specs/menu-items-and-categories.md).

## What it does

One menu for the whole business (decision 68).

- **Categories** nest up to 3 levels. They have a name, an optional colour and names in the nine menu languages. They can be moved and put in order. One that still holds dishes or sub-categories cannot be removed (409).
- **Dishes** have a short code (kept in capitals, unique among live dishes in any letter case), a name, description, food type (veg, non-veg, egg), GST rate, kitchen station, **at least one size** with a price in paise (exactly one is "shown first"), and translations of the name and description.
- **A save replaces everything in one go:** the dish, its sizes and its translations, with one audit row and one `menu.changed` event. Sizes you leave out are kept as removed, so an old bill line can still point to one.
- **The catalogue** (`GET /menu/catalogue`) is the whole menu in one call for billing and captain phones, with names in the asked language and English where a name is missing. For now it gives base prices and every dish as available; prices by order type, sold out, add-ons and combos come with 2.3 to 2.5.
- **Everyone with `menu.view` can read; `menu.manage` is needed to change** (the owner and manager by default).
- **Add-on groups** ("Extras: pick 0 to 3") hold add-ons with their own price. A group can be offered on many dishes. The rules are checked on save (the most is not below the fewest, the fewest is not more than the add-ons there are, no repeated names). Removing a group takes it off every dish.
- **Pricing of a dish** (`PUT /menu-items/:itemId/pricing`) saves, in one go: which groups it offers, a price per size for a branch, an order type or both, and the branches that hide it. What is not sent is removed. A hidden dish is not in that branch's catalogue at all.
- **Who may set a branch's prices or hide a dish:** a branch manager only for their own branch; the owner (permission `branch.all`) for every branch and for "every branch" prices. A manager's save never removes what the owner set for other branches.
- **Which price wins:** this branch and order type, then this branch (any type), then every branch for this order type, then the size's own price. The catalogue works this out for the asked branch and order type.
- A GST rate that a live dish uses can no longer be removed (409 `tax_rate.in_use`).
- **Photos (2.2b):** send the picture as the body of `POST /menu-items/:itemId/photo` (JPEG, PNG or WebP, up to 8 MB). It is turned the right way up, made to fit 800 px, stripped of camera data and saved as WebP in the media folder (`MEDIA_DIR`, in Docker `/data/media`). A new upload replaces the old file. `DELETE` on the same path takes the photo off. The picture is shown at the `photoUrl` the dish and the catalogue give (`/media/...`).

- **Sold out (2.4):** a cook, cashier or captain (`dish.availability`) switches a dish off for **one hour**, **the rest of today** (until midnight, India time) or **until turned on**: `PUT /menu-items/:itemId/availability`. It is for their own branch only; the other branches still sell the dish. `GET /menu/availability` lists what is off now, and `POST /menu/availability/turn-all-on` clears every switch of the branch. The catalogue shows an off dish as `isAvailable: false` (grey, not left out; a dish hidden in the branch is left out). A check every minute turns a dish back on when its time ends and sends the same `dish.availability` event as a person's switch, so every screen agrees; a dish whose time has passed already counts as on before that check runs. Billing calls `assertDishAvailable` before it adds a dish to a bill, and a sold-out dish gives 409 `dish.unavailable` even when a phone's screen is out of date. Low stock never turns a dish off (decision 96), and dishes shown only at certain times are not in version 1 (decision 95).

## Try it by hand

1. `pnpm db:seed` (it adds a "Main kitchen" station and a "GST 5%" rate), then `pnpm dev`.
2. Open [docs/api/menu.http](../../../api/menu.http) in VS Code (REST Client) and send the calls from top to bottom.
3. You should see: the category and the dish saved (the code `msd` comes back as `MSD`), the dish in the list, the catalogue in Kannada with the Kannada names, the same code refused with 409, a dish with no size refused with 400, the dish switched off until midnight and shown grey in the catalogue, then the whole branch turned back on, the category refused with 409 while it holds the dish, then both removed with 204.
4. Sign in as a cashier (PIN) and try a save: it answers 403.

## Good to know

- Saves from the screens will use ids the device makes (UUID v7). A POST with an id that exists answers 409; on a PUT the id in the path wins.
- Open bills are not touched by a menu change: a bill keeps the price it was made with.
- The catalogue's `version` is the number of the last `menu.changed` event, so a screen can tell whether it is up to date.
