# Floor plan

**Code:** `apps/server/src/modules/floor/`, `packages/shared/src/schemas/floor.ts`. **Built in:** item 3.1. **Request file:** [docs/api/floor-plan.http](../../../api/floor-plan.http). **Spec:** [tables-floor-plan-editor.md](../../../specs/tables-floor-plan-editor.md).

## What it does

The owner or manager sets up the dining areas and their tables. The whole plan is saved in one go: what is new is added, what differs is changed, and what is left out is removed. The screen for dragging tables comes later (W3); for now you use the requests.

## Try it by hand

1. `pnpm db:migrate`, `pnpm db:seed`, `pnpm dev`. The seed puts in three areas and 14 tables.
2. Open [docs/api/floor-plan.http](../../../api/floor-plan.http) and send the calls from top to bottom.
3. You should see: the sample plan with its `version`; a save that keeps one area (renamed "Terrace") with two tables and removes the rest, which `pnpm db:seed` puts back; the same save again refused with 409 `layout.changed`, because the version moved on; and a save with two tables of one name refused (400).

## What is refused

- Seats outside 1 to 12, two tables with one name (`T1` and `t1` count as one), or a table that reaches past the plan's edge (1000 by 600).
- Removing a table with guests (409 `table.in_use`). Moving or reshaping it is fine.
- Saving a plan that someone else saved after you read it (409 `layout.changed`).
- Reading needs `table.manage`; saving needs `settings.manage`.

## Good to know

- A table's size comes from its shape, so width and height are not sent.
- Table status (free, eating and so on) is not part of this. It comes with billing (4.3).

## What the tests check

`apps/server/tests/modules/floorPlan.test.ts`: each line of the spec's "Done when", two saves at once, another branch's ids, the audit row and the live event.
