# Settings

**Code:** `apps/server/src/modules/settings/`, `packages/shared/src/settings.ts`. **Built in:** item 1.7a (the settings store). **Request file:** [docs/api/settings.http](../../../api/settings.http). **Spec:** [settings-business-tax-numbering.md](../../../specs/settings-business-tax-numbering.md).

## What it does

Every choice the owner makes in Settings is saved as a **setting**: a name (like `tax.setup` or `numbering`) and a value. One place saves them all, so every later settings screen works the same way.

- **Everyone signed in can read** all settings. A setting nobody saved yet shows its **default**.
- **Only the owner and manager** (`settings.manage`) can save one.
- Each setting has a **version**. A screen sends the version it was showing. If someone saved in the meantime, the save is refused with **409** and the answer carries the current value, so nobody overwrites another person's change without seeing it.
- **Two settings are guarded.** `discount.limits` also needs `role.manage` (only the owner), because it decides what each role may give away. The bill numbering `restart` cannot change once a bill has a number (409 `setting.numbering_locked`), so a number is never repeated.
- A save is written to the **audit log** and sends a **`setting.changed`** live event, so every other screen updates at once.
- The value is checked against its own schema. A wrong value is **400**, an unknown setting name is **404**.

The settings that exist now: `tax.setup` (GST scheme, prices with or without tax, round-off), `numbering` (bill and KOT numbers), `network.localUrl` and `network.tunnelUrl` (the addresses in the pairing QR), and the rule settings `discount.limits`, `customer.points`, `billing.rules` and `leave.rules`. Only the owner may change `discount.limits` and `customer.points`. Each feature adds its own settings when it is built.

## Before you start

Do the one-time steps in the [README](../../README.md#before-you-try-anything-one-time-about-5-minutes). Run `pnpm dev`.

## Try it

Open [docs/api/settings.http](../../../api/settings.http) and send the calls from top to bottom.

| Step | Call                                                                                                            | You should see                                                         |
| ---- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1    | Owner signs in with the password                                                                                | **200** and a token                                                    |
| 2    | `GET /settings`                                                                                                 | Every setting, each with `"version": 0` and `"scope": "default"`       |
| 3    | Save `tax.setup` with version 0                                                                                 | **200**, `"version": 1`, `"scope": "branch"`                           |
| 4    | `GET /settings`                                                                                                 | `tax.setup` now shows your value and version 1                         |
| 5    | Save `tax.setup` again with **version 0** (old)                                                                 | **409** `setting.changed_elsewhere`, with the current value in details |
| 6    | Save `numbering` with a 4 letter prefix, 6 digits                                                               | **400**: the widest bill number would pass 16 characters (GST)         |
| 7    | Save `made.up`                                                                                                  | **404** `setting.unknown`                                              |
| 8    | Save `network.tunnelUrl` with `javascript:alert(1)`                                                             | **400**: only http and https addresses                                 |
| 9    | Save `network.tunnelUrl` with `https://savora.example.com`, then make a pairing code ([devices.md](devices.md)) | The `qr` text now holds that address                                   |

Also try: sign in as a person without `settings.manage` (the seed's cashier **Asha** on the Sample counter, see [auth.md](auth.md)) and save a setting: **403**. Reading still works.

## What it keeps safe

- Only `settings.manage` can save. The value is parsed by a schema first, so nothing odd is stored.
- The bill number format is refused unless its widest number fits in 16 characters, so a payment can never meet a number it cannot write.
- The address settings accept only a plain `http://` or `https://` address with no spaces or sign-in details, and keep only its address part (`https://savora.example.com/x` is saved as `https://savora.example.com`), because phones are sent there when they pair.
- **Never put a secret, PIN or password in a setting.** Settings are readable by everyone signed in and are copied into the audit log.
- A saved value that no longer fits its schema (for example a hand-edited database) falls back to the default instead of breaking every screen.

## Service style

`service.style` says which kinds of bill the shop opens, and how tokens are
numbered. To try it, send calls 21 to 25 of
[docs/api/orders.http](../../../api/orders.http).

- Turning tables off with a table bill open or held is refused, with the list.
- Raising the first token number works at once; lowering it never repeats one.
- Switching "restart daily" continues from today's highest token.

## Tested automatically

(`apps/server/tests/modules/settings.test.ts`, `packages/shared/tests/settings.test.ts`)

- defaults and version 0 before any save; reading needs a sign-in
- a save counts the version up and shows the new value; no `settings.manage` is 403
- an old version is 409 with the current value and writes nothing; a first save with a version other than 0 is 409
- **two saves at the same moment: exactly one wins**
- the audit row and the `setting.changed` event are written, the event is sent only after the save, and a refused save sends nothing
- one branch never sees another branch's setting; a business default shows as version 0 and the first branch save leaves it alone
- a saved tunnel address appears in the pairing QR
- every default passes its own schema; the numbering schema refuses a 17 character number, a daily restart and a bad prefix

## Good to know, and not built yet

- **Business details, branch details and tax rates** (name, GSTIN, FSSAI, GST rates) come in the next slice (1.7b), with the numbering preview.
- **First-run setup** and the owner account come after that (1.7c).
- A save writes the **branch's own row**. A business-wide default row is only read, and no route writes it until a second branch exists (decision 30).
- No `SyncOutbox` row yet. Sync is a later phase.
- A manager with `settings.manage` can change the address phones are sent to when they pair. This follows the permissions table; tell me if only the owner should.
