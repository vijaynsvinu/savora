# Design decisions

Rules Vijay set while reviewing the designs (Dec 20 to 22, 2026). The prototype in [prototype/](prototype/) shows each of them; [BUILD-NOTES.md](BUILD-NOTES.md) has the exact sizes and flows, and [design-system.md](design-system.md) has every colour, type size, weight and other design value.

## Version 1 scope

Everything in the approved prototype is version 1, including tables, captain orders, tokens, the kitchen screen, and customer points with a WhatsApp bill (Vijay confirmed this on Dec 22, 2026).

## Chosen design for each screen

| Screen                | Chosen design                                                                 |
| --------------------- | ----------------------------------------------------------------------------- |
| Billing (counter)     | The "most used" billing design, with dish search by name or code              |
| Captain order (phone) | First design, with search by dish name or code                                |
| Kitchen screen        | Three lanes (New, Cooking, Ready), so every order stays in view until pick up |
| Payment               | The "most used" payment design, inside billing (not a separate page)          |
| Table map             | Floor plan with seats per table, adjustable, plus a floor plan editor         |
| Owner's day (phone)   | First design                                                                  |
| Sold out items        | First design                                                                  |
| Staff check-in        | First design, with search by name or staff ID                                 |
| Add expense           | "Repeat a usual one" (Vijay left this choice to Claude)                       |

## Look

- The "clean" look: white cards with thin lines, black buttons, soft sage panels, no card shadows. Colours and sizes are in `packages/tokens` and in BUILD-NOTES "Look and spacing".
- Roomy layout: side menu with sections that fold, summary band, breathing space everywhere. Save room by arranging cards, not by squeezing them.
- Padding and spacing keep every screen separated and aligned (values in BUILD-NOTES).

## Rules

1. **No search in the top bar.** Every long list has a search icon at the right of its own heading row. It opens to the list's full width and filters only that list. Billing keeps its dish search box.
2. **Phone view is approved and must not change.**
3. **Desktop must fit about 1280 x 620** (a 1080p laptop at 150% scaling) with nothing cut off.
4. **Menu:** on computers and tablets the side menu shows sections and each section's pages show as tabs under the header; on phones the menu is a drawer with folding sections.
5. **One back button style:** a 36 px square button left of the page title, with a small "where you are" line above the title. On phones it replaces the menu button on child pages.
6. **New bill first:** a new bill starts by choosing table, token, parcel or delivery. Taking payment lives inside billing.
7. **Billing on computers:** the page itself does not scroll. The middle (open bills, quick keys) scrolls on its own and the bill panel stays fully in view with total and pay buttons always visible. Order type is a small dropdown in the bill header; Note, Discount, Split and Hold sit just above the totals.
8. **Bill lines:** a typed quantity box between − and +, on computers and phones.
9. **No visible scrollbars** anywhere. Scrolling still works; edges fade softly where more content is hidden.
10. **Settings pages:** two columns of cards that fill the width, like Backups, with a Save bar fixed at the bottom. Editors use main cards on the left and side cards on the right.
11. **Bill design and payslip design:** three-pane editors (sections, a live preview you can tap, settings).
12. **Real time like a chat app:** every device sees changes at once, with no refresh (BUILD-NOTES "Live updates").
13. **Works without internet:** devices on the restaurant Wi-Fi talk to the restaurant PC directly; the internet is only for the owner's remote access and cloud backups.

## Database (found while building 1.1, Prisma 7 on SQLite)

1. **Enum-like columns.** A Prisma `enum` on SQLite becomes a plain `TEXT` column with no CHECK, so the database would accept any text. We still use Prisma enums (they give typed values and become real enums if we move to Postgres), and we add the `CHECK (...)` by hand in the migration SQL, as the feature plan asks. A test (`tests/lib/db.test.ts`) proves a wrong value is refused.
2. **A rebuilt table loses its CHECK.** Prisma does not see CHECK constraints, so it reports no difference. Adding a column keeps them. But when a change makes SQLite rebuild a table (a column becomes optional, or its type or default changes), the new migration recreates the table without the CHECK. The rule: **when a migration rebuilds a table that has an enum-like column, copy the CHECK into that migration by hand.** `tests/prismaEnums.test.ts` fails if the CHECK is missing from the migrations, and a value list that no longer matches `packages/shared` fails the same test.
3. **Enum values live in two places** (`schema.prisma` and `packages/shared`). The same test checks they match.
4. **Event and SyncOutbox ids.** SQLite only counts upward on the primary key, so the `seq` number is the id of `Event` (and `SyncOutbox` uses a counting id too). They are append-only logs, so they have `createdAt` but no `updatedAt` or `deletedAt`. Every other table follows the rule.
5. **One setting row per key.** SQLite treats two empty `branchId` values as different, so the unique rule on `(branchId, key)` does not stop two business-default rows for one key. The settings service (1.7) must prevent it.
6. **Money columns (D4).** `Int` for prices. `BigInt` only where a report sum could pass about ₹2 crore, decided when a report needs it. No money column exists yet in 1.1.
7. **Driver version.** The Prisma adapter needs `better-sqlite3` 12.x, so the server pins 12.11.1. A newer major would install a second copy that the adapter does not use.
8. **Where the schema differs from the ER diagrams.** `NumberSequence` has `periodKey` where the diagram has `financialYear`, because the feature plan also restarts a series each day, and one column holds either. `Station.printerId`, `backupPrinterId`, `Event.userId`, `Notification.staffId` and `AuditLog.userId` are plain text until the Printer and Staff tables exist. Everything else follows the diagrams, including the `rateBp` name and the link from `Event` to `Device`.

## Live events (found while building 1.3)

1. **After-commit sending.** Prisma has no "after commit" hook, so `runInTransaction` (in `lib/transaction.ts`) collects callbacks and runs them once the transaction commits. `saveAndEmitEvent` uses it. A change that rolls back saves no event and sends nothing. A callback that fails is logged and does not fail the request, because the data is already saved.
2. **Event numbers.** `Event.seq` counts up across all branches, so one branch sees gaps in its own numbers. That is fine: a device only asks for "everything after the last number I saw". (Since decision 128 a device reloads on reconnect and asks for no numbers.)
3. **(Replaced by decision 128: a device reloads on every reconnect.) Catch-up answer.** `events.since` answers `{ events, hasMore, latestSeq }`. A device reloads its screen data when `hasMore` is true, or when its last number is higher than `latestSeq` (the server was restored from an older backup).
4. **Who is connected is not saved.** The list is sent as a `presence` message to the branch once joins and leaves settle: after a quiet second, at the latest 5 seconds after the first unsent change, and only when it differs from the last one. A device that connects gets the last list at once. It is the full list, not "joined" and "left" changes, so a lost message fixes itself with the next one, and each device shows once, by its newest connection (1.3b).
5. **(Replaced in 1.5, see Devices below.) Temporary socket sign-in.** Device and staff sign-in come in 1.4 and 1.5. Until then `lib/devSocketAuth.ts` trusts the branch id a device sends, and it **refuses every connection when `NODE_ENV` is `production`**. No module sends events yet, so nothing is exposed. 1.5 replaces it and deletes the file.
6. **Kinds of connected screen** are a fixed list in `packages/shared` (`CLIENT_KINDS`: counter, kitchen, captain, owner, token_screen, kiosk), so a typo cannot hide a device from the "who is connected" list. A new kind of screen adds a value there.

## Sign-in (found while building 1.4)

1. **D5 as proposed:** a PIN is 4 to 6 digits, a sign-in token lasts 12 hours (one shift), and there is no refresh token. After 12 hours the person signs in again.
2. **Lock.** Three wrong tries in a row lock the name for 5 minutes. The count and the lock live on the `Staff` row (`failedPinCount`, `pinLockedUntil`). The password sign-in uses the **same** counter, because the owner's password is reachable from the internet and the plan has no separate counter for it. Side effect: someone who guesses wrong passwords on purpose can lock that person's PIN for 5 minutes too. **Changed by decision 62:** the password has its own limits now and no longer touches the PIN counter.
3. **Hashing.** PINs and passwords are hashed with scrypt and a random salt (built into Node, no new library). A PIN has only 10,000 to 1,000,000 values, so the hash cannot protect it on its own. The lock is the real protection.
4. **Same answer for every failure.** A wrong PIN, an unknown name, an inactive or removed person and a missing PIN all answer the same 401, and a missing name takes as long as a wrong PIN, so nobody can find out who exists.
5. **The token carries the permissions** (as the plan says). So a person's permissions, or their removal, take effect at their next sign-in, up to 12 hours later. The device block in 1.5 is the way to cut a lost phone off at once.
6. **`JWT_SECRET`** is a new required setting (at least 32 characters, in `.env` and `docker/.env`). Changing it signs everyone out.
7. **The staff list for the PIN pad** ("a PIN pad with staff names") is not built here. Listing names must only work on an approved device, so it comes with device pairing in 1.5. For now the PIN sign-in takes a `staffId`.
8. **Assumed values:** `Staff.status` is `active` or `inactive` (the plan does not list them), and `payType` is plain text with default `monthly` until payroll decides its values.
9. **A migration that adds a link to an existing column rebuilds the table in SQLite,** and so dropped the `kind` CHECK on `Notification` here. I added it back by hand, and `tests/lib/db.test.ts` now tests every enum-like column on the finished database, so a lost CHECK fails the build.
10. **The lock counts the try before checking the PIN** (found by the first code review). The first version checked the lock, then did the slow PIN check, then counted the wrong try. A hundred guesses sent at the same moment all passed the lock check before any was counted, so a 4 digit PIN could be beaten. Now the try is claimed first, in one step that cannot be split, and only the first three tries get a real check. The rest are answered "locked" without being checked. A test sends 30 guesses at once and proves only 3 are checked.
11. **Accepted trade-offs from the same review.** (a) Someone who knows a staff id can lock that person out for 5 minutes by guessing wrong on purpose. We keep it, because the owner's phone and the kitchen are on the restaurant Wi-Fi and the lock is what protects a short PIN. Per-device limits come with device pairing (1.5). (b) A locked name answers differently from an unknown name, so it shows that the id exists. We accept this for a name only staff know. (c) A token cannot be taken back before its 12 hours end (see point 5).
12. **Money inputs need an upper limit.** The money helpers use ordinary numbers, which are exact up to about 9 quadrillion paise. The API schemas for prices, quantities and amounts must set a sensible maximum (for example ₹1 crore for one amount), so a typing mistake can never reach that. Each feature that takes money adds its limit.
13. **One agreed exception to "ORM only".** `lib/db.ts` runs four `PRAGMA` lines (WAL, busy timeout, synchronous, foreign keys) when the database opens. They are the only SQLite-only SQL in the app, they are constants, and a move to Postgres deletes them in that one file.

## Ids (UUID v7)

14. **Every id is a UUID version 7** (Vijay's rule). The first 48 bits are the time, so ids made later sort after ids made earlier: sorting or paging by `id` gives creation order, and the index stays in order instead of scattering like random v4 ids. In code, `newId()` in `@savora/shared` uses the npm `uuid` package (`v7`). In the database, every `@default(uuid())` is now `@default(uuid(7))` (Prisma makes the id in the app, so there is **no migration** and no SQL change). Rows made before this change keep their v4 ids, and every check still accepts them (both are valid UUIDs). `Event` and `SyncOutbox` keep their counting ids (point 4). `getIdCreatedAt(id)` reads the creation time back out of a v7 id.
15. **Why not `crypto.randomUUID()`.** It only exists on https pages and localhost, but staff open the web app over plain http on the restaurant Wi-Fi, so it would throw there. The `uuid` package uses `crypto.getRandomValues`, which works everywhere. The phone app needs a `getRandomValues` polyfill (`react-native-get-random-values`) when it is built.
16. **Sort by id for creation order, but only among v7 ids.** Rows made before this change (v4) and the fixed sample ids sort by their random bits, so on a database that already holds older rows, page by `createdAt` with the id as the tie-breaker. No real data exists yet, so for a new restaurant every id is v7. Among v7 ids, those made in one millisecond still come out in order (the package counts up inside a millisecond; a test makes 5,000 in a row and 200 through Prisma). `createdAt` can tie.

## Devices (found while building 1.5)

17. **The device secret travels in the `X-Device-Token` header** on REST calls, and as `auth: { deviceToken }` when a screen opens its live connection. (Answers the spec's open question about the header name.)
18. **Every kind of screen pairs the same way,** including a browser counter: scan the QR, or type the 8-character code shown on the main computer. (Answers the open question on web counters.)
19. **The main computer's own browser is not approved by default.** The owner signs in there with the **password**, which needs no device, makes a code, pairs the browser like any other screen and approves it. Password sign-in without a device is what stops anyone being locked out. (Answers the open question on the main computer.)
20. **A secret is 32 random bytes and only its SHA-256 is saved.** Random and long, so a fast hash is right (scrypt is for secrets people choose). A pairing code is 8 characters from 31 letters and digits (no 0, O, 1, I, L), saved as a hash too, works once, lasts 10 minutes. The claim is one `UPDATE ... WHERE usedAt IS NULL AND expiresAt > now`, so eight phones using one code together get exactly one device.
21. **A PIN sign-in belongs to a device.** The token carries `deviceId`. On every request with a token the server now also checks the database: the person is still active and not removed, and the device is still approved. So blocking a lost phone, or making a person inactive, works **at once** instead of after up to 12 hours. Permissions stay as they were at sign-in until the next sign-in (the earlier rule). The owner's password sign-in has no device, so it is not tied to one.
22. **Blocking cuts the live connections in the same moment** (`disconnectDevice` after the commit), and a blocked secret is refused on every route and on a new connection (403 `device.not_approved`). Declining a waiting device is the same as blocking it. A blocked device can be approved again (a phone that was found), as the shared device lifecycle says; its old secret then works again, so a phone that was stolen rather than lost should be paired again instead.
23. **A person of another branch cannot sign in on a device,** and gets the same 401 as a wrong PIN.
24. **The addresses in the QR** come from the settings `network.localUrl` and `network.tunnelUrl` (JSON text). Until the settings screen (1.7) exists, the local address is the one the owner is using and the tunnel address is empty.
25. **Audit and sync.** Join, approve, block, rename and making a code each write an `AuditLog` row and (except the code) a `device.changed` event in the same transaction. The join row has no person, because the code is the permission. No `SyncOutbox` row yet: sync is a later phase.
26. **The sample data has one approved counter** (`Sample counter`, a public secret in the code) so the sample people can sign in and `pnpm live:listen` can connect. `pnpm db:seed` puts it back to approved.

## Audit and numbering (found while building 1.6)

27. **One `writeAuditLog(tx, ...)` writes every audit row,** inside the transaction of the change. The devices module uses it. Before and after are JSON text, and a row never holds a secret, PIN, hash or pairing code.
28. **The year in a bill number can be the financial year (`26-27`), the date of the bill (`261222`, YYMMDD) or nothing,** as the approved prototype offers. The date part is my choice of format, because the prototype shows no example of it. The counter still never restarts daily. A format is refused unless its widest number (all nines) fits in 16 characters (`isBillNumberFormatAllowed`, in `packages/shared` so the settings screen and the server use the same check), so a payment never meets a number it cannot write.
29. **A number is taken with one upsert-and-increment statement** on `NumberSequence`, inside the caller's transaction (no gap when it fails, no repeat when two run together). `formatBillNumber` refuses a result over 16 characters or with a character outside letters, digits, `-` and `/`, because GST Rule 46 says so and a wrong number on an invoice is a legal problem.

## Settings (found while building 1.7a)

30. **A save writes the signed-in person's branch row.** A business-default row (no branch) is read as the fallback, but no route writes one until a second branch exists (Later). So the "one business-default row per key" guard comes with that, not now.
31. **A setting's version is 0 until the branch saves its own row.** A screen shows a business default or a built-in default as version 0, so its first save sends 0. Every save adds 1. A save with an old version, or a first save with any version but 0, is 409 `setting.changed_elsewhere`. This needed a `Setting.version` column (migration `setting_version`).
32. **The 409 carries the current setting in `error.details`.** The shared error body now has an optional `details`, and `AppError` an optional fourth argument, so any later 409 can show the screen what is there now.
33. **`tax.setup` gains `gstScheme`** (`regular`, `composition`, `none`), because the prototype's first-run setup offers the composition scheme. It answers that open question in the first-run spec. The defaults are my choice: regular GST, menu prices **without** tax (the tax is added on the bill), round off to the nearest rupee.
34. **Numbering defaults come from the prototype:** bills start with no prefix, use the financial year, 5 digits, restart each 1 April. KOTs start with `K` and restart every day. Setting the prefix to the branch code is the first-run setup's job.
35. **The address settings accept only `http://` or `https://`** (or empty), because phones are sent to them when they pair. A manager has `settings.manage`, so a manager can change them; say so if only the owner should.
36. **A stored value that no longer fits its schema falls back to the default** for the screens, so a hand-edited database cannot break every screen. The next save replaces it.
37. **Left out of 1.7 on purpose:** start-of-shift opening cash belongs to the shift item in billing (`billing-shift-and-day-close`), and the check that a tax rate used by an item cannot be removed arrives with the menu.

## Small fixes from the reviews (after 1.7a)

38. **The "PIN locked" answer carries `details: { minutes }`,** so every screen can fill the `{minutes}` of its own translation (it uses the `details` field added in decision 32).
39. **Blocking follows the device lifecycle like approving does.** Blocking an already blocked device is 409 and writes nothing, and a block only applies if the status is still what was read.
40. **A removed role signs nobody in,** and a token whose role was removed stops working on the next request, like an inactive person.
41. **`pnpm db:seed` runs only when `NODE_ENV` is really set to `development` or `test`** (the copied `.env` does that). An unset value no longer counts as development, so a fresh restaurant computer cannot get the public sample passwords by accident.
42. **A saved percent discount can be at most 100%** (10000 basis points), and **a price override needs a branch, an order type, or both** (with neither it would just be the variant's own price).
43. **Permissions are read from the database on every request,** not from the token. Taking a permission away, or moving a person to another role, works on their next request, not after up to 12 hours. This replaces the "permissions stay as they were at sign-in" part of decision 21. The token now only says who signed in and on which device. (The sign-in answer still lists the permissions, for the screens.)

## Business, branch and GST rates (found while building 1.7b)

44. **`GET /business` returns the business with the branch of the person asking** inside it (`IBusiness.branch`). A branch's own details are saved with `PUT /branches/:branchId`, and a branch id other than the caller's own is 404, so one branch cannot see or change another.
45. **Business, branch and GST rate saves replace the whole thing, and the last save wins.** The spec's bodies carry no version, so there is no 409 here (settings have one, decision 31). Two owners saving the same screen at once is rare, and the audit row keeps the before and after.
46. **GST rates belong to the business,** because the `TaxRate` table has no branch. Saving sends the whole list. A rate left out is soft-deleted, and sending its id again brings it back. A rate is 0 to 2800 basis points (28%), names are unique ignoring letter case, and at most 20.
47. **The logo upload (`POST /business/logo`) is left for the web screen item (W1),** which is the first thing that can send an image. The `Business.logo` column stays empty until then.
48. **`business.changed` is one live event with `kind`** (`business`, `branch` or `tax_rates`), so screens refetch what changed.
49. **The numbering preview needs `settings.manage`,** like the numbering screen it belongs to. A KOT series that restarts every shift shows 1, because the shift does not exist until billing is built.
50. **A save of the GST rates must keep at least one rate** (found by the 1.7b review: an empty list would remove every rate in one save). A restaurant that charges no GST keeps a 0% rate, which the menu can point at.

## Fixes from the 1.7b review

51. **Once a bill has a number, the yearly restart of bill numbers cannot be changed** (409 `setting.numbering_locked`). Changing it would start a new series at 1 and repeat numbers already on bills, and a repeated GST invoice number is a legal problem. A prefix, year or digits change is still allowed, because the series carries on. Until billing exists, no bill has a number, so the first setup is free.
52. **The `discount.limits` setting needs `role.manage` as well as `settings.manage`.** It decides what each role may give away, so a manager must not be able to raise their own limit. The check runs before the version check, so a person who may not save never sees the current value in a 409.
53. **A signed-in token only works on a device of its own branch,** and the sample data script also refuses when a sample person or role was removed or switched off, because it would bring the known sample login back.
54. **Errors are translated on the screen, never on the server,** with `translateApiError(language, body)` in `@savora/shared`: the code picks the text, and the plain text and number values in `details` fill its placeholders (`{minutes}`). Left for its own item: the checks in the shared schemas still send English sentences for `validation.failed`, so they need a code and values per field before the first form screen.
55. **`formatBillNumber` refuses a number below 1 or a fraction, and `getFinancialYear` refuses text that is not a date like 2026-12-22,** so `NaN` or `000-1` can never be printed on a GST invoice.

## First-run setup (found while building 1.7c)

56. **Setup needs a setup code that the server prints on the main computer each time it starts** (answers the open question in the first-run spec). Without it, anyone on the Wi-Fi, or anyone who reaches the Cloudflare address in the first minutes, could create the owner account. "Only from the main computer" does not work in Docker, where the browser's address looks like a network address. The code is 8 letters and digits, kept in memory, compared without timing differences and sent in the `x-setup-code` header. The status route is open and shows nothing sensitive.
57. **`Business.setupDoneAt` marks setup finished,** not a setting, so a person with `settings.manage` cannot reopen setup. The spec's "Setting setup.done" is replaced. The sample data script sets it, so the sample restaurant asks for no code, and the migration marks every business that already exists as set up, so a restaurant that upgrades is never asked for setup again.
58. **This version saves three steps: restaurant, tax and people.** Printers and the menu come with printing and the menu, and the service style with its own feature. Finish needs the restaurant, a saved tax setup and an owner with a password, and says which are missing in `details.missing`.
59. **Bill numbers start with the branch code,** the first 4 characters of it, as decision 34 asked. It is written only when no numbering is saved yet, or when the saved prefix is still the one setup wrote, so a prefix the owner chose is never overwritten.
60. **The people step makes the six default roles** with the permissions from `DEFAULT_ROLES` (a role that exists keeps its permissions), the owner with a username, an 8 character password and a PIN, and the staff with PINs. Saving it again keeps the same owner. A person who is still on the list (same name and role) keeps the same id and gets the new PIN; people no longer on the list are soft-deleted, so staff codes never repeat. The tax step makes a first rate: GST 5% for a registered restaurant, 0% "No GST" otherwise, and adds GST 5% if a restaurant that had none becomes registered.
61. **The setup code is not rate limited, and its length is 8 characters.** There are 31 to the power 8 (about 850 billion) codes, and the window is the minutes before the owner finishes setup, so guessing is not realistic. A lock after wrong tries would let anyone stop setup on purpose. Rate limiting of every secret that can be guessed from outside (password, PIN, pairing code, setup code) stays one separate item (**done in decisions 62 to 66: the setup code now has a limit that counts only wrong codes**). The code is printed through the normal log, because the console is where the person at the main computer reads it (in Docker: `docker compose logs`). The first save of the restaurant step is safe against a double submit because the database runs one write at a time.

## Limits on wrong tries from outside (found while building 10.3a)

62. **Wrong tries are limited per address, and a password is also limited per username.** Spec: `docs/specs/everyday-rate-limits.md`. Password sign-in: 10 wrong per address and 5 wrong per username in 15 minutes. Pairing code join: 10 wrong per address. Setup code: 10 wrong per address. This replaces the shared name counter for passwords (decision 36), so wrong passwords over the internet can no longer lock a person's PIN pad. The PIN keeps its name lock (3 wrong, 5 minutes) and its device lock (10 wrong, 15 minutes).
63. **Only wrong tries count, and a right answer gives back its own try.** A right answer never clears the other tries (the same lesson as the device lock), and a refused try is not counted. A try is claimed before the answer is checked, so a hundred guesses sent together get only as many real checks as the limit allows.
64. **The username limit counts names that do not exist too,** so a lock never tells a stranger which usernames are real. Names are counted in lower case, whatever letters were typed. **Accepted trade-off (found by the review):** anyone can send five wrong passwords for a known name, like `owner`, and block password sign-in for that name for up to 15 minutes, again and again. Remote password sign-in is the only thing blocked: the PIN at an approved device still works, and the lock never touches the PIN. Fixing it by counting per address and name together would let a person with many addresses guess without the name limit, so the name limit stays. A strong password is the real protection.
65. **The counts are kept in memory,** in a fixed 15 minute window per key. No table, no migration. A restart empties them; only someone who can restart the server could use that, and the database locks (PIN name, device) stay in the database.
66. **The address comes from `TRUST_PROXY`.** Empty (the default): the address of the connection. Set to the address of the Cloudflare Tunnel connector: the client address that proxy reports. Trusting a wider range would let anyone on the Wi-Fi invent an address, so it stays empty until the connector's address is known. **The Docker compose file sets it for you:** the tunnel connector gets the fixed address `172.28.0.10` on a fixed network, and only that address is trusted, so nobody on the Wi-Fi can invent one. Outside Docker, with it empty, everyone who comes through the tunnel shares one address, so the address limit then acts as one limit for the whole internet: safe, but one attacker can slow remote sign-in for up to 15 minutes. CORS and the body size limit stay in 10.3.

## Menu tables (found while building 2.1)

67. **The non-veg food type is spelled `non_veg`,** as the shared code, the sample restaurant and the tests already did. The spec and the ER diagram said `nonveg`; both are changed to match. It is one word in the database, a Prisma enum and a CHECK.
68. **The menu belongs to the business, so Category, MenuItem, ItemVariant and Translation have no `branchId`.** The spec says one menu for the business and the ER diagram has none. What differs by branch (prices, sold out) comes later in `PriceOverride` and `BranchItem`. The kitchen station of an item is a branch's station, so an item points to one branch's station for now; a second branch will need its own mapping, which belongs to the multi-branch work.
69. **A short code is stored in capital letters, and the menu service checks it is unique in the save.** The shared `shortCodeSchema` already allows only capitals and digits (1 to 8), so capitals-only gives case-insensitive matching. The check is in the service, inside the save's transaction, and not a database unique index, because a removed item must give its code back and Prisma cannot describe a unique index that skips removed rows (it would drop it at the next migration). SQLite writes one at a time, so two saves cannot both pass.
70. **Fields the spec needs that the data model table left out:** `MenuItem.description` and `photoPath` (the API turns the path into a URL), and `ItemVariant.isDefault` and `sortOrder` (the one shown first on the tile, and the order). The feature plan table and ER diagram are updated.
71. **`Translation` points at its owner by entity name and id, with no table link,** and is unique for each owner, field and language. Saving a language again changes its row, and bringing back a removed one revives the row, as settings do. `Category` and `MenuItem` use it first; add-ons and combos can later.
72. **The CHECKs are `foodType` in the three values, `pricePaise` of 0 or more, and `sortOrder` of 0 or more.** `Translation.language` has no CHECK, because the docs say 9 languages but never name them and the shared code has only English. The list is decided when the menu API (2.2) first validates it (see the question in the PR).
73. **Spec open questions, decided for now:** quick keys are the best sellers of the last 7 days worked out when the catalogue loads (the spec's proposal, so no table); favourites are not built in V1 (no table); a category has a colour only, as in the data model.

## Menu API (found while building 2.2)

74. **The nine menu languages are English, Kannada, Hindi, Tamil, Telugu, Malayalam, Marathi, Bengali and Gujarati** (`en kn hi ta te ml mr bn gu`, `MENU_LANGUAGES`). The docs say 9 languages but never name them; this is Claude's proposal for Vijay to confirm. A translation in another language is refused. Changing the list later needs no migration (decision 72).
75. **2.2 builds categories, dishes, translations and the catalogue; the photo upload is split out as 2.2b.** A photo needs a multipart upload and an image resizer (a new package, probably a native one), which deserves its own small PR. `photoUrl` is `null` until then.
76. **Categories nest at most 3 levels deep.** A category cannot move inside itself or its children. A move puts it last under the new parent. Removing one that still has dishes or sub-categories answers 409 `menu.category_not_empty`. Reordering sends all the live siblings in the new order, and anything else answers 409 so two people cannot silently overwrite each other.
77. **POST with an id that already exists answers 409, and on PUT the id in the path wins** over any id in the body. The device makes the id (decision on safe resends), so a repeated create must not make a second row. A resend of the very same create after a lost answer therefore shows 409 instead of the saved dish; the screen reads the dish again. The safe-resend helper (`runOnce`) is for sends that must happen once, like a kitchen send, and is not used for menu saves.
78. **`menu.changed` carries `{ kind: 'category' | 'item', ids }`.** The spec and the event catalogue said `{ itemIds }`; categories change too. Both are updated. The event is saved and sent for every branch of the business (each with its own number), because the menu is one for the business and, from 2.3, a price can be set for another branch.
79. **Until 2.3 and 2.4 the catalogue gives base prices and says every dish is available.** `quickKey` is `null` and add-ons and combos are empty. The shape is final, so the screens can be built against it. `version` is the number of the last `menu.changed` event.
80. **A GST rate that a live dish uses cannot be removed** (409 `tax_rate.in_use`). Without it a dish would point at a rate that no longer exists and billing could not work out its tax.

## Fault tolerance (from the ET365 error rules, checked in a full read of the server)

81. **A stray rejected promise is logged and the server carries on; an uncaught exception stops it cleanly with code 1.** Before this, one forgotten `await` or a failing socket join would have stopped the whole server in the middle of service, because Node's default is to exit. Docker restarts it (`restart: unless-stopped`). Code: `lib/processGuards.ts`. The rest of the server already followed the rules: every route and socket handler checks its input at the door, the middle layers have no try/catch, and every place with no Express above it (socket handlers, after-commit callbacks, the last-seen note, presence) catches and logs for itself.

## Menu photos (found while building 2.2b)

82. **The photo is sent as the request body, not as a multipart form.** The spec said multipart; the picture is the whole body, sent as any `image/*` type or `application/octet-stream` (some phones send a photo that way); what it really is gets decided from its content. It needs no extra upload package, the screens can send a file with one `fetch`, and the server never has to read a form. `DELETE /menu-items/:itemId/photo` takes it off.
83. **Every photo is re-made by the server.** It reads the real content (not the name or Content-Type), accepts only JPEG, PNG and WebP (an SVG can carry scripts and a GIF is not a photo), turns it the right way up, fits it inside 800 x 800 px without enlarging, saves it as WebP and keeps no camera data (where and with which phone it was taken). At most 8 MB and 50 megapixels. Each upload gets a new file name (`menu/<itemId>-<time>.webp`), so screens that kept the old picture show the new one, and the old file is removed. The name has a random part, so two uploads in one millisecond cannot share a file, and a half-written file has a dot name that `/media` never serves. A removed dish keeps its file (it is only soft deleted, and a photo is about 50 KB).
84. **Photos are kept in `MEDIA_DIR`** (default `./data/media`, Docker `/data/media` on the data volume, so backups take them with the database) **and are served under `/media` without a sign-in.** A picture tag cannot send a sign-in token, and a menu photo is what a customer sees anyway. The file names are not a list anyone can browse (no folder listing). Staff photos and ID proofs, which are private, will need a signed-in route when they are built; they must not go in this folder.
85. **`sharp` is the one new dependency** (a native module with prebuilt files for Windows and Linux, x64 and arm64; the Docker image is Debian, which it supports). Nothing in the server needs a compiler for it.

## Add-ons and prices (found while building 2.3)

86. **Takeaway has no price of its own: the parcel price is the one for both.** The plan said "parcel or takeaway", but the order types have only parcel, and a restaurant that wants a separate takeaway price can add the order type later (a price already takes any of the order types).
87. **An add-on takes the dish's GST rate,** as the spec's rules say. The tax of a line is worked out on the unit price plus its add-ons.
88. **(Replaced by decision 94.) Anyone with `menu.manage` could set prices and hide a dish for any branch of the business.** The menu is one for the business, so a branch manager can also change another branch's price. Only branches of the business are accepted (400 otherwise). A permission per branch can come with multi-branch (phase 4) if wanted.
89. **Group limits:** a group name and an add-on name up to 60 characters (the stored shape; the spec said 40), at most 40 add-ons in a group, at most 10 groups on a dish, at most 200 prices on a dish. The fewest picks cannot be more than the add-ons the group has (nobody could ever finish a line), and add-on names are not repeated within a group.
90. **A save of the pricing replaces all three lists.** A price is the size, branch and order type together, and the service keeps one for each (SQLite sees two nulls as different, so a table rule cannot). A hidden branch keeps its `BranchItem` row when the dish is shown again, because sold out (2.4) lives in the same row. Removing a size or a dish removes its prices; removing a group takes it off the dishes.
91. **Add-on names are in English only for now,** because the spec's body has no translations for them. The `Translation` table can hold them later (owner `addon`) without a migration.
92. **The check of what a guest picked is `checkAddonPicks` in `packages/shared`,** used by billing when it adds a line. The same add-on picked twice counts twice (two extra raitas), and an add-on from another group is refused.
93. **Every menu change is announced to every branch of the business, and a screen that shows the menu reloads on any `menu.changed`.** The `kind` and ids say what changed, so a screen may reload less. Removing an add-on group sends the group, and also the dishes that offered it. A save of a dish's pricing is last save wins, like the other menu saves (no version in the body).

## A branch manager works on their own branch (Vijay's answer to decision 88)

94. **A new permission, `branch.all`, means working on every branch; only the Owner has it by default.** A manager with `menu.manage` but not `branch.all` may set prices for, and hide a dish in, **their own branch only**. A price for another branch or for "every branch", or hiding in another branch, is refused with 403 `auth.forbidden` and nothing is saved. Their save never touches what the owner set for other branches or for every branch. Shared menu content (categories, dishes and sizes, add-on groups, which groups a dish offers, translations) is still changed by anyone with `menu.manage`, because it is one menu for the business. Other features that work by branch use the same permission when they are built. A screen may send back the whole list: entries for other branches that are unchanged are accepted and ignored, and only a real change to them is refused. When the server starts it gives the locked Owner role any permission it is missing (`lib/ownerPermissions.ts`), so a restaurant that was set up before `branch.all` existed keeps full access for its owner; it never removes a permission. Vijay also confirmed: takeaway is the same as parcel (decision 86), and an add-on takes the dish's GST rate (decision 87).

## Sold out and time-limited dishes (found while building 2.4)

95. **(Replaced by decision 98.) Dishes shown only at certain times (breakfast items, the combo editor's "When" and "Days") are not in version 1.** The data model has no field for them and the prototype's menu items screen has no control for them; the sold out switch covers a dish that is not served right now. They come with combos (2.5), where the combo editor needs them, as `availableFrom`, `availableTo` and `days` on the dish or combo, with a migration then. (Vijay left this to me; asked again in the pull request.)
96. **A dish never turns sold out by itself when its raw material runs out.** The plan says stock never blocks billing, so the menu items screen may show "Out of stock" beside the switch as information, and a person decides whether to switch the dish off.
97. **"Rest of today" ends at the next midnight in India time** (a fixed +05:30 offset, as for bill dates), saved in UTC; there is no day-close time setting yet, so a restaurant open past midnight switches a dish off "until turned on" or for one hour. `BranchItem` gets who and when the switch was last changed (`availabilityChangedById`, `availabilityChangedAt`), and an index on `unavailableUntil` for the one-minute check; a dish switched back on by the clock has no person. The list `GET /menu/availability` shows only the dishes that are off right now. A dish whose time has passed counts as available at once (in the list, the catalogue and the bill check), even before the one-minute job has run. Switching is for the signed-in person's own branch, with no `branch.all` exception, because the people who do it work at the counter or in the kitchen of that branch. `dish.availability` is sent to that branch only (not every branch, unlike `menu.changed`), and billing's `assertDishAvailable` is ready for the billing module to call.

## Combos (found while building 2.5)

98. **Serving times are in version 1 and get their own item, 2.5b** ("When" and "Days", for dishes and combos). Decision 95 left them out, but the feature plan marks them V1 (menu, item 4). They are a separate pull request to keep each one small. The catalogue will send the times and the screens and the bill check will decide with one shared helper, because no event is sent when a time window opens.
99. **A combo is a `MenuItem` with `isCombo` and one size** whose id never changes, so branch prices, hiding, sold out, photos and bill lines work as for any dish. It takes two things from its dishes: the veg mark is the strictest one (non-veg, then egg, then veg), worked out again when a dish changes, and the station is the first dish's (only a stand-in: each dish goes to its own station's ticket). Parts and options keep the order given (`sortOrder`), and `isOnSale` is a new column. A combo needs a fixed part or a group the guest must pick from, and cannot offer add-on groups.
100.  **One GST rate for the whole combo,** as worked example BE-09 does, not a rate for each dish in it. (Asked again in the pull request.)
101.  **An option can be picked once,** unlike an add-on, so a group cannot ask for more picks than it has options. The separate price is the parts plus the first option of each group at their own prices (base prices); the saving takes off the combo price and those options' extra charges, and can be below zero.
102.  **Sold out and hidden inside a combo:** a combo is greyed out when a dish always in it is sold out, or a group has fewer options left than its fewest picks. A sold-out option greys only that option. A dish hidden in a branch can still be sold inside a combo there; to stop that, hide the combo.
103.  **A dish or size that is in a combo cannot be removed** (409 `menu.used_in_combo`, naming the combos). The dish calls refuse to change or remove a combo (409 `menu.is_combo`), and the dish list leaves combos out.
104.  **A copy of a combo starts off sale,** with a new code made from the old one (`THL2`) and " copy" after the name. The photo, names in other languages, branch prices and hiding are not copied.

## Serving times (found while building 2.5b)

105. **A dish or combo has several named times and one set of days,** as the item editor's Availability card shows ("Lunch 12:00 to 3:30, Dinner 7:00 to 11:00", Monday to Sunday). Decision 95 said the prototype had no control for this; it does. Up to 6 times; none means all day. They are stored as `MenuItem.servingDays` (one bit a day, Monday is 1) and one `ItemServingTime` row per time. The combo editor's "Breakfast" and "Lunch and dinner" are for the screen to fill in times with; the server stores only times.
106. **Serving times are wall-clock times, not UTC moments** (India time, as in decision 97): `HH:MM`, the start included and the end not. An end before the start runs past midnight and belongs to the day it started, so Saturday 19:00 to 01:00 still serves at 00:30 on Sunday. A start equal to the end is refused. "Rest of today" for a sold-out dish still ends at midnight (decision 97), even while a time that runs past midnight is still going. They are one setting for the whole business, changed with `menu.manage`, and `serving` is required in the dish and combo save bodies.
107. **The catalogue lists everything and says when it is served;** screens hide what is not served now with `isServedAt`, and the server refuses it for a bill (409 `dish.not_served_now`). No job or event is needed. Sold out stays its own switch.
108. **A combo follows only its own serving times,** not those of the dishes in it, as with hidden dishes (decision 102). (Asked in the pull request.)
109. **Excel files are made with exceljs** (build plan D8), which Vijay chose over the smaller read-excel-file and write-excel-file. Only `lib/excel.ts` uses it, and never its streaming reader or writer: the reader unpacks files with a package (`unzipper`) that has a known path flaw. The `uuid` it brings has a flaw in a call exceljs does not make.
110. **The menu sheet has one row a dish,** with the size shown first; other sizes are on a Sizes sheet and branch or order type prices on a Prices sheet, so no price is written twice and a repeated code on the Dishes sheet is a mistake. Headings and the words in cells are English in every language, as import reads them. Money is in rupees.
111. **The export's ticks** follow the prototype: sizes and add-ons (on), branch and order type prices (on), the other languages (off). Combos are always listed, for reading only. The template is the dishes, sizes and prices with a Help sheet of the words to type.
112. **An unchanged cell leaves the field alone on import.** A cell that still says what the export would write for that dish keeps the dish's category, GST rate or station, even where the words fit two of them or another branch's station. A changed cell that fits two things, or none, is a problem row.
113. **Import makes a category that does not exist,** up to three levels, and the check lists it before anything is saved.
114. **Import never guesses a new dish's food type;** the row is a problem. GST rate and station may be left empty only when there is one to pick. An empty code is made from the name.
115. **Import only adds and changes.** A dish, size, price or translation that the sheet leaves out stays, an empty cell keeps the current value, and an empty price is a problem.
116. **A checked sheet waits in the server's memory** for 30 minutes, one for each person, and is worked out again inside the apply transaction. If the menu changed meanwhile, it must be checked again. The file is sent as the request body, like a dish photo. (Decision 172 keeps these steps and changes the sections and limits.)

## Reports, summaries and old data (Dec 24, 2026)

Talked through with Vijay in the project chat on Dec 24, 2026. The details
are in the specs [Report totals](specs/reports-summary-totals.md),
[Heavy jobs in worker threads](specs/everyday-heavy-jobs.md) and
[Keeping records and old years](specs/settings-records-and-archive.md).

117. **One Node process handles every request, socket and write.** Express and
     Socket.IO share one HTTP server and one thread. That is enough for a shop,
     because each request is short and waiting on the network or the disk does
     not block the thread. What blocks it is long synchronous work: a big loop,
     a large `JSON.stringify`, a report or PDF built in one go, or a slow SQLite
     query (Prisma's SQLite driver calls are synchronous). While that runs,
     billing, the kitchen screen and every phone wait. SQLite allows one writer
     at a time, and live events leave from the process that holds the sockets,
     so every write stays in this one process.
118. **Heavy reads run in a pool of 2 worker threads** (`worker_threads`):
     long reports, PDF and Excel exports and
     the rebuild of report totals. Each worker has its own read-only database
     connection and never writes the live database (only temp files or a new
     archive file); it sends its result back and the main
     process saves anything that has to be saved. Guards: 30 seconds at most
     per job (exports: 30 seconds per 10,000 rows, streamed to the temp file
     in pages, up to 200,000 rows in Excel and 10,000 in a PDF), one heavy
     job (a long report or an export over 10,000 rows) at a time with a
     short queue behind it (report totals jobs wait in their own line and are
     never refused), and a job that fails or runs out of memory ends
     that job only, never the server. Sized for the target PC (i7, 8 GB, 512
     GB): at worst about 3 GB in use (the main process plus the 2 pool workers,
     one bill PDF worker and one file job, 512 MB each), so the 8 GB leaves
     plenty of room.
119. **Report totals are kept in summary tables, one table per subject,** not
     one per dashboard: sales totals, item sales, GST by rate, and staff
     attendance. Every row has `branchId`, `grain` (`day` or `month`) and
     `periodStart`, then the totals; the unique key is `branchId` + `grain` +
     `periodStart` (+ `itemId`, `variantId` and the line's `categoryId`, the rate, or
     `staffId`). There
     are no year rows: a year is the sum of its 12 month rows. Rows count
     business days, so a shop open past midnight counts those bills on the day
     it opened, up to a cut-off hour that each branch sets (4 AM by default).
     Money in these tables
     is `BigInt` paise (decision D4), because a busy month can pass ₹2 crore.
     Why it pays, for a busy shop of 500 bills a day with about 5 lines each:
     a year is 182,500 bills and about 912,000 lines, against 365 day rows for
     the totals and about 36,500 item-day rows.
120. **One server function reads any date range, and a day is the smallest
     time step.** Whole months come from month rows, the days at each end from
     day rows, and today from live bills (today is not closed yet). Dashboards
     and reports only ask "from date A to date B", so custom date ranges work
     the same way. No report or filter works by the hour (Vijay, Dec 24), so
     sales by hour is gone from the sales report. Two reads of today stay, as
     they are not filters: the owner's today chart of sales by hour (from the
     prototype) and "same day last week up to now", both from one day's bills. Groupings the totals do not
     hold, such as by cashier, and the bills behind a row, read raw rows in a
     worker thread.
121. **Totals are filled once a day, and always rebuilt, never added to.** A
     bill's business day comes from the clock (before the branch's cut-off it
     is the day before) and is saved on the bill. Day close of the last open
     shift gives the day a first fill, and at the cut-off hour, when the day is
     over, the server rebuilds it again whether or not it was closed, which
     also picks up a late shift or a bill made after day close. Until then the
     current business day is read live. When the server starts it fills any
     days missed while it was off. Every filled day gets a row, even with no
     sales, so a missing row always means "not filled yet" (the `SalesTotal` day row is the marker, since the
     keyed tables can have no rows on a filled day). A rebuild deletes
     the day's rows and works them out again from the bills, so running it
     twice gives the same answer. A refund or change on a bill of an earlier
     day, or a fixed attendance row, marks that day for a rebuild, which runs a
     few seconds later with its month. GST rows are the exception to the
     business day: they follow the bill's invoice date, because GST months do; so do bill numbers, whose period, printed year and
     `financialYear` come from the invoice date, never the business day.
     Totals are not updated on every bill, to keep writes off the billing path.
     When the feature first ships, one backfill fills every past day.
122. **"Refresh report totals" for the times numbers look off.** The day close
     screen shows "Report totals up to date" or "2 days need refreshing" with
     Refresh now; a "Report totals" card in Reports settings shows the last
     day filled and the days marked for a rebuild, and refreshes one day or a
     range; dashboards show "Totals as of 24 Dec". A refresh runs in a worker
     with live progress ("Refreshing 12 of 30 days"), one at a time, and the
     dashboards update when it ends. A manager refreshes up to one year of
     their own branch; the owner any range, including a full rebuild. Every
     refresh is written to the audit log. It only rereads bills, so it can
     never change a bill, and it only covers days not yet archived, so
     archived years keep their totals.
123. **Live events are kept for 7 days** (first planned as 30; Vijay agreed
     to 7 on Dec 25 once devices stopped replaying events). Since no device replays events
     (decision 128), the `Event` table is only needed to number each push as
     it goes out and to look into a problem afterwards. A nightly job removes
     older rows in small batches.
124. **The live database keeps the current financial year and the 7 before
     it, as a sliding window.** Vijay first said 5 years. GST law asks for
     records to be kept for 72 months from the due date of that year's annual
     return (31 December after the GST year ends), up to about 7.75 years from
     the oldest bill, so 7 it is, with no shorter option. Whatever the start
     month, a year is archived only once every bill in it is past that GST
     limit; with an April start that is the January after the year leaves the
     window (bills made after midnight on 1 April, before the cut-off, belong
     to the new GST year), with another start month it can wait a few months
     longer. Years follow the owner's "Financial year starts in" setting
     (April by default, Vijay, Dec 24), which locks once the first archive file
     exists. GST bill numbers keep April to March whatever it says (D9).
     Bill lists and other screens that read raw rows do not reach past the
     window, except a year that has left it but waits for the GST limit before
     it is archived: its rows stay listable until its archive file exists. Summary rows are kept forever in the live database, so dashboards
     and year-on-year reports still cover every year.
125. **(Later) A year that leaves the window becomes one read-only archive
     file,** such as `savora-archive-2018-19.db`, with the same tables. Nothing
     is lost on the way: on the first night of the month after a year becomes eligible, a worker copies that year's
     rows into the new file; the server checks the row count of every table
     and a checksum against the live rows; the file goes up with the cloud
     backup and the server checks the copy is there; only then are those rows
     deleted from the live database, in small batches so billing never waits,
     and the freed disk space is taken back with SQLite's incremental vacuum.
     That needs `PRAGMA auto_vacuum = INCREMENTAL`, which only takes effect
     on a file with no tables yet or after one full VACUUM. Migrations create
     the tables before the server starts, so item 10.5 sets it and, once, runs a
     full VACUUM on any database whose `auto_vacuum` is not already incremental,
     during the update that brings 10.5: under `system.maintenance`, right
     after the update's backup, after checking there is free disk space for a
     second copy, and before the server listens. And
     `incremental_vacuum` joins the PRAGMA lines as an allowed exception to
     "ORM only", kept in one helper in `db.ts` that the archive job calls.
     Before stock movements are deleted, an opening balance movement is
     written for each material and branch at the start of the window, so
     stock balances and stock on a past date stay right. If any check fails,
     nothing is deleted and the owner is told. Summary rows
     are never moved. Every run is written to the audit log. The owner alone
     gets "View old records": pick a range (a missing file is fetched from the
     backup first), and only that owner's device switches to read only, with
     the banner "Viewing 2018-19 to 2019-20, read only" and no add, edit or
     delete; the rest of the shop keeps working on live data. The server
     enforces it with separate read-only routes and connections, and heavy
     reads run in a worker. Each archive keeps its schema version and is
     brought up to date when it is opened. Reports that span live and archived
     years open both and add the results; bill lists do not. The first year to
     archive comes about 8 years after a shop starts, so this is built much
     later but written down now.
126. **Not now: moving old data to a cloud server.** Splitting hot data on the
     mini PC from cold data in the cloud would break offline use for old bills
     (a refund or reprint fails when the internet is down), make reports join
     two sources, and add a second server to keep in step and pay for. The
     cloud stays a backup, never the source of truth. Look again if a shop's
     database passes about 20 GB (by our estimate a busy shop adds about 2 GB a
     year).
127. **Menu import takes at most 500 rows in one upload, in one step** (the
     one step is replaced by decision 172)
     (Vijay, Dec 24, and again on Dec 25 when the built import was put to
     him). Every row is checked first with the shared Zod rules. If any row is
     wrong, nothing is saved and the person sees each problem by row, to fix
     the sheet and upload again. A good upload is saved in one transaction
     (all or nothing), with one `menu.changed` event and one audit row. At
     this size the import is quick, so it runs in the main process, with no
     worker, batches, waiting sheet or undo. It replaced the 2000-row limit of item 2.6b.
     (Its one step, "nothing saved", "no waiting sheet" and dropping the
     check-then-apply steps are all replaced by decision 172.) Decisions 112 to
     115 still hold.

## Keeping the server from freezing (Dec 25, 2026)

Vijay's answers on the other spots that could block the one server thread.

128. **A device that reconnects reloads; it never replays missed events.**
     Replaying hundreds of events to each of 60 devices after a Wi-Fi drop
     could freeze the server for seconds. So on every reconnect (and on
     `system.restored`) a device waits a random 0 to 2 seconds so the devices
     don't all write and ask at once, sends its waiting outbox changes in
     order (an item refused with 409 waits for the person), and then,
     whatever the outbox result, reloads its screen's data from the normal
     routes. That
     reload stays light: the cached menu (decision 131), open and held bills,
     tables, today's numbers. The device rejoins the room before it reloads
     and holds the events pushed during the reload, then applies them in seq
     order on top of it, so a change made meanwhile is never lost. While
     connected, a device applies pushed events as they arrive. `events.since` goes away (build item 1.8). This replaces
     the catch-up answer (Live events point 3) and shortens how long events are
     kept (decision 123).
129. **Long file jobs run in their own worker.** Checking that a backup copy
     opens, compressing a backup and copying a year to its archive file read
     files of several GB, so each spawns its own worker, with no 30-second
     limit (it is ended only if it stops making progress for a minute), and
     ends it when done. The copy itself uses
     SQLite's online backup, which works in small steps; the yearly archive
     copy instead reads that year's rows and writes them into the new file in
     batches, because online backup copies the whole database.
130. **Payslip and bill PDFs are worker jobs,** like report exports (decision
     118), so a whole payroll run of payslips never blocks billing. Until the
     worker pool is built (9.2b), 6.4 and 8.5 make their PDFs on the main
     thread, so a long payroll run can slow billing in between.
131. **The menu catalogue is built once and kept in memory,** one copy per
     branch, order type and language, and cleared on any change that alters
     it (`menu.changed`, or `dish.availability` for that branch; it shows no
     tax rate or setting, and a change that adds one must clear it too). Then 60 devices reloading after a menu change cost one build,
     not 60.
132. **Ctrl K search uses indexes.** A bill keeps its counting number
     (`billSeq`) and its GST financial year (always April to March, whatever
     the owner's year setting) beside the printed bill number, because
     a format can have no year part or a date part and can change over time.
     Typed digits alone are looked up by `branchId` + `billSeq`, an exact
     match; a typed full bill number is looked up as it is through the unique
     `branchId` + `financialYear` + bill number key, once for each GST year
     still live. Every hit is listed with its date and full number. The no-repeat rule is the unique
     key `branchId` + `financialYear` + bill number. There is no starts-with
     match, because Prisma turns that into `LIKE`, which SQLite does not serve
     from an ordinary index. A customer is found by the last 4 digits of their
     phone through a `phoneLast4` column, or by the whole phone. Search never
     reads every bill.
133. **As few indexes as possible.** Each index makes writes slower and the
     file bigger, so a table gets only the indexes its real filters need:
     unique keys, day columns (`businessDay`, since a day is the smallest
     filter) and the few lookups the specs list. Small tables (menu, staff,
     tables, settings) get none beyond their keys. The list per table is in
     [rules/indexes.md](rules/indexes.md). A query slower than 50 ms is logged
     as a warning (timed in the server, nothing stored), so a missing index
     shows up in the logs.

## How phones reach the server (Dec 25, 2026)

Vijay asked how the phone app moves between the shop's own server and the
Cloudflare address without anyone noticing a delay. He chose the parallel check
while the logo shows, anyone in the branch connecting remotely, and local
HTTPS. How the mini PC's address is fixed at installation is left for the
installation talk.

134. **Pairing saves both addresses and who the server is.** The pairing QR
     holds the local address (`https://` with the mini PC's Wi-Fi address),
     the Cloudflare address, the server id (a UUID made at first start and
     kept in the `server.id` setting) and the fingerprint of the server's own
     certificate (decision 139). The phone keeps all four in secure storage.
     The server id lets the phone tell its own shop's server from any other
     machine at the same address, such as a router on someone's home Wi-Fi.
135. **The address is chosen once, while the app logo shows.** Expo's splash
     screen stays up until the choice is made, for 1.5 seconds at most. With
     no Wi-Fi (or wired network) the phone goes straight to the Cloudflare
     address and makes no local check. On Wi-Fi it checks the local and the
     Cloudflare address at the same time: if the local one answers within
     500 ms with the right server id, it is used; if not, whichever answered
     is used; if neither answers by 1.5 seconds the app opens offline and keeps
     its changes waiting (decision 128). Checking both together means a local
     check that hangs on the wrong Wi-Fi costs nothing. The chosen address is
     set once in one connection manager, and the API client and the socket
     both take it from there, so no screen knows or cares which one is in use.
136. **The phone's check is a light route of its own,** `GET /api/v1/hello`:
     no sign-in, no database call, it answers the server id and version in a
     few milliseconds. `/health` stays as it is for Docker and the updater,
     because it has to prove the database answers (Vijay left the choice of
     route to Claude).
137. **After the logo, switching happens in the background.** When the
     phone joins or leaves a network (Expo's NetInfo), or its socket drops,
     it runs the same check again. While it uses the Cloudflare address on
     Wi-Fi, it tries the local address again every 45 seconds, so walking into
     the shop moves it back. A switch closes the socket, opens it on the new
     address, then does what any reconnect does (decision 128: outbox, then
     reload). The screen changes only once the new address has answered, so
     nobody waits on a check.
138. **The header shows which way the phone is connected:** a small "In shop"
     or "Remote" marker, so staff know why things feel slower away from the
     shop.
139. **Anyone who belongs to the branch may connect remotely** (Vijay). There
     is no per-role limit on the Cloudflare address: an approved device and a
     staff PIN are still needed, and permissions decide what each person can
     do, wherever they are.
140. **Local connections use HTTPS with the server's own certificate.** The
     server makes a certificate at first start and keeps it in the data
     volume; the QR carries the fingerprint of its public key, and the phone
     accepts that one key on the local address and nothing else. Plain http on
     the shop Wi-Fi could be read by anyone else on it, and Android blocks it by
     default, so `usesCleartextTraffic` is no longer needed. The Cloudflare
     address keeps its normal certificate.
141. **A changed local address repairs itself.** The router can give the mini
     PC a new address after a restart. Then the local check fails, but the
     Cloudflare one answers; the phone asks `GET /devices/me` over Cloudflare,
     which carries the server's current local address, saves it and moves back
     to local on the next check, with no new pairing. The server also
     announces itself as `savora.local` on the Wi-Fi, so a phone can find it
     by name when the internet is down. Reserving the address in the router at
     installation is not decided: Vijay will discuss installation separately.
     (Answered Dec 25 by decision 151: no reservation is needed.)

## Focus mode (Dec 25, 2026)

142. **Focus mode gives a few screens the whole display, and leaves without a
     reload** (Vijay agreed, Dec 25). It hides the side menu, the header and
     the browser's own bars; the screen itself, its data and the live
     connection stay mounted, so entering and leaving is instant and nothing
     on a bill is lost. On the web it uses the browser's full-screen feature;
     on Android it hides the status and navigation bars. Five screens have
     it: billing at the counter, the table map and owner today (exit free,
     owner today is optional, for a TV or office tablet), and the kitchen
     screen and the token screen (exit needs a manager's PIN, so cooks and
     customers cannot wander into other screens). Settings, reports, staff and
     stock keep the normal layout, because they are form screens that need the
     menu. The exit is a small corner button that fades after a few seconds
     and comes back on a tap or a mouse move, plus Esc on a keyboard; on the
     two locked screens a 2-second press on it asks for the PIN, and Esc only
     leaves the browser's full screen, never focus mode. A device can
     be set to start in focus mode, so a kitchen screen opens straight into it.
     Spec: [Focus mode](specs/everyday-focus-mode.md).

## Installation and updates (Dec 25, 2026)

Vijay asked that nobody has to set anything up by hand at the shop, that the
first install comes by email, and that later versions arrive on their own. He
chose a native Windows install plus Docker on Linux ("Native + docker"). These
decisions answer the installation questions left open in decision 141, in
[Connecting](specs/everyday-connection.md) and in
[Focus mode](specs/everyday-focus-mode.md). Specs:
[Installation](specs/everyday-installation.md),
[Savora cloud](specs/everyday-savora-cloud.md),
[Updater](specs/everyday-updater.md),
[Counter app](specs/everyday-counter-app.md),
[Phone and counter app updates](specs/everyday-app-updates.md).

143. **No setup by hand at the shop** (Vijay). Every step that used to need a
     visit is done by the installer, the box image or the Savora cloud: no
     router settings, no terminal commands, no `.env` file to fill, no
     Cloudflare sign-in, no browser certificate warning and no kiosk setting.
     The owner opens an email, runs one installer (or plugs in a box we supply),
     says yes to Windows' own admin prompt, and finishes the first-run setup on
     the phone or at the counter.
144. **The first install comes as an email with a download link and a one-time
     install code, not a zip attachment** (Vijay agreed). Mail services limit
     attachments to about 25 MB, the server package is a few hundred MB, and
     mail scanners often block zip files that hold an installer. The email holds
     the link to a small installer, the install code, the link to the phone app
     on the Play Store and a support contact. The **install code** ties the
     install to the shop's account in the Savora cloud, which is how the tunnel
     and the backups get set up with nobody typing anything else. It is
     different from the **setup code** of decision 56, which the main computer
     makes at each start for the first-run setup.
145. **One code, two packagings** (Vijay: "Native + docker"). The same server
     build, with the same version number and from the same release, ships as a
     native Windows install for a shop's own Windows PC, and as a Docker image
     for Linux boxes. Docker on Windows is not used: it needs Docker Desktop,
     WSL2 and virtualisation switched on in the BIOS, starts only after someone
     signs in, often fails with nobody on site, and cannot easily see the shop's
     Wi-Fi address that the phones need (feature plan, Deployment).
146. **On Windows the server runs as a Windows service with Node and SQLite
     bundled inside.** A small signed installer downloads the full package,
     checks its signature and checksum, and installs the server as a service
     that starts at boot with nobody signed in. It also adds the firewall rule
     for the shop's network, keeps the PC from sleeping, announces
     `savora.local`, installs cloudflared and the updater as two more
     services, installs the counter app (decision 153) and opens the first-run
     setup.
     Details are in [Installation](specs/everyday-installation.md).
147. **On Linux the containers use host networking.** The app container runs
     with `network_mode: host`, so the server sees the box's real Wi-Fi address
     (for `/devices/me` and the pairing QR) and can announce `savora.local`. On
     both platforms the server listens on three ports: HTTPS on port 3443 for
     the shop's network (decision 140); plain HTTP on `127.0.0.1:3000`, only for
     cloudflared on the same machine (the public address); and plain HTTP on
     `127.0.0.1:3002`, the internal port for the health check, the updater and
     the setup code for the counter app on the same PC, which the tunnel never
     forwards to. Keeping the internal routes on their own port matters because
     a request through the tunnel also arrives from `127.0.0.1`, so the address
     alone can't tell them apart. The wrong-try limits trust only the loopback
     address as the proxy (`TRUST_PROXY=loopback`), and the Compose file's fixed
     `172.28.0.0/24` network goes away.
148. **Boxes we supply ship ready.** A mini PC we send carries one disk image:
     Linux, Docker, the Savora server, the updater and cloudflared. Before it ships, an install code for the shop (valid 90 days) is put on that
     box's own disk, so on its first start with internet it claims itself and
     gets its tunnel. Every secret is made on that first
     start (machine id, sign-in token key, server id, certificate), never baked
     into the image, so two boxes from the same image never share a key. With a
     screen attached the box shows the setup QR; with no screen, the owner opens
     the setup link from the email on the phone.
149. **The Savora cloud is a new part of the system, run by us.** It keeps the
     shops' accounts and install codes, sends the install email, makes each
     shop's Cloudflare tunnel, publishes releases and decides which shop gets
     which version, takes the health report each main computer sends, and stores
     the encrypted backups. It never holds bills, customers or staff data in
     readable form: backups are encrypted on the main computer before they
     leave. The restaurant keeps working with the cloud down; only remote access
     setup, updates and cloud backups wait. Spec:
     [Savora cloud](specs/everyday-savora-cloud.md).
150. **The tunnel is made by the Savora cloud through Cloudflare's API, under
     our Cloudflare account and our domain.** At activation the cloud creates a
     named tunnel for the shop, points a hostname at it and sends the main
     computer only that tunnel's token. The hostname is one level under our
     domain with a random short name (like `k7m2qx.<our domain>`), never the
     shop's name, so addresses can't be guessed, and one level keeps it under
     Cloudflare's free certificate for the domain. The owner never sees
     Cloudflare. This replaces the "sign in to Cloudflare, pick the domain"
     steps on the remote access card; a shop's own domain is Later.
151. **No IP reservation in the router** (answers decision 141). The main
     computer announces itself as `savora.local` on the Wi-Fi, reports its
     current address in the cloud health check, and gives it to approved phones
     in `GET /devices/me` (decision 141), so a new address after a router
     restart repairs itself.
152. **The certificate is pinned by its key, not by a name or an address, and
     travels with the backups.** The local certificate's key is what the phone
     (decision 140) and the counter app check, so a changed IP or the
     `savora.local` name never breaks it. The certificate, its key and
     `server.id` are part of every backup (encrypted with the rest), so a
     restore on a new computer keeps every phone and counter paired.
153. **Counter PCs use a small Savora desktop app (Tauri), not a browser.** It
     loads the web app from the main computer through a small connection inside
     the app that accepts only the pinned key, picks the local or Cloudflare
     address with the same rules as the phone (decision 135), starts when
     Windows starts, and opens straight into focus mode for screens that use it
     (decision 142). This settles the browser certificate warning and the kiosk
     auto-start in one go. A PC that drives a kitchen TV or a token screen uses
     the same app, paired as that kind of device. The owner can still open the
     Cloudflare address in any browser. Spec:
     [Counter app](specs/everyday-counter-app.md).
154. **Considered and not chosen: a public certificate for each shop under our
     domain** (the way Plex does it). It would need no special handling in the
     apps, but the phone has to look the name up on the internet first, so with
     the internet down the shop's own Wi-Fi would stop working unless every app
     kept a fallback. The pinned certificate (decision 140) works with no
     internet, so it stays.
155. **Windows downloads are code-signed.** Windows warns about an installer
     from an unknown publisher and SmartScreen may block it, which a shop owner
     would read as a virus. So the installer, the server package, the updater
     and the counter app are signed with a code-signing certificate bought
     before shops install it themselves (a yearly cost; the key has to live on a
     hardware token or a cloud signing service). The release file has its own
     signature (decision 165), and the counter app's own updater has its own key
     (decision 163).
156. **One release pipeline makes every package.** A version tag on `main` makes
     CI build, from the same commit, the Docker image, the signed Windows
     package and the counter app, upload them, and publish a signed release file
     (version, file addresses, checksums, the oldest phone app it accepts,
     notes) to the Savora cloud on the trial channel. Moving a release to every
     shop is a separate step (decision 164).
157. **A small updater runs beside the server, not inside it.** It is our own
     (not Watchtower), because it must ask the server whether it is safe, take
     the backup, run the migrations and roll back. On Windows it is a second
     Windows service; on Linux it is a small container with access to Docker. It
     checks the release file once a night and when the owner taps "Check now".
     This answers the "updater container or Watchtower" question in
     [Updates](specs/settings-updates-and-remote-access.md). Spec:
     [Updater](specs/everyday-updater.md).
158. **An update runs only when it is safe, never in the middle of service.**
     All of these must hold: the business day is closed (or past its cut-off,
     decision D12), no bill is open or held, no KOT is waiting, no restore,
     backup or heavy job is running, and the time is inside the branch's update
     window (11:30 PM to 6 AM by default, a branch setting). The owner can also
     tap **Update now**; with open bills it warns that billing pauses for about
     3 minutes. If it is never safe, the update waits and the owner is reminded;
     nothing is forced.
159. **Every update follows the same steps, and undoes itself on any failure.**
     (1) Download in the background and check the checksum and the signature.
     (2) Stop taking changes and tell every device to pause
     (`system.maintenance`). (3) Take a database snapshot on the computer; its cloud copy uploads in the
     background. (4) Swap: on Windows the new
     version goes into its own folder and the service points at it; on Linux the
     new image tag is pulled and the container recreated. (5) Run the
     migrations, then the health check and a short self-test. (6) Tell devices
     to reload (`system.updated`). If any step from (4) fails, the updater
     switches back to the previous folder or image, restores the snapshot,
     starts the old version and tells the owner. The server refuses changes from step (2) until the update or the rollback is
     done, so nothing saved can be lost. A version that failed, or that the owner
     went back from, is not installed again by itself.
160. **Migrations add first and remove a version later, so going back never
     needs old data back.** A release may add tables and columns, but a column
     or table that the previous version reads is removed only in a later
     release. So the previous version runs on the new database, and a later "Go
     back to the previous version" swaps only the program and keeps every bill
     written since. The snapshot is restored only when the update itself fails,
     before anyone has written to the new version.
161. **An update survives a power cut.** The updater writes each step to a small
     state file before it starts it. On the next start it reads the file and
     either finishes the update or rolls it back, and never leaves two versions
     half in place. The UPS (feature plan, Power) makes this rare.
162. **Phones update on their own, and the server accepts one app version
     back.** Small JavaScript changes reach phones through Expo's over-the-air
     updates; changes to native code go through the Play Store.
     `GET /api/v1/hello` also returns the oldest app version the server accepts;
     an older phone shows "Update the Savora app" with the Play Store button.
     The server keeps the previous app version working for one release, and a
     phone that is newer than the server hides what the server can't do yet, so
     the night the main computer updates nobody is locked out.
163. **The counter app is a thin shell and updates itself rarely.** Because it
     loads the web app from the main computer, the screens always match the
     server's version and update with it. Only the shell (window, pinned
     connection, start-up) updates, through Tauri's built-in updater with its
     own signing key, at start or after day close, never with a bill open on it.
164. **Releases roll out in stages.** Each release goes first to the trial
     channel (a few shops Vijay picks), then to every shop, in steps by
     percentage if he wants. From the cloud he can pause a release, mark a
     version bad (shops on it are offered the fix or the version before), and
     mark a release as a stepping stone that older shops must pass through
     first.
165. **The release file is signed and can't be replayed.** The updater accepts a release file only with a valid signature from CI's
     release key, with a version higher than the one installed (unless the owner
     chose to go back), and with a statement under 7 days old that the cloud
     signs with its own key. The cloud can say a release is still current, but
     cannot sign code. A stale or tampered file is refused and the owner is told
     when it last checked.
166. **Reinstalling or moving to a new computer keeps the shop's data and
     pairings.** The installer finds an existing data folder and keeps it. On a
     new computer, a new install code for the same shop offers to restore the
     latest cloud backup (with the certificate and `server.id`, decision 152);
     the cloud then moves the tunnel to the new computer and stops the old one.
167. **Uninstalling keeps the data unless the owner asks otherwise.** The
     uninstaller takes a last backup, removes the program, services and firewall
     rule, and leaves the data folder unless the owner ticks "Also delete all
     Savora data", which warns twice.

## More than one server, later (Dec 24, 2026)

168. **Version 1 stays one server.** The restaurant runs one server and one
     SQLite database on its mini PC. The database can hold more than one branch
     of the business, and Socket.IO keeps a room per branch (`branch:<id>`) in
     that server's memory, which is how a menu change reaches each branch's
     devices. Branches that each run their own PC and database, as the feature
     plan's multi-branch design describes, need the separate "Multi-branch
     sync" item (`SyncOutbox`), not a shared server.
169. **We will not set up Redis, now or later** (Vijay, Dec 25). It would be
     one more service to install, watch and update on every computer. If more
     than one server ever has to share one database (a very big restaurant, or
     many branches on one central server), the database moves to Postgres
     first, and how live events cross the servers is chosen then, without
     Redis. Socket.IO's Postgres adapter (`@socket.io/postgres-adapter`) is
     the first thing to look at; this is a pointer, not a choice.
170. **Modules keep sending through one place,** so that later choice changes
     one file and no module: `saveAndEmitEvent` calls `emitToBranch`, and a
     blocked device is cut off only through `disconnectDevice`
     (`lib/events.ts`, `lib/realtime.ts`).
171. **Things to check at that step:**
     - **A lost link between servers.** A device's own connection stays up, so
       it does not know it missed anything. When a server's link to the others
       comes back, every device is told to reload (decision 128).
     - **Live pushes can arrive out of order** from two servers, and an older
       one must not overwrite a newer record. A device needs a way to tell
       which is newer, for example the record's `updatedAt`.
     - **Ids that only count up.** Postgres takes an `autoincrement` number at
       insert, so two transactions can commit out of order. `SyncOutbox` is
       read as "everything after the last id" and would skip a row, and the
       reload of decision 128 orders held events by `seq`. A counter per
       branch, taken under a lock, is one way out.
     - **Anything kept in one server's memory** stops being shared: the
       wrong-try limits, the first-run setup code and the cached menu
       catalogue (decision 131), which every server has to drop on a change.
     - **Who is connected after a server dies.** Its devices leave no "gone"
       message, so the list needs a refresh now and then.
     - **Load balancer.** Use WebSocket only, or sticky sessions.
     - **Same secrets on every server:** `JWT_SECRET`, `server.id` and the
       certificate, or a phone moved to another server is refused.
     - **SQLite-only parts** (the adapter and WAL in `lib/db.ts`, online
       backup, vacuum, the workers' read-only connections) are replaced.

## Menu import in three sections (built in 2.6d, Dec 25, 2026)

172. **The import checks first and shows three sections: Ready, Warnings and
     Errors** (Vijay). Ready and Warnings rows are imported when the person
     presses Import; Errors rows never are, and nothing has to be ticked to
     leave them out. This replaces the one step and the "nothing saved if any
     row is wrong" of decision 127. The rest of 127 holds: 500 rows in one
     upload, counted across the Dishes, Sizes and Prices sheets, and files up
     to 1 MB. A menu too long for that downloads its template in parts.
173. **What is a warning** (Claude's pick): a category the import will make, a
     price that at least doubles or halves, a changed food type and a renamed
     size. Each is something that can be meant, or can be a typing mistake.

## The sample menu and the first kitchen (built in 2.6c, Dec 25, 2026)

174. **The sample menu is 48 vegetarian South Indian dishes, and only for an
     empty menu** (Claude's pick). Breakfast, dosa, rice, meals, snacks,
     sweets and drinks, one size each, with prices to edit. All are veg, so a
     pure-veg shop can start with it as it is. Over a menu that has even one
     dish it changes nothing, so it can never reprice the owner's dish. The
     rate is GST 5% when the shop is registered, else 0%, made if missing, and
     the dishes follow when the scheme is changed during setup. First-run setup
     offers it as the `menu` step, which setup can finish without.
175. **Every branch has a "Main kitchen" station from the start** (Claude's
     pick). A dish needs a station, so saving the restaurant in setup makes
     one, and a shop that starts with an empty menu can add dishes too. Other
     stations and their printers come with item 3.2.

## Screens only ever get saved data (built in 1.12, Dec 25, 2026)

176. **Reads have their own read-only connection, and writes wait their
     turn** (Claude's pick of how). With one connection, a read made while a
     transaction was open saw rows not saved yet, and a write made then joined
     that transaction and was lost if it rolled back, although it had answered
     as saved. Now a read outside a transaction goes to a second connection
     that cannot write, so it never waits and sees only saved data. A write
     outside a transaction waits behind the open one. Inside a transaction, use
     the transaction: a write on the plain client waits for it, so the
     transaction times out and rolls back while that write is saved alone. A
     queued transaction waits up to 10 seconds. The extra connection and its `PRAGMA query_only`
     live in `lib/sqliteAdapter.ts`.

## Who the server is (built in 1.9, Dec 26, 2026)

177. **`server.id` is a business-wide setting row, made at first start,** that
     no screen can change, so it is in every backup with the data (decision
     152). Until a phone app is released, `/hello` answers `minAppVersion`
     `0.0.0` and an empty `features` list. If the internal port is taken,
     the server logs it and carries on, as billing does not need it (Claude's
     picks).

## The certificate and the local address (built in 1.9, second part, Dec 26, 2026)

178. **How the certificate and the local address are made** (Claude's picks,
     under decisions 140, 141 and 152).
     - The key is ECDSA P-256. The certificate is valid from 2020 to 2049, so a
       box whose clock is wrong still works, and names only `savora.local`,
       `localhost` and `127.0.0.1`: the apps check the key, not the name.
     - The fingerprint is the SHA-256 of the public key (SPKI DER) as 64
       lower-case hex characters. The counter app shows the first 16.
     - A lost certificate is made again for the same key, so pairings survive.
       A lost or damaged key, or a certificate of another key, stops the server
       with the reason: a new key made quietly would cut off every device. So
       does a key other users of the computer can read and the server can't
       restrict.
     - Key and certificate are in `CERT_DIR`, readable by the server alone,
       and never inside a folder that is served. Windows has no such file
       rights, so the installer closes the data folder to other users (10.7).
     - The local address is the typed `network.localUrl`, else the Wi-Fi
       address the computer finds (virtual and VPN adapters passed over), else
       the address the request came to if it is a private one. It is always
       `https://` with `HTTPS_PORT`. A typed address turns off the self-repair
       of decision 141, so leave the setting empty unless the computer can't
       find its own.
     - A taken HTTPS port is logged and tried again, like the internal port, so
       billing on the server keeps running.
     - Virtual and VPN adapters are passed over by name. A Hyper-V adapter counts
       when it is how the PC reaches the network.
     - The plain http port now listens on `127.0.0.1` unless `HOST` says
       otherwise. Docker keeps `0.0.0.0` inside the container until 10.2, but
       the compose file publishes port 3000 on the box's `127.0.0.1` only, so
       the shop Wi-Fi never reaches plain http (security review, 29 Dec 2026).
     - The pinning proof on an Android phone moves to M0, which has the app
       (Vijay). 1.9 proves in a test that another key is refused.

## savora.local (built in 1.9, third part, Dec 26, 2026)

179. **The server answers `savora.local` itself, with `multicast-dns`** (Vijay
     agreed to it in place of `bonjour-service`, which announces every network
     adapter, does not follow a changed address and can throw on a network
     error).
     - It answers with the Wi-Fi address of decision 178 (the typed one only when
       it is this computer's own), on IPv4 only. The address is checked every
       10 seconds, and the socket is reopened every 5 minutes so an adapter that
       reset does not leave it silent.
     - The `_savora._tcp` service carries the server id and `HTTPS_PORT` and
       points to a name of this box alone, `savora-<last 8 of the id>.local`,
       so two shops' boxes on one network can be told apart.
     - The library is never given a record to read: one small packet with a
       broken record made it use gigabytes and end the server. Only questions
       are passed to it.
     - It is off when `HTTPS_HOST` is not `0.0.0.0`, and says so in the log.
     - It answers only senders with a private or link-local address, and repeats
       back only its own names. A network error is logged once, tried again, and
       never stops the server.
     - On in production only (`ANNOUNCE_LOCAL_NAME`), so a developer's computer
       does not claim the name. Off where the server can't find its Wi-Fi
       address (Docker until 10.2).

## Focus mode on the server (built in 1.10, Dec 26, 2026)

180. **How a device's focus mode start and the locked exit behave** (Claude's
     picks, under decision 142).
     - `startsInFocus` is on for a new `kitchen` or `token_screen` device.
       Changing a device without naming it keeps it, unless the kind changes,
       which brings the new kind's default.
     - The exit needs an approved device but no sign-in, and any kind of device
       may call it: the lock belongs to the screen being shown.
     - It uses the same PIN check and locks as signing in. A right PIN of
       someone without `device.manage` is refused and not counted as a wrong
       try. Each exit is written to the audit log; no live event is sent.

## Setup from the install, server side (built in 1.11, Dec 26, 2026)

181. **How the server hands out the setup code and pairs the first device**
     (Claude's picks, under decisions 143 to 148).
     - `/setup/local-code` and `/setup/qr` are on the internal port only, and
       answer only when the `Host` is `127.0.0.1` or `localhost`, so a web page
       on that computer can't read the code by DNS rebinding.
     - The QR's `localUrl` is null when the computer has no Wi-Fi address.
     - A device sent with `/setup/finish` can only be `owner` or `counter`, is
       saved in the same transaction as the finish, and records the owner as
       who approved it. Its token is never stored: if the answer is lost, it is
       paired as usual.
     - Device platforms gain `desktop`, for the counter app.

## Floor plan, server side (built in 3.1, Dec 26, 2026)

182. **How the floor plan is saved** (the first two are Vijay's answers; the
     rest are Claude's picks).
     - A table's size comes from its shape: square 140 by 110, round 100 by
       100, long 210 by 110.
     - Each area's plan is 1000 by 600 units.
     - The layout has its own version number on the branch, raised by each
       save. A time of last change would not do: guests sitting down change
       table rows and would make every open editor old.
     - Table names are unique in the branch ignoring letter case. Seats are 1
       to 12 for every shape (the prototype stops round tables at 6).
     - A removed area or table that is sent again comes back.
     - At most 20 areas and 300 tables.

## Printers and stations (built in 3.2, Dec 26, 2026)

183. **How printers and stations are saved** (Claude's picks).
     - Stations are saved as a whole list, with a version on the branch so an
       old screen can't remove what someone else added. One with dishes can't
       be left out, and at least one stays.
     - Anyone who may set up printers or manage the menu may read the
       stations, not only the kitchen.
     - A USB address is `/dev/usb/lp0` style or a printer name, never a path.
     - A printer that a station uses, as main or backup, can't be deleted. Any
       printer can be linked, whatever its role, so the counter printer can be
       the kitchen's backup.
     - A network address must be a private IPv4, saved with port 9100 when
       none is typed.
     - A new event, `printer.changed`, not `setting.changed`, whose payload is
       for settings keys. It carries ids only, never an address.
     - The test print answers `ok: false` and connects to nothing until
       printing is built (6.1).
     - At most 20 printers and 20 stations in a branch.

## Start of shift (built in 4.1a, Dec 26, 2026)

184. **One cash drawer a branch, and opening comes early** (the first is
     Vijay's answer; the rest are Claude's picks).
     - Every counter shares one drawer, so a branch has one open shift.
     - Opening a shift moved from 4.9 into 4.1a, because a new bill needs an
       open shift. Day close stays in 4.9.
     - There is no last float until day close exists, so the comparison with
       it, the note it then requires and the owner's notification come with
       4.9.
     - `shift.opened` reaches every device of the branch, so it carries no money
       and no note (Vijay's answer). A counter asks `GET /shifts/current` for the
       cash, which needs `payment.take`; Owner today reloads its own report.

## Opening a bill (built in 4.1b, Dec 26, 2026)

185. **How a new bill is opened** (Claude's picks).
     - The device makes the bill's id (D6), and the same id sent again answers
       the saved bill, even after the shift has closed.
     - Token and parcel bills share one number series. It starts at 1 and
       starts again at midnight until 4.9 brings the day's cut-off hour; the
       first number and the daily restart are settings that come with service
       style.
     - The dropdown's "Takeaway" is a parcel (decision 86).
     - `bill.*` events carry no customer phone, name or address, because they
       reach every screen. Token screens and kiosks get no live event at all until
       their own narrow streams are built.
     - A table's `currentOrderId` stays a plain column: making it a link means
       rebuilding the table, and the order already links to the table.

## Adding a dish (built in 4.1c, Dec 26, 2026)

186. **Kitchen screens get no bill messages** (Vijay's answer). `bill.*` and,
     later, `payment.*` events carry amounts, so they go to counter, captain
     and owner devices, not to kitchen screens, token screens or kiosks. This
     replaces "they reach every screen" in decision 185.
187. **How a dish is added** (Claude's picks).
     - 4.1c is two changes: dishes with sizes first, then add-ons and combos.
       Until then a combo, or a dish that needs an add-on, is refused.
     - A dish with one size is named alone; with more, "Filter Coffee, Small".
     - Without regular GST (composition or not registered) the line's tax rate
       is 0, so the bill has no tax (rule BE-16).
     - A bill keeps the GST scheme, price mode and round-off it was opened
       with, so changing the tax settings only affects new bills.
     - The answer to adding a dish shows the customer's details only with
       `bill.create`, as reading a bill does.
       (Replaced by decision 193.)
     - A line id sent again answers the bill as it is now, even if the dish has
       sold out or the bill has closed since.

188. **Add-ons and combo choices on a bill line** (Claude's picks).
     - Every add-on group offered on the dish is checked, also when nothing is
       picked from it, so a minimum can't be skipped.
     - An add-on is listed once with a quantity, and counts that many times
       towards the group's maximum.
     - Add-ons and combo extras are part of the line's unit price, so they are
       multiplied by the quantity and taxed at the dish's rate (BE-09, BE-10).
     - A picked dish with more than one size is named with the size.
     - A pick also keeps the size sold, because the combo editor can point the
       same option at another one.
     - A wrong pick is 400 `validation.failed` with `details.problem`.
     - A line keeps what was picked. A combo's fixed dishes are not copied; the
       kitchen ticket work (KOT creation) decides that.

189. **Changing and removing a line** (Claude's picks).
     - Quantity and note are set to absolute values. A change that is already
       there, or removing a removed line, answers the bill and writes nothing,
       even on a closed bill.
     - Once any dish on a line is sent, its note can't change and its quantity
       can't go below what was sent (409 `line.sent`), because the kitchen has
       it. More can still be added to the line.
     - More of a line is checked like adding the dish: its size, add-ons and
       combo picks must still be offered, and a pick is checked for the size it
       was sold with. New rules on a group (a new minimum) are not applied to a
       line already on the bill. It keeps the price it was sold at.
     - Lowering, a note or removing works also when the dish has sold out.
     - Removing the last line leaves the bill open and the table taken.

190. **Service style** (4.1e).
     - Vijay: delivery bills are offered in all three styles. "Ask for guests"
       means a token bill asks the guest count and saves it.
     - Claude's picks: until saved, the style is Both, so nothing is refused.
       The server takes a guest count on a token bill also when the option is
       off. Held table bills stop tables being turned off; open token bills do
       not stop tokens being turned off.
     - The next token is one after the last, or the first number if higher.
       Switching restart daily continues from the highest token given today
       (the first number if none), not from an old count in the other series.
     - Pay first and token screen are only saved until their features come.

191. **Open bills, hold and resume** (4.2).
     - Vijay: a captain can add to a held bill, and the chip shows only
       "Held".
     - Claude's picks: a billed or cancelled bill answers 409 `order.closed`,
       a held one asked to hold 409 `order.not_open`, and one that is not held
       asked to resume 409 `order.not_held`. A repeated Hold is refused, not
       accepted quietly.
     - The list gives the table, token and customer name, not an English
       label, so each screen words it in its own language.

192. **Table plan, seating and moving** (4.3).
     - Vijay: 4.3 builds the plan, seating and moving; each other colour comes
       with the item that causes it (4.6 to 5.3). A table turns eating on the
       first KOT sent. Served is a button that marks ready food picked up.
       Joining tables is not in V1.
     - Claude's picks: a move carries the old table's colour with it. It
       sends a request id, so a resend moves nothing and answers the bill as
       it is now. It names the table left and the table taken: a bill already
       at the new table is answered as it is, and a bill no longer at the old
       one answers 409 `order.moved`, so an out-of-date screen can't undo
       another device's move. A held bill can move. A bill with no table answers 409
       `order.no_table`. In the counts, "busy" is ordering, eating or food
       ready, apart from wants bill and late.

193. **Customers on a bill** (4.4).
     - Vijay: 4.4 builds the customer part; visits and points come with
       payment (4.7), with using them, and reversing them with cancel (4.8). One point per ₹100 of the total with GST, off until the
       owner turns it on. Points are used as a discount, ₹1 each. The name is
       optional.
     - Claude's picks: the customer and the guest name on the table plan show
       only with `customer.manage`, so a captain does not see them; a
       delivery's details also show with `bill.create`. A typed name never
       replaces a saved one. A delivery's phone can be changed, not removed
       (409 `order.delivery_needs_phone`). Events and audit rows carry the
       customer's id only. The usual dish counts bills, not plates, and a tie
       goes to the latest. The seed guard does not count customers, so the
       sample can be seeded again after trying a delivery.

194. **Discounts** (4.5).
     - Vijay: without a PIN, the owner may give anything, a manager 50% or
       ₹1,000, a cashier 10% or ₹100. A person's limit covers all the
       discounts of a bill together. A manager may type their PIN on any
       approved device. Using points moves to payment (4.7), where the points
       are first kept.
     - Claude's picks: a discount belongs to the order, and its amount is
       worked out from the lines, not stored (the bill saves it when issued).
       Dishes added
       after a percent discount: decision 195.
       A flat amount above what it comes off is refused. Raising, lowering or
       removing a dish is refused (409 `discount.remove_first`) if the discounts
       would become a bigger share of the bill than the person making the change
       may give; an earlier approval does not count. More of a dish with its own
       percent may still reach that percent. First-run setup saves the limits; a
       shop set up earlier saves the setting once.

195. **A large percent discount stays at its rupees** (Vijay, Dec 30, 2026).
     A percent above the smallest percent limit of any role (the cashier's,
     10%) takes off no more than it did when it was given.
     The same cap applies to a
     small percent that takes the bill's discounts together past that limit,
     and capped discounts together may not pass their approver's limit when
     dishes are removed. A limit of 0% for any role caps every percent. Bills already open at the
     update keep their uncapped discounts (no shop runs it yet). Dishes added later
     are never refused; a manager's PIN gives the discount again on the new
     total. A percent within that limit keeps covering new dishes.

196. **Bills** (Vijay, Dec 29, 2026). The GST bill number is given at payment;
     a copy printed before that has none. All order types share one number
     series. A bill before 4 AM counts in the day before (D12 and decision 119
     stand); `billing.rules.businessDate` is not used and goes with 4.9. Built
     with it: the bill keeps the table's label, each discount keeps what it took
     off, and a branch needs its FSSAI number before its first bill.

197. **Security fixes before bills and tax** (from the security review of
     29 Dec 2026, the checklist's "before 4.6" group). Vijay asked for them in
     one pull request. Where his docs left a choice, Claude took the safer one,
     marked below.
     - Docker publishes the plain http port only on the box's `127.0.0.1`
       (decision 178).
     - A PIN sign-in token works only with the `X-Device-Token` of the device
       it was made on (401 otherwise). The owner's password token names no
       device and works from anywhere, as before.
     - Sign out (`POST /auth/sign-out`) raises `Staff.tokenVersion`, which
       every token carries. Claude's pick: one number per person, so sign out
       ends every token of that person on every device, not only the one on
       this screen. It is simpler than a list of ended tokens and the same call
       later ends tokens on a PIN or password change.
     - A counter, captain or owner phone connects live only with a signed-in
       person's token, as the live updates spec already said; kitchen screens
       stay device-only. Claude's pick for the rooms: `bill.*` and `payment.*`
       go to `bill.create`, `device.changed` to `device.manage` and the device
       itself, the rest to the whole branch. The connection is cut when the
       token ends or the person signs out. A role change reaches a connection
       when it reconnects (role editing, 8.x, will cut it).
     - `GET /settings` answers what the person may see: every role's discount
       limits only with `role.manage`, others their own role's; network
       addresses only with `settings.manage` or `device.manage` (others get the
       default and `hidden: true`). Their `setting.changed` carries no value.
     - The menu editor's reads (`/categories`, `/menu-items`, `/menu-items/:id`,
       `/combos`, `/combos/:id`, `/addon-groups`) and `/menu/export` need
       `menu.manage`; billing, captains and the kitchen read
       `/menu/catalogue` and `/menu/availability` on `menu.view`.
     - The person approving a device sets its kind (`POST
/devices/:id/approve` needs `{ kind }`); what a phone asked for when it
       joined is only shown as a suggestion. Claude's pick: no new column, the
       asked-for kind is kept in `kind` while the device waits, since a waiting
       device can do nothing with it.

198. **The pre-bill** (4.6).
     - Claude's picks, for Vijay to confirm: only a table bill is refused for
       dishes not yet sent, as payment refuses it; a token or parcel paid first
       goes to the kitchen only when paid. A held bill is refused. A late table
       stays red, as late ranks above wants bill.

199. **Taking payment** (4.7, Vijay, Dec 30, 2026). A card reference is
     optional. A split is cash plus UPI only, with no split by guests. A refund
     is only a bill cancel.
     - Vijay: every dish is sent to the kitchen before the bill or pre-bill,
       delivery included, except on a token or parcel with pay first on. This
       replaces the table-only pick of 198.
     - Claude's picks: a resend of a payment id answers 200. Payments that do
       not add up answer 409 `payment.amount_mismatch`, not 400. The bill
       keeps the device it was paid on. A resend is compared on the money only. A
       card reference with a whole card number is refused. Visits and points follow in their own
       pull request.

200. **Using customer points** (4.7, Vijay, Dec 30, 2026). "Use points" takes
     the whole balance, or only what the bill needs, with nothing to type. Used
     points do not count towards anyone's discount limit.
     - Claude's picks: points come off after every discount and before GST. The
       bill keeps the balance and point value seen at the tap, and payment
       refuses points already spent elsewhere. The minimum is checked at the
       tap only. A change of customer takes the points off. Only the owner may
       change the points rule. Spending points on one bill lowers them on the
       customer's other running bills. Points tapped before the rule was turned
       off are still honoured.

201. **Cancelling a bill** (4.8, Vijay, Dec 30, 2026). The money is always
     given back the way it came, never carried to the corrected bill. A paid
     bill of any day may be cancelled. The reasons are the owner's list in the
     billing rules, for paid and unpaid bills. "Cancel and copy" carries no
     discount or points, and a table bill whose table is taken is copied as a
     parcel. This drops the settings `billCancelMaxDaysBack` and
     `cancelledBillMoney`.
     - Claude's picks: "Other" needs a note. Cash comes out of the open shift;
       with none open a plain cancel still saves, but a copy needs a shift. A
       copy keeps the old prices and tax settings and takes a new token.
