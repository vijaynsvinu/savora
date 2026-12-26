# Printers and stations

**Code:** `apps/server/src/modules/printing/`, `packages/shared/src/printing.ts`. **Built in:** item 3.2. **Request file:** [docs/api/printing.http](../../../api/printing.http). **Spec:** [everyday-printing.md](../../../specs/everyday-printing.md).

## What it does

The owner or manager adds printers (network or USB, 58 or 80 mm) and links each kitchen station to a printer and a backup printer. **Nothing prints yet:** printing comes with item 6.1.

## Try it by hand

1. `pnpm db:migrate`, `pnpm db:seed`, `pnpm dev`.
2. Open [docs/api/printing.http](../../../api/printing.http) and send the calls from top to bottom, on a freshly seeded database.
3. You should see: two printers added; the station linked to them; deleting a used printer refused (409 `printer.in_use`); and the test print answering `ok: false`, because printing is not built.

## What is refused

- An address that is not on your own network, like `8.8.8.8`.
- Deleting a printer that a station uses.
- Leaving out a station that dishes are cooked at, or saving no station at all.
- Two stations with one name, a backup without a printer, or one printer as both.
- Printers need `settings.manage`. Stations can be read with `kot.view`, `settings.manage` or `menu.manage`.
- Saving a station list that someone else has changed since you read it (409 `request.conflict`).

## What the tests check

`apps/server/tests/modules/printing.test.ts`: the refusals above, sending a printer twice, the two branches kept apart, the audit row and the event. `tests/lib/migrations.test.ts`: the database change keeps existing stations and dishes.
