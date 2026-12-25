# Database

**Code:** `apps/server/prisma/` (schema and migrations), `src/lib/db.ts`, `src/lib/sqliteAdapter.ts`, `src/scripts/` (sample data). **Built in:** items 1.1 and 1.4.

## What it is

One file, `apps/server/data/savora.db` (SQLite), on the restaurant's mini PC. Everything the app remembers is in it. It is created and updated by **migrations**, which are step-by-step scripts in `apps/server/prisma/migrations/`, so every restaurant ends up with exactly the same tables.

## The tables so far

| Group             | Tables                                                                                                     | What they hold                                                                                                                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Business setup    | Business, Branch, TaxRate, Station, Setting                                                                | The restaurant, its branches, GST rates, kitchen stations, settings                                                                                                                                        |
| Staff and sign-in | Role, RolePermission, Staff, UserAccount                                                                   | Who works here, what each role may do, PINs and passwords (hashed)                                                                                                                                         |
| Live updates      | Event, SyncOutbox                                                                                          | The numbered change log, and changes waiting for a later branch sync                                                                                                                                       |
| Records           | AuditLog, NumberSequence, Notification, Device                                                             | Who did what, bill and KOT numbers, alerts, approved phones and screens                                                                                                                                    |
| Menu              | Category, MenuItem, ItemVariant, Translation, AddonGroup, Addon, ItemAddonGroup, PriceOverride, BranchItem | Nested categories, dishes with a short code, GST rate and kitchen station, their sizes and prices, names in other languages, add-on groups, prices by branch and order type, and dishes hidden in a branch |

The full design, with diagrams, is in the [feature plan](../../../feature-plan.md). More tables come with each feature (menu, orders, bills, and so on).

Rules every table follows: a unique id, `createdAt`, `updatedAt`, `deletedAt` (rows are **marked** deleted, never really removed), and `branchId` on anything that belongs to one branch. Money is stored in **paise**, tax in **basis points** (5% is 500).

## Try it

### Create or update the database

```text
pnpm db:migrate
```

It applies any new migration. Run it again after every `git pull` that adds a migration.

### Add or reset the sample restaurant

```text
pnpm db:seed
```

This adds the sample business, branch, three roles and three people ([the list is in the README](../../README.md#the-sample-people)). Run it again to put them back exactly as they were, including clearing any lock.

### Look inside

Install **DB Browser for SQLite** (free, <https://sqlitebrowser.org>), open `apps/server/data/savora.db`, and use the **Browse Data** tab.

Check these:

1. **Staff** has three rows. The `pinHash` column is long scrambled text that starts with `scrypt$`, **never the PIN**.
2. **RolePermission** shows the permissions of each role, one per row.
3. **UserAccount** has one row, `owner`, with a scrambled `passwordHash`.

⚠️ Look, but do not edit while the server is running. Change data through the app (or `pnpm db:seed`) so the rules and the live updates stay correct.

### Start again from nothing

Stop the server, delete the three files starting with `savora.db` in `apps/server/data/`, then run `pnpm db:migrate` and `pnpm db:seed`.

## Tested automatically

(`apps/server/tests/lib/db.test.ts`, `tests/prismaEnums.test.ts`, `tests/scripts/seedDevData.test.ts`)

- the database turns on the safe write mode (WAL) and checks links between tables
- every row gets a unique id and the three time columns
- a wrong link (a branch of a business that does not exist) is refused
- branch codes stay unique inside one business
- every column that holds a fixed choice (a device's status, a notification's kind, a number series, a sync operation) **refuses any other word**, checked on the finished database
- the choices in the database match the lists the apps use
- event numbers only go up
- the menu tables: a dish points to a real category, GST rate and kitchen station, a size to a real dish, a category with sub-categories cannot be removed, a translation is unique for each owner, field and language, and a food type outside veg, non_veg and egg or a negative price is **refused** (`tests/lib/menuSchema.test.ts`). The add-on and price tables refuse a group whose most picks is below its fewest, a negative price, a price with neither a branch nor an order type, an order type that is not one of the four, and a dish offered twice or twice in one branch (`tests/lib/menuPricingSchema.test.ts`)
- the sample data can be added twice, and puts a locked person back to normal
- a menu with more than 999 dishes can still be listed and read as the catalogue (`tests/modules/menuLarge.test.ts`)

## Good to know

- **Saved data only:** reads have a read-only connection of their own, so a screen never sees a change that is still being saved or was rolled back, and a write made while another change is open waits for it (`tests/lib/savedData.test.ts`, decision 176).
- **Big reads:** Prisma takes SQLite to allow 999 values in one statement, the limit of very old versions. The SQLite inside better-sqlite3 allows 32,766, and `lib/sqliteAdapter.ts` tells Prisma so. Without it, the menu list and the catalogue failed once a menu passed about 999 dishes.
- **Two tables are logs and are never edited:** Event and SyncOutbox. They have no `updatedAt` or `deletedAt`.
- Deciding the exact choices each fixed column accepts is written down in [decisions.md](../../../decisions.md) (the "Database" section), including a SQLite quirk we guard against.
- Money columns are whole paise. The menu has the first ones (prices); billing brings the rest.
