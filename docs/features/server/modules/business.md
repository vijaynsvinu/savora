# Business, branch and GST rates

**Code:** `apps/server/src/modules/business/`, `packages/shared/src/business.ts`, and `getNumberingPreview` in `modules/settings/`. **Built in:** item 1.7b. **Request file:** [docs/api/business.http](../../../api/business.http). **Spec:** [settings-business-tax-numbering.md](../../../specs/settings-business-tax-numbering.md).

## What it does

The facts that go on every bill and report: who the restaurant is, where it is, and which GST rates it charges.

- **The business:** name, the name printed on bills (optional) and the GSTIN (optional, 15 characters, checked).
- **The branch:** address, city, state, PIN code, phone, email, FSSAI number and UPI id. A person can only change **their own** branch. Another branch's id answers 404, as if it did not exist.
- **GST rates:** the list the menu will pick from, for example 0%, 5%, 18%. A rate is at most 28%, a name is used once, there is at least 1 and at most 20 (use 0% if there is no GST). Saving sends the **whole list**. A rate left out is removed (kept in the database as deleted, so old bills still know it), and a removed rate comes back if you send its id again.
- **The numbering preview:** shows the next bill number and KOT number the way they will be written, without using one up.
- **Everyone signed in can read.** Only the owner and manager (`settings.manage`) can save, and the preview needs `settings.manage` too.
- Every save writes an **audit row** and sends a **`business.changed`** live event (`kind` is `business`, `branch` or `tax_rates`), so other screens update at once.

## Try it by hand

1. `pnpm db:seed`, then `pnpm dev`.
2. Open [docs/api/business.http](../../../api/business.http) in VS Code (REST Client) and send the calls from top to bottom.
3. You should see: the business saved, a bad GSTIN refused with 400, a rate of 29% refused with 400, the GST list saved, and a preview `26-27/00001` and `K-1`.
4. Sign in as a cook or cashier (PIN) and send a save: it answers 403.

## Good to know

- A save **replaces the whole thing and the last save wins**. The spec's bodies have no version, so two people saving at once do not get a 409 here (settings do).
- GST rates belong to the **business**, not a branch.
- A rate that a live dish uses cannot be removed: the save answers 409 `tax_rate.in_use`.
- **Left for later:** the logo upload.
