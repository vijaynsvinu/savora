# Ids

**Code:** `packages/shared/src/ids.ts` · **Tests:** `packages/shared/tests/ids.test.ts`, `apps/server/tests/lib/ids.test.ts`

## What it does

Every record in Savora has an id that is a **UUID version 7**. It looks like `019b4c1e-7a3d-7c52-9e1f-4d2a8b6c0f13`. The first part is the time it was made, so:

- ids made later **sort after** ids made earlier. Sorting by id gives creation order.
- two phones working offline can never make the same id, which keeps syncing safe.
- the number `7` at the start of the third group tells you it is version 7.

Older ids made before this change (version 4, random) still work everywhere.

## How to try it

1. In the project folder run `pnpm --filter @savora/shared test`. The ids tests should pass.
2. With the server set up as in [../README.md](../README.md), run `pnpm db:seed`, then open the database with `pnpm --filter @savora/server exec prisma studio`. Add a few businesses by hand in Prisma Studio: each new id starts with a higher time, so sorting the table by id keeps them in the order you added them.
3. Check the 15th character of a new id (the first one after the second dash): it is `7`.

## Tested automatically

- new ids are valid, different, and version 7
- 5,000 ids made in a row come out already sorted, and ids keep order across milliseconds
- the creation time read back from an id is between "just before" and "just after" it was made
- it still works when `crypto.randomUUID` is missing (plain http)
- the rows the database makes get version 7 ids that sort in creation order (200 rows)
- the fixed sample ids and old v4 ids are still accepted

## Good to know

- Use `newId()` from `@savora/shared` in code, never `crypto.randomUUID()`.
- Only v7 ids sort by time. Older v4 ids and the fixed sample ids do not, so on a database that already holds older rows, page by `createdAt` and use the id to break ties.
- `isUuid` agrees with the API's Zod check, so an odd id like all zeros with a 1 at the end is refused by both.
- The sample people from `pnpm db:seed` keep their fixed ids (`...0101` and so on) so the guides can name them. Those are not time-ordered, on purpose.
- The phone app needs `react-native-get-random-values` when it is built.
