# Audit log and numbering

**Code:** `apps/server/src/lib/` (`audit.ts`, `numbering.ts`). **Built in:** item 1.6. **Used by:** every feature that changes data (audit) and billing, the kitchen and tokens (numbering).

## What it does

**Audit log.** Every change that matters writes one row saying who did what to which record, with the record before and after. `writeAuditLog` is called inside the same transaction as the change, so a change and its record are saved together or not at all. Devices (item 1.5) already use it. The log is never edited.

**Numbering.** Bill, KOT and token numbers come from one helper, never from "count the rows + 1".

- `takeNextNumber` gives the next number of a series with one database statement, so two payments at the same moment never get the same number.
- It runs inside the transaction that uses the number. If that transaction fails, the number is given back, so there is **no gap**. (A bill that is cancelled after it was made keeps its number. That is a different case and is billing's job.)
- Each series counts inside a **period**: bills use the financial year (1 April to 31 March, India time), KOTs and tokens use the day, a shift or nothing, as the owner chooses in Settings (item 1.7). `getPeriodKey` gives the key.
- `formatBillNumber` (in `packages/shared`) writes the number like `MN/26-27/00001` and **refuses anything GST would not accept**: more than 16 characters, or a character other than letters, digits, hyphens and slashes. `isBillNumberFormatAllowed` checks a format **before it is saved**: even the widest number (all nines) must fit, so a payment never meets a number it cannot write. The settings screen (1.7) uses it.
- `peekNextNumber` shows the next number without using it, for the Settings preview.

## What you can try by hand today, and what you cannot

- ✅ **Audit rows:** follow the steps in [devices.md](../modules/devices.md) (make a code, join, approve, block). Open the `AuditLog` table of the development database in any SQLite viewer. You see one row per step, with the person, the action (`device.approve`) and the device before and after as JSON. No secret or code is ever in a row.
- ❌ **Numbering:** no screen or route takes a number yet. Billing (the payment) is the first user. Until then it is proven only by the automatic tests below.

## Tested automatically

(`apps/server/tests/lib/audit.test.ts` and `numbering.test.ts`)

- an audit row keeps the person, the action, the reason and the before and after as JSON, works with nobody signed in, and is **not saved when the change fails**
- numbers count 1, 2, 3 in order, and each series, branch and period counts on its own (NU-01)
- **fifty payments at the same moment get fifty different numbers, 1 to 50 with no gap and no repeat** (NU-02)
- **a transaction that fails after taking a number gives it back**, so the next one is not skipped (PM-02)
- the financial year changes at midnight **India time** on 31 March, not at midnight UTC, and never changes daily (NU-03, TD-03)
- the day, shift and never restarts give the right key, and a shift restart with no shift is refused
- (in `packages/shared/tests/billNumber.test.ts`) a bill number is written as `MN/26-27/00001`, can use the date or leave out the year or the prefix, allows exactly 16 characters, and refuses 17 or a forbidden character; a format whose widest number passes 16 characters is refused before it is saved

## Good to know, and not built yet

- **One series for all order types** (the default in the Indian billing rules). If you want a separate series for counter, table and parcel bills, tell me before billing is built.
- The **year in a bill number** is the financial year (`26-27`), the date of the bill (`261222`) or nothing, as in the prototype (decision 28). The date format is my choice; tell me if you want it written differently.
- The settings that choose the prefix, digits and restart rule come with item 1.7. `getPeriodKey` and `formatBillNumber` take them as plain arguments until then.
- No `SyncOutbox` row is written yet. Sync is a later phase.
