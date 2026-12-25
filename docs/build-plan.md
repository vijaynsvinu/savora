# Build plan

How we build Savora version 1: the server first, then the web app, then the phone app. This plan turns the [feature plan](feature-plan.md) and [build notes](BUILD-NOTES.md) into an ordered list of small pull requests. Vijay approved it, and the decisions in section 8 are recorded as they are made.

## 1. How we work

**Branches.** `main` is only for releases. `develop` is the parent branch. Every item below is one child branch off `develop` and one pull request into `develop`, which Vijay reviews and merges. Details are in the `savora-git-workflow` skill.

**Size.** One pull request is one reviewable slice, about 400 changed lines or fewer (not counting lockfiles, generated files and migrations). A bigger item is split into the slices shown in the tables.

**Definition of done for every server pull request** (there is no screen to look at yet, so we prove it another way):

1. `pnpm format` and `pnpm check` pass.
2. Automated tests cover the rules in the slice (money, tax, state changes, permission checks, error codes). The test setup (Vitest) comes in Phase 0.
3. A request file `docs/api/<module>.http` has a working example call for each new endpoint, so Vijay can try it by hand.
4. Every state change writes an audit row (where the plan asks) and emits its live event inside the same transaction.
5. The matching function is added to `packages/api-client` and the schemas to `packages/shared` in the same pull request, so the web and phone apps get typed calls from the first day.
6. New settings are in `loadEnv()` and `.env.example`. `docs/BUILD-NOTES.md` lists any new live event.
7. A guide in `docs/features/`, in the folder that matches the code (a module `apps/server/src/modules/menu/` gets `docs/features/server/modules/menu.md`), says in plain words what the feature does, how Vijay can try it step by step (what to do, what he should see, what must be refused), what the tests already cover and what is not built yet. It is added or updated in the same pull request, and listed in `docs/features/README.md`.
8. The feature's spec in `docs/specs/` was followed, and any change from it is written back into the spec, its flow diagram and its data flow diagram in the same pull request (and its row in `docs/specs/README.md` shows the status).
9. A migration only adds tables and columns. A column or table that the previous release still reads is removed only in a later release (decision 160), so going back to the previous version runs on the new database and keeps every bill written since.

**Rules that never bend** (from `CLAUDE.md`): money in paise, quantities in thousandths, tax in basis points, times in UTC, UUID ids, `createdAt`/`updatedAt`/`deletedAt` on every table, `branchId` on branch data, ORM only, build only what is marked V1.

**Code review check** (decided). Vijay reads plain-words summaries and tries features with the guides in `docs/features/`, and does not read every line of code. So each pull request has a check, **"Code review done"**: it is red until Claude has run `/code-review` on the latest commit, posted the findings and added the label `code-reviewed`. Any new commit removes the label. Details are in the `savora-git-workflow` skill.

**Review loop** (decided). Vijay reviews and comments on GitHub. Before starting any new item, and at the start of every session, Claude checks every open pull request for new comments and requested changes, and fixes them as new commits on that pull request's own branch, then pushes and summarises what changed for each comment. While a pull request waits for review, the next item may be built on top of it (one deep only): its pull request uses the waiting branch as its base, and is retargeted to `develop` once the first one is merged. Reading comments needs the GitHub command line tool signed in (see `savora-git-workflow`), or Vijay pasting the comments.

**Merge order for the first three pull requests:** skills (`chore/add-claude-skills`), then this plan (`docs/build-plan`), then `chore/prettier-print-width-80`, because the last one reformats every file that exists.

## 2. The order, at a glance

| Part                        | What it delivers                                                                        | Pull requests (about) |
| --------------------------- | --------------------------------------------------------------------------------------- | --------------------- |
| **Phase 0** Ground work     | Tests, shared money and tax maths, i18n scaffold, decisions locked                      | 5                     |
| **Server**, Phases 1 to 10  | A complete, tested API with live events, printing, backups and reports                  | 45 to 50              |
| **Web**, Phases W0 to W9    | Counter, kitchen, back office and settings screens from the prototype                   | 40 to 45              |
| **Mobile**, Phases M0 to M5 | Captain, owner, staff and kitchen phone screens, with offline orders                    | 15 to 20              |
| **Cloud**, Phases C1 to C4  | The Savora cloud: install codes and email, tunnels, releases and health, backup storage | 4                     |

The server phases follow the build order in `CLAUDE.md`: schema, sign-in and setup, billing with menu and kitchen and printing, then inventory, staff, expenses and reports.

## Where we are

Tick a box when the item is merged into `develop`. Claude ticks it in the pull request that finishes the item, so a box shows as ticked once that pull request is merged. Items with no tick are not started or not finished.

**Phase 0: ground work**

- [x] 0.1 `chore/add-claude-skills`
- [x] 0.2 `chore/prettier-print-width-80`
- [x] 0.3 `chore/test-setup`
- [x] 0.4 `feature/shared-money-and-tax`
- [x] 0.5 `feature/shared-base`
- [x] 0.6 `chore/ci-develop-and-templates`

**Phase 1: foundation**

- [x] 1.1 `feature/db-core-schema`
- [x] 1.2 `feature/server-base`
- [x] 1.3 `feature/live-events`
- [ ] 1.3b `feature/presence-debounce`
  - Added after 1.3 was merged. Build it before billing (Phase 4), when many devices start to connect.
- [x] 1.4 `feature/auth-schema-and-pin`
- [x] 1.5 `feature/device-pairing`
- [x] 1.6 `feature/audit-and-numbering`
- [x] 1.7 `feature/settings-and-setup`
  - Settings, business and tax rates, first-run setup are built. The service style and the opening cash of a shift come with their own features.
- [ ] 1.8 `feature/reconnect-refresh`
  - Added Dec 25, 2026 (decision 128). Build it before billing (Phase 4).
- [ ] 1.9 `feature/connection-check`
  - Added Dec 25, 2026 (decisions 134 to 141). Build it before M0. Also takes the three ports of decision 147 and the app version fields in `/hello` (decision 162).
- [ ] 1.10 `feature/device-focus-mode`
  - Added Dec 25, 2026 (decision 142). The server side of focus mode. Build it before W0.
- [ ] 1.11 `feature/setup-from-install`
  - Added Dec 25, 2026 (decisions 143, 147, 148). The new first-run setup routes, after 1.9 (they use its ports, certificate and `server.id`). Build it before W1 and M0.

**Phase 2: menu**

- [x] 2.1 `feature/menu-schema`
- [x] 2.2 `feature/menu-items-api`
  - Categories, dishes with sizes, translations, the catalogue and `menu.changed`. The photo upload is split out as 2.2b.
- [x] 2.2b `feature/menu-photos`
- [x] 2.3 `feature/menu-addons-prices`
- [x] 2.4 `feature/menu-availability`
- [x] 2.5 `feature/menu-combos`
- [x] 2.5b `feature/menu-serving-times`
- [x] 2.6 `feature/menu-export`
- [x] 2.6b `feature/menu-import`
- [x] 2.6d `feature/menu-import-review`
- [ ] 2.6c `feature/menu-sample`

**Phase 3: tables, stations and printers (configuration)**

- [ ] 3.1 `feature/floor-plan`
- [ ] 3.2 `feature/stations-and-printers`

**Phase 4: billing (the heart of the app, reviewed slowly)**

- [ ] 4.1 `feature/orders-core`
- [ ] 4.2 `feature/orders-open-hold`
- [ ] 4.3 `feature/tables-status`
- [ ] 4.4 `feature/customers-and-points`
- [ ] 4.5 `feature/discounts`
- [ ] 4.6 `feature/bills-and-tax`
- [ ] 4.7 `feature/payments`
- [ ] 4.8 `feature/bill-changes`
- [ ] 4.9 `feature/shifts-and-day-close`
- [ ] 4.10 `feature/tokens-and-captains`
- [ ] 4.11 `feature/search`
  - Added Dec 25, 2026 (decision 132). The Ctrl K search route, after 4.4 and 4.6. Build it before W1.

**Phase 5: kitchen**

- [ ] 5.1 `feature/kot-create`
- [ ] 5.2 `feature/kot-lanes`
- [ ] 5.3 `feature/kitchen-alerts`

**Phase 6: printing and WhatsApp**

- [ ] 6.1 `feature/print-escpos`
- [ ] 6.2 `feature/print-backup-fallback`
- [ ] 6.3 `feature/bill-whatsapp`
- [ ] 6.4 `feature/bill-design`

**Phase 7: inventory**

- [ ] 7.1 `feature/inventory-schema`
- [ ] 7.2 `feature/purchases`
- [ ] 7.3 `feature/recipes-and-deduction`
- [ ] 7.4 `feature/wastage-and-count`
- [ ] 7.5 `feature/low-stock-costing`

**Phase 8: staff**

- [ ] 8.1 `feature/staff-profiles`
- [ ] 8.2 `feature/shifts-and-roster`
- [ ] 8.3 `feature/attendance`
- [ ] 8.4 `feature/leave`
- [ ] 8.5 `feature/payroll`
- [ ] 8.6 `feature/activity-log`

**Phase 9: expenses and reports**

- [ ] 9.1 `feature/expenses`
- [ ] 9.2 `feature/cash-book`
- [ ] 9.2b `feature/report-workers`
- [ ] 9.2c `feature/report-summaries`
- [ ] 9.2d `feature/report-totals-refresh`
  - Added Dec 24, 2026 (decisions 117 to 122). Build them before the reports that read them (9.3 to 9.6).
- [ ] 9.3 `feature/reports-sales-tax`
- [ ] 9.4 `feature/reports-stock-staff`
- [ ] 9.5 `feature/reports-profit`
- [ ] 9.6 `feature/reports-export`

**Phase 10: running it for real**

- [ ] 10.0 `feature/cloud-link`
  - Added Dec 25, 2026 (decisions 143, 148, 149, 151). The main computer's side of the Savora cloud. Build it first in Phase 10, because backups, updates and remote access all talk to the cloud through it.
- [ ] 10.1 `feature/backups`
- [ ] 10.2 `feature/updates-and-tunnel`
- [ ] 10.3 `feature/server-hardening`
- [x] 10.3a `feature/server-rate-limits` (the rate limit part of 10.3, done early; CORS and body size limits stay in 10.3)
- [ ] 10.4 `feature/event-pruning`
- [ ] 10.5 `feature/records-window`
- [ ] 10.6 `feature/release-pipeline`
- [ ] 10.7 `feature/windows-package`
- [ ] 10.8 `feature/linux-box-image`
- [ ] 10.9 `feature/counter-app`
  - Added Dec 25, 2026 (decisions 143 to 167). Build 10.0 to 10.2 and 10.6 to 10.9, with C1 to C4, before the first shop installs Savora (10.1 and C4 hold the cloud backups that a restore on a new computer needs, decision 166).

**Decided, built later** (so nothing is forgotten). Each line is built with the item named; its pull request follows the decision.

| What                                                                                                       | Decision   | Built with                              |
| ---------------------------------------------------------------------------------------------------------- | ---------- | --------------------------------------- |
| Focus mode: billing, tables, owner today, kitchen and token screens ([spec](specs/everyday-focus-mode.md)) | 142        | server 1.10; W0, W3, W4, W7; M0, M2, M3 |
| Bill search by number: `billSeq` and the GST financial year on `Bill`, with their keys                     | 132        | 4.6                                     |
| Customer search by the last 4 digits: `phoneLast4`                                                         | 132        | 4.4                                     |
| Ctrl K search over those indexes: the route, then the screen                                               | 132        | 4.11, then W1                           |
| Worker threads for heavy jobs; the menu export, built in 2.6 on the main thread, moves into one            | 118        | 9.2b                                    |
| Payslip and bill PDFs as worker jobs; 6.4 and 8.5 make them on the main thread first, like the menu export | 130        | 6.4 and 8.5, moved in 9.2b              |
| Report totals, and refreshing them                                                                         | 119 to 122 | 9.2c, 9.2d                              |
| A device's half of reconnecting: wait 0 to 2 s, send the outbox, reload, hold pushes meanwhile             | 128        | W0 and M0                               |
| Old indexes on small menu and staff tables are dropped when those tables next change                       | 133        | the next pull request that changes them |
| Slow-query warning: any query slower than 50 ms is logged                                                  | 133        | 1.8                                     |
| Yearly archive files and "View old records"                                                                | 125        | after version 1                         |

**Web phases**

- [ ] W0 App shell
- [ ] W1 First-run setup, settings basics (business, tax, service sty
- [ ] W2 Menu screens
- [ ] W3 Tables floor plan, floor plan editor, and **Billing**
- [ ] W4 Kitchen screen (three lanes, station filter, make-now total)
- [ ] W5 Inventory screens
- [ ] W6 Staff screens
- [ ] W7 Expenses, cash book, reports, owner dashboard, exports
- [ ] W8 Bill design and payslip design editors, remaining settings (
- [ ] W9 Polish

**Cloud phases** (the Savora cloud, decision 149)

- [ ] C1 `feature/cloud-base-and-installs`
- [ ] C2 `feature/cloud-tunnels`
- [ ] C3 `feature/cloud-releases-and-health`
- [ ] C4 `feature/cloud-backup-storage`

**Mobile phases**

- [ ] M0 Expo shell
- [ ] M1 Captain
- [ ] M2 Kitchen on a phone, ready alerts, notifications
- [ ] M3 Owner's day, sold-out items, add expense, stock (market buy
- [ ] M4 Staff
- [ ] M5 Hardening

## 3. Phase 0: ground work (before any feature)

| #   | Branch                           | What                                                                                                                                                                                                                                | Size |
| --- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 0.1 | `chore/add-claude-skills`        | The skills pull request that is already open. Merge it first.                                                                                                                                                                       | done |
| 0.2 | `chore/prettier-print-width-80`  | Decided (D1). Prettier `printWidth` 80, reformat the files that exist, and remove the `// prettier-ignore` workaround from the skills and the template. Done last of the three docs and skills pull requests, once they are merged. | S    |
| 0.3 | `chore/test-setup`               | Vitest in the workspace, a `pnpm test` script, CI runs it, one sample test.                                                                                                                                                         | S    |
| 0.4 | `feature/shared-money-and-tax`   | In `packages/shared`: paise, thousandths and basis-point helpers, GST split into CGST and SGST, tax-inclusive and tax-exclusive prices, round-off, bill totals. Heavily tested.                                                     | M    |
| 0.5 | `feature/shared-base`            | Permission keys, order and status unions, live event types, error codes, id and UTC time helpers, the i18n scaffold (English file and a `t()` helper).                                                                              | M    |
| 0.6 | `chore/ci-develop-and-templates` | CI also runs on pushes to `develop`, `CODEOWNERS`, and `docs/api/` folder with the `.http` convention.                                                                                                                              | S    |

Money and tax come first because every module depends on them and a mistake there is expensive.

## 4. Server phases

Folder layout and the pattern for a module are in the `savora-project-rules` skill. The first module sets the pattern, so Phase 1 is reviewed more closely than the rest.

### Phase 1: foundation

| #    | Branch                        | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Size |
| ---- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 1.1  | `feature/db-core-schema`      | Prisma schema for Business, Branch, TaxRate, Station, Setting, Event, SyncOutbox, AuditLog, NumberSequence, Device, Notification. First migration, `lib/db.ts` with WAL.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | M    |
| 1.2  | `feature/server-base`         | `AppError`, `errorHandler`, request logging, the shared error body, `/api/v1` mounting, graceful shutdown.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | S    |
| 1.3  | `feature/live-events`         | `saveAndEmitEvent`, Socket.IO rooms per branch, `events.since` catch-up, presence (who is connected).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | M    |
| 1.3b | `feature/presence-debounce`   | Who is connected is sent once per branch after joins and leaves settle (about one second), not on every join and leave. Details below the table. Before Phase 4.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | S    |
| 1.4  | `feature/auth-schema-and-pin` | Staff, UserAccount, Role, RolePermission tables. PIN and password sign-in, short-lived JWT with permissions, three-wrong-PINs lock for 5 minutes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | M    |
| 1.5  | `feature/device-pairing`      | Device approval flow, device tokens, pairing QR payload (local and tunnel addresses), block a lost device. `requirePermission` middleware.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | M    |
| 1.6  | `feature/audit-and-numbering` | `writeAuditLog`, bill, KOT and token numbering (financial year and daily series), tested for gaps and races.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | S    |
| 1.7  | `feature/settings-and-setup`  | Settings API (business, branch, tax rates, service style, token options), first-run setup endpoints, the owner account, start-of-shift opening cash.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | M    |
| 1.8  | `feature/reconnect-refresh`   | Remove `events.since`: a device that reconnects waits a random 0 to 2 s, sends its outbox, then reloads its screen's data (decision 128). The menu catalogue is cached per branch, order type and language and cleared on `menu.changed`, `dish.availability`, a tax rate change or a `setting.changed` the catalogue shows (decision 131). Event pruning keeps 7 days (10.4). Drops the `Event (branchId, seq)` index, which nothing reads once `events.since` is gone. Also adds the slow-query warning: any query slower than 50 ms is logged as a warning, timed in the Prisma client and stored nowhere, so a missing index shows in the logs (decision 133, [indexes](rules/indexes.md)).                                                                                                                                                                                                               | S    |
| 1.9  | `feature/connection-check`    | Server side of choosing the local or Cloudflare address: `server.id` and the server's own certificate made at first start, the local address served over HTTPS, `GET /api/v1/hello` (no sign-in, no database), the current local address in `GET /devices/me`, the QR adds the server id and certificate fingerprint, `savora.local` announced on the Wi-Fi. The server listens on three ports (decision 147): HTTPS on 3443 for the shop network, `127.0.0.1:3000` for cloudflared only, and the internal port `127.0.0.1:3002` for the health check and the updater. Under Docker, port 3000 stays on `0.0.0.0` with today's published port, health check and `TRUST_PROXY` until 10.2 moves it to host networking, so the tunnel keeps working in between. `/hello` also returns `minAppVersion` and `features` (decision 162). The phone side is in M0. Spec: [Connecting](specs/everyday-connection.md). | M    |
| 1.10 | `feature/device-focus-mode`   | Server side of focus mode (decision 142): `Device.startsInFocus` (new column, on by default for `kitchen` and `token_screen` devices), set through `PUT /devices/:deviceId` and carried by `device.changed`; `POST /devices/focus-exit` (device secret, `{ approverStaffId, approverPin }`) checks the PIN with `verifyStaffPin` and the sign-in lock, needs an approver with `device.manage`, and writes an audit row. Leaving focus mode on billing, tables or owner today calls no route. The layout is W0 and M0. Spec: [Focus mode](specs/everyday-focus-mode.md).                                                                                                                                                                                                                                                                                                                                       | S    |
| 1.11 | `feature/setup-from-install`  | The first-run setup routes the install needs (decisions 143, 147, 148): `GET /setup/local-code` on the internal port `127.0.0.1:3002` only, for the counter app on the server's own PC; `GET /setup/qr` (local address, server id, certificate fingerprint, setup code) for a box's screen; `POST /setup/finish` takes an optional `{ device: { name, platform, kind } }` and answers a `deviceToken` for that device, approved as the owner's. All of them close for good once setup is finished. The email's setup link gives the phone the same details through the Savora cloud; that part comes with 10.0. Spec: [First-run setup](specs/everyday-first-run-setup.md).                                                                                                                                                                                                                                   | S    |

**Spike inside 1.1:** check how Prisma 7 on SQLite handles enum-like columns and CHECK constraints, and write down the result in `docs/decisions.md`.

**1.3b in detail (presence debounce).** Today `sendPresence` in `apps/server/src/lib/realtime.ts` runs on every connect and every disconnect: it fetches the branch room and sends the full list to every device in it. When the shop Wi-Fi drops and comes back, about 60 devices reconnect within a few seconds. Each reconnect sends a growing list to a growing room: about 1,800 messages (about 6 MB, at about 85 bytes a device) on a clean reconnect, and about 5,400 (tens of MB) while the old connections are still in the room (see below), all within a few seconds. Only the last list matters.

- **What it does.** A join or leave starts a timer for that branch instead of sending. Each new join or leave in the same branch restarts the timer. When about one second passes with no change, the server fetches the room once and sends one list to the branch. A device that has just connected also gets the last list sent to its branch straight away, from memory and without a new fetch, sent to that one socket only, so its header is not empty while it waits. Just after a server start there is no remembered list yet, so nothing is sent to it and it waits for the branch send like everyone else. The remembered list is updated only by a branch send that goes out, never by one that is dropped. That list may not include it yet; the branch send that its own join started follows within the window and corrects it. Both are sent from the same process in that order, so the older one can never arrive last. So in a reconnect storm each device gets about two lists (its own on connecting, then the one to the branch) instead of up to about 60, a few hundred messages in all instead of 1,800 to 5,400, and the dots in the header update about a second later.
- **A cap.** A steady trickle of joins (a device that keeps dropping) could restart the timer forever, so the list is sent at the latest about 5 seconds after the first change that has not been sent yet. When a branch send finishes (sent, skipped as unchanged, or dropped as older), the start time moves to the first change that came after that send began its fetch, or is cleared if there was none, so a change made during a slow fetch still goes out within about 5 seconds.
- **Full list, not joined and left changes (proposed here; the build pull request records it in `docs/decisions.md`).** The full list stays: it is small (about 5 KB for 60 devices), every message is the whole truth so a lost message fixes itself with the next one, and it still works if more than one server ever shares a database (decisions 169 to 171; no Redis). With more than one server, each server runs its own timer from its own joins and leaves, so a device can get one list per server after a storm, and a slow, older list from one server can arrive after a newer one from another and stay until the next change. The send number below only orders sends on one server, so the multi-server step needs its own fix (for example one server owning each branch's send, or a refresh every so often). Sending only "joined" and "left" would need a first full list per device, ordering, and a resync after every reconnect, to save what the debounce already saves. Look again only if a branch ever has hundreds of devices.
- **Old connections after a Wi-Fi drop.** The server only notices a dead connection after Socket.IO's ping timeout (about 20 to 45 seconds with the defaults), so right after a drop the room holds each device twice, the old connection and the new one. The list would show about 120 devices until the old ones time out. The build pull request lists each device once, by `deviceId`, keeping its newest connection by a counter that goes up as each socket connects (not the clock, which can step back after a time sync), so the listed id does not flip between sends (a socket with no device id is listed on its own). The entry's `id` stays the socket id, so `IPresenceClient` does not change. When the old connections time out later, the list comes out the same as the one last sent, so nothing is sent: a branch send is skipped when its list matches the remembered one (same ids, names and kinds). Cutting the old connection when a device connects again is the other way, left to that pull request to choose if listing once is not enough.
- **Sends that overlap.** A send can still be waiting on `fetchSockets()` when the next one starts, and the older one could finish last. Each branch keeps a send number, and a list whose number is older than the last finished send is dropped. Every finished send moves that number on, including one skipped because its list matched the remembered one, and the number is checked before the match.
- **What stays the same.** The `presence` message name and its `IPresenceClient[]` body, so `packages/shared` and the apps do not change. Who is connected is still never saved.
- **Where.** A small helper in `lib/realtime.ts` keeps one timer per branch in a `Map`. The one second and the 5 seconds are defaults that `registerRealtime` takes as options, so tests can use short ones. They are not new settings in `loadEnv()`.
- **Shutdown.** `io.close()` disconnects every socket, and each disconnect would start a new timer, so clearing the timers is not enough. `registerRealtime` also returns a `stop()` that marks it closed (no new timers after that) and clears the pending ones, and a send that was already waiting on `fetchSockets()`, or the list sent to a device that connects during shutdown, checks that mark before it sends. `index.ts` calls it in `beforeClose` next to the job that is already there (`beforeClose: async () => { realtime.stop(); await stopAvailabilityJob(); }`), before `io.close()`, so nothing is sent while the sockets drop and shutdown does not wait on a timer. Every test that calls `registerRealtime` calls `stop()` in its teardown too, so no timer fires after a test ends.
- **Docs in the same pull request.** `docs/decisions.md` Live events point 4 and the "Not saved as events" line in `docs/rules/live-events.md` say the list is sent once changes settle, not on every join and leave. The spec `docs/specs/everyday-live-updates.md` is ticked.
- **How to test.**
  - The timer on its own, with Vitest fake timers: many changes inside the window give exactly one send to the branch; a single change sends once after the window and not before; a change every half second for 10 seconds still sends at the 5 second cap; two branches each get their own send; after `stop()` nothing is sent, even when every socket then disconnects or a fetch was already in flight; a slower, older list is dropped and does not change the remembered list; a list that matches the last one sent is not sent again.
  - With real sockets and a short window (for example 50 ms): 20 devices with different device ids that connect at once each get far fewer than 20 `presence` lists (connections finish at slightly different times, so not always exactly one), and the last list each gets has all 20 in it; a device that leaves is gone from the next list, two connections of one device show as one entry, a device that connects after the first list gets one at once, and a device of another branch never appears. The presence tests that already exist use the short window too.
  - By hand: start the server and run `pnpm live:listen` in one terminal. In a second terminal start three more at once with `(trap 'kill 0' INT; for i in 1 2 3; do pnpm live:listen & done; wait)` (bash on Linux or macOS, such as the mini PC); Ctrl+C there stops all three, and only the first terminal's lines matter. On Windows, close that terminal afterwards and check that no `live:listen` is still running before trying again. All four use the sample counter's secret, so they are one device and every list says "Connected now (1)"; what to count is the lines. The first terminal prints one new line about a second after the last of the three connects, where today it prints one per connection. If the three take more than a second to start, two lines can appear; start them again. To see the count go to 4, start each with its own approved device's secret instead, for example `DEVICE_TOKEN=<secret 2> pnpm live:listen & DEVICE_TOKEN=<secret 3> pnpm live:listen & DEVICE_TOKEN=<secret 4> pnpm live:listen &` inside the same brackets.

### Phase 2: menu

| #    | Branch                       | What                                                                                                                                                                   | Size |
| ---- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 2.1  | `feature/menu-schema`        | Category, MenuItem, ItemVariant (every item has at least "Regular"), Translation, TaxRate links.                                                                       | M    |
| 2.2  | `feature/menu-items-api`     | Categories and items CRUD, kitchen station link, translations, the catalogue.                                                                                          | M    |
| 2.2b | `feature/menu-photos`        | Photo upload (the picture as the request body, made smaller, served under `/media`).                                                                                   | S    |
| 2.3  | `feature/menu-addons-prices` | Add-on groups, add-ons, price overrides by branch and order type, branch overrides.                                                                                    | M    |
| 2.4  | `feature/menu-availability`  | Sold out until a time, end of day or turned back on, time-limited items, live `dish.availability`.                                                                     | S    |
| 2.5  | `feature/menu-combos`        | Combo parts and choice groups with extra charges.                                                                                                                      | M    |
| 2.5b | `feature/menu-serving-times` | Dishes and combos shown only at certain times and days.                                                                                                                | S    |
| 2.6  | `feature/menu-export`        | Excel library, the menu export and the import template.                                                                                                                | S    |
| 2.6b | `feature/menu-import`        | Excel import: check the sheet, then apply it.                                                                                                                          | M    |
| 2.6d | `feature/menu-import-review` | The check shows Ready, Warnings and Errors, only Ready and Warnings are imported, 500 rows and 1 MB, and the template in parts for a longer menu (decisions 172, 173). | M    |
| 2.6c | `feature/menu-sample`        | A sample South Indian menu for first-run setup.                                                                                                                        | S    |

### Phase 3: tables, stations and printers (configuration)

| #   | Branch                          | What                                                                                  | Size |
| --- | ------------------------------- | ------------------------------------------------------------------------------------- | ---- |
| 3.1 | `feature/floor-plan`            | DiningArea and DiningTable CRUD, seats and shape, plan units for x, y, width, height. | M    |
| 3.2 | `feature/stations-and-printers` | Station and Printer settings, backup printer link, printer test endpoint (stub).      | S    |

### Phase 4: billing (the heart of the app, reviewed slowly)

| #    | Branch                         | What                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Size |
| ---- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 4.1  | `feature/orders-core`          | Order, OrderLine, OrderLineAddon, OrderLineChoice with price snapshots. Create, add item, change quantity, note, remove line. New bill by table, token, parcel or delivery.                                                                                                                                                                                                                                                                                    | L    |
| 4.2  | `feature/orders-open-hold`     | Open bills list, hold and resume, switching between bills, two people on one bill (arrival order), the live `bill.*` events.                                                                                                                                                                                                                                                                                                                                   | M    |
| 4.3  | `feature/tables-status`        | Table status colours and transitions, seat and move a party, late detection, live `table.*` events.                                                                                                                                                                                                                                                                                                                                                            | M    |
| 4.4  | `feature/customers-and-points` | Customer by phone, visit count, points earned and used, usual dish.                                                                                                                                                                                                                                                                                                                                                                                            | M    |
| 4.5  | `feature/discounts`            | Percent or flat, on a line or the bill, reason, role limits, manager approval.                                                                                                                                                                                                                                                                                                                                                                                 | M    |
| 4.6  | `feature/bills-and-tax`        | Issue the Bill with the shared totals, numbering, CGST and SGST, round-off. A paid bill is locked.                                                                                                                                                                                                                                                                                                                                                             | M    |
| 4.7  | `feature/payments`             | Cash with change, UPI, card, split payments, `payment.taken`, bill closes everywhere, table frees.                                                                                                                                                                                                                                                                                                                                                             | M    |
| 4.8  | `feature/bill-changes`         | Cancel or edit after billing with manager PIN and reason, audit log, cancelled bill keeps its number.                                                                                                                                                                                                                                                                                                                                                          | M    |
| 4.9  | `feature/shifts-and-day-close` | Open and close shift, expected against counted cash, totals by payment type. Teaches `getBusinessDate` and the daily series (tokens, daily KOT numbers) the branch cut-off hour (D12), so they, day close and `Bill.businessDay` share one day. Bill numbers take their period from the invoice date, so their GST year never follows the day's cut-off.                                                                                                       | M    |
| 4.10 | `feature/tokens-and-captains`  | Token numbers restart each day, pay first or after, token screen data, captain orders. **Orders carry a client-made UUID so a phone that was offline can resend safely.**                                                                                                                                                                                                                                                                                      | M    |
| 4.11 | `feature/search`               | `GET /api/v1/search?q=` for Ctrl K (decision 132): bills by `billSeq` or by their full number for each live GST year, customers by `phoneLast4` or the whole phone, dishes by name or code, staff by name or code, tables by label, only from areas the person may see, up to 5 per group. Exact, indexed matches only, under 300 ms across the records window. Materials join the results in 7.1. The screen is W1. Spec: [Search](specs/everyday-search.md). | S    |

### Phase 5: kitchen

| #   | Branch                   | What                                                                                                     | Size |
| --- | ------------------------ | -------------------------------------------------------------------------------------------------------- | ---- |
| 5.1 | `feature/kot-create`     | Kot and KotLine, split by station, additional and cancel KOTs, `kot.created`.                            | M    |
| 5.2 | `feature/kot-lanes`      | New, Cooking, Ready, Picked up. Done marks per dish, "make now" totals, `kot.status`.                    | M    |
| 5.3 | `feature/kitchen-alerts` | Late after 20 minutes (configurable), ready alerts to the captain phone and token screen, notifications. | S    |

### Phase 6: printing and WhatsApp

| #   | Branch                          | What                                                                                                                                                                                                           | Size |
| --- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 6.1 | `feature/print-escpos`          | ESC/POS bill and KOT for 58 and 80 mm, USB and network, "Duplicate" on reprints, print count.                                                                                                                  | L    |
| 6.2 | `feature/print-backup-fallback` | Backup printer when a station printer is offline, alert to the counter, browser printing fallback.                                                                                                             | S    |
| 6.3 | `feature/bill-whatsapp`         | Send the bill on WhatsApp after payment (method to decide, see section 8).                                                                                                                                     | S    |
| 6.4 | `feature/bill-design`           | Bill design settings stored and applied when rendering (sections on or off, order, paper size, language). A bill PDF is made on the main thread for now and moves into the worker pool in 9.2b (decision 130). | M    |

### Phase 7: inventory

| #   | Branch                          | What                                                                                                                                                | Size |
| --- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 7.1 | `feature/inventory-schema`      | RawMaterial, MaterialUnit, Supplier, StockMovement, StockBalance. Ledger rules and rebuild of balances. Adds materials to the Ctrl K search (4.11). | M    |
| 7.2 | `feature/purchases`             | Full invoices with credit, quick market buys with bill photo, supplier payments and amounts owed.                                                   | M    |
| 7.3 | `feature/recipes-and-deduction` | Recipe lines, stock deducted when a bill is made, reversed on cancel, negative stock flagged but never blocking.                                    | M    |
| 7.4 | `feature/wastage-and-count`     | Wastage with reason, physical count and the difference as an adjustment.                                                                            | M    |
| 7.5 | `feature/low-stock-costing`     | Low-stock list, purchase order draft, food cost and margin per dish.                                                                                | M    |

### Phase 8: staff

| #   | Branch                      | What                                                                                                                                                                                                                   | Size |
| --- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 8.1 | `feature/staff-profiles`    | Staff profiles, roles and permission editing, ID proof with last 4 digits only.                                                                                                                                        | M    |
| 8.2 | `feature/shifts-and-roster` | Shift templates and the weekly roster.                                                                                                                                                                                 | S    |
| 8.3 | `feature/attendance`        | Kiosk check-in and check-out, PIN or selfie, late marks, half-days, overtime, lock after wrong PINs.                                                                                                                   | M    |
| 8.4 | `feature/leave`             | Leave types, requests, approvals, balances.                                                                                                                                                                            | M    |
| 8.5 | `feature/payroll`           | Salary revisions, advances and recovery, payroll runs with `dayBasis`, payslips, salary recorded as an expense. Payslip PDFs are made on the main thread for now and move into the worker pool in 9.2b (decision 130). | L    |
| 8.6 | `feature/activity-log`      | Who billed, discounted or cancelled what, from the audit log.                                                                                                                                                          | S    |

### Phase 9: expenses and reports

| #    | Branch                          | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Size |
| ---- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 9.1  | `feature/expenses`              | Categories, expenses with bill photo, repeat the usual ones, recurring reminders, `expense.added`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | M    |
| 9.2  | `feature/cash-book`             | Cash book built from payments, expenses and shifts, matched against day close.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | M    |
| 9.2b | `feature/report-workers`        | A pool of 2 worker threads for heavy jobs, each with its own read-only database connection: 30 s limit per job, short queue, a failed job never stops the server. Reports, exports, payslip and bill PDFs and the totals rebuild run there; backup checks and compression get a worker of their own (decision 129). The menu export (2.6), bill PDFs (6.4) and payslip PDFs (8.5), built on the main thread first, move into the pool here, and bill PDFs get their place at the front of the line. Menu import stays in the main process (500 rows at most, decision 127). Spec: [Heavy jobs](specs/everyday-heavy-jobs.md). | M    |
| 9.2c | `feature/report-summaries`      | Summary tables (sales, item sales, GST by rate, attendance) by day and month, filled at day close, at the cut-off hour and on start; a late change rebuilds its day; one backfill of past days; `readTotals(from, to)`. Spec: [Report totals](specs/reports-summary-totals.md). Slices: schema and filling, then `readTotals`. Also adds `reportTotals` to the day close answer.                                                                                                                                                                                                                                              | L    |
| 9.2d | `feature/report-totals-refresh` | Refresh report totals: status and progress API, `report.refresh` key, audit row, live progress events. Screens in W7.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | S    |
| 9.3  | `feature/reports-sales-tax`     | Sales by day, item, category, order type, payment mode, cashier (no hour, decision 120). GST report by rate and month. Reads totals through `readTotals`; cashier reads raw rows in a worker.                                                                                                                                                                                                                                                                                                                                                                                                                                 | L    |
| 9.4  | `feature/reports-stock-staff`   | Inventory reports, staff reports, discounts and cancels by person.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | M    |
| 9.5  | `feature/reports-profit`        | Profit and loss for any range, owner dashboard numbers and the "Needs you" list.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | M    |
| 9.6  | `feature/reports-export`        | Every report as PDF or Excel.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | M    |

### Phase 10: running it for real

| #    | Branch                       | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Size                                                                                 |
| ---- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 10.0 | `feature/cloud-link`         | The main computer's side of the Savora cloud: `secrets.json` in the data folder (the JWT key, the box's private key, the tunnel token and the updater's shared secret), made at first start and readable by the service account only, so `JWT_SECRET` no longer comes from `.env` (decisions 143, 148); every cloud request signed with the box key (Ed25519); `hello`, and a health report every 5 minutes and whenever the local address changes, with no business data (decisions 149, 151); the setup token behind the email's setup link (1.11); and the failure report. Spec: [Savora cloud](specs/everyday-savora-cloud.md).                                                                                                                                                                                       | M                                                                                    |
| 10.1 | `feature/backups`            | Daily local backup (kept 30 days) and a check that it opens, each in its own worker, compression too (decision 129). Every backup holds the server's certificate, its key and `server.id` (decision 152), and is encrypted on the main computer before it leaves, with the backup key of D20. Cloud copies go to the Savora cloud (C4), resumable, through 10.0 (decision 149). One-click restore, a restore on a new computer that keeps every device paired (decision 166), and a snapshot before every update, the last 3 kept (decision 159). Spec: [Backups](specs/settings-backups.md).                                                                                                                                                                                                                             | M                                                                                    |
| 10.2 | `feature/updates-and-tunnel` | The updates service and the owner's routes (`/updates`, check, install, rollback, history, the `updates` setting), the internal update routes on the internal port, and the updater itself: one TypeScript program with a Windows swap (version folders, service path) and a Linux swap (image digest, `docker compose up -d app`), the readiness rules, snapshot, migrations, health check and self-test, rollback, the state file that survives a power cut, and updating cloudflared and itself (decisions 157 to 161). Remote access status, test, restart and set up again through the Savora cloud (decision 150). Compose: host networking, the updater container, USB printer passthrough. Specs: [Updater](specs/everyday-updater.md), [Updates and remote access](specs/settings-updates-and-remote-access.md). | L (split: 10.2a server routes and readiness, 10.2b the updater, 10.2c remote access) |
| 10.3 | `feature/server-hardening`   | Rate limits, CORS list, input size limits, a full read of the security checklist, load test of live events with many devices.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | M                                                                                    |
| 10.4 | `feature/event-pruning`      | A nightly job removes live events older than 7 days in small batches (only kept to look into problems, decision 123); no device reads them back, so no reload rule is needed here. Spec: [Keeping records](specs/settings-records-and-archive.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | S                                                                                    |
| 10.5 | `feature/records-window`     | The live database keeps the current financial year and the 7 before it: bill lists and raw-row filters stop there (400 `range.outside_window`), except a year still waiting for the GST limit before it is archived. "Financial year starts in" owner setting (April by default), locked once an archive exists. Also sets `PRAGMA auto_vacuum = INCREMENTAL` in `db.ts` and runs one full VACUUM on any database not already incremental (migrations create the tables first, so every database needs it once). It runs during the update, before the server starts listening, after checking there is free disk space for a second copy of the file, with a progress line, so the Later archive can give disk space back. Summaries are kept forever.                                                                   | S                                                                                    |
| 10.6 | `feature/release-pipeline`   | A GitHub Actions workflow on a version tag on `main`: builds the Docker image (pushed by digest), the Windows package on a Windows runner (Node from `.nvmrc`, `better-sqlite3` for Windows x64, the Prisma schema engine, the web build), the updater and the counter app; signs the Windows files (decision 155); writes the release file with checksums, digests, `minAppVersion`, `requiresFrom` and notes, signs it with the release key (a GitHub environment that needs Vijay's approval), and publishes it to the Savora cloud's trial channel (decisions 156, 165). Spec: [Updater](specs/everyday-updater.md).                                                                                                                                                                                                  | M                                                                                    |
| 10.7 | `feature/windows-package`    | The small signed installer (`SavoraSetup.exe`) that reads the install code from its file name, checks the PC, claims the code, downloads and checks the full package, and installs the server, updater and cloudflared as Windows services (virtual service account, folder rights, restart on failure), the firewall rule for the local subnet, power settings, Windows Update active hours, `savora.local` over mDNS, the counter app and its start-up entry; repair, reinstall with kept data, restore on a new PC, and uninstall that keeps the data (decisions 144 to 146, 166, 167). Spec: [Installation](specs/everyday-installation.md).                                                                                                                                                                          | L (split: 10.7a the package and services, 10.7b the installer and uninstaller)       |
| 10.8 | `feature/linux-box-image`    | The disk image for the boxes we supply: Linux, Docker Engine, `/opt/savora/compose.yml` with the app, updater and cloudflared on host networking, security updates at night, no default passwords, first start that makes every secret, the box start screen with the setup QR, and the claim with the cloud; plus the install script for a shop's own Linux PC if Vijay keeps it (decisions 147, 148). Spec: [Installation](specs/everyday-installation.md).                                                                                                                                                                                                                                                                                                                                                             | M                                                                                    |
| 10.9 | `feature/counter-app`        | `apps/desktop` with Tauri: the window, the pinned connection (a small proxy on `127.0.0.1` with a session key, proven first in a short spike), the same address choice as the phone, pairing by `savora.local` and a code, start with Windows, focus mode at start with the window bars hidden, restart after a crash, and Tauri's updater with its own key (decisions 153, 163). Spec: [Counter app](specs/everyday-counter-app.md).                                                                                                                                                                                                                                                                                                                                                                                     | M                                                                                    |

**Later (not version 1), written down now:** `feature/old-records-archive`. Each year that leaves the records window (this financial year and the 7 before) becomes one read-only SQLite file: copied in a worker, checked (row counts and checksums), uploaded with the cloud backup and checked again, and only then deleted from the live database in small batches, with an incremental vacuum after. The owner's "View old records" opens the files read only on their own device (decision 125). The first year to archive comes about 8 years after a shop starts.

**Server finish line:** every V1 module in `feature-plan.md` has its API, tests and `.http` examples, a seeded sample restaurant exists for demos, and a scripted run (open bill, send to kitchen, cook, pay, close day) passes against a fresh database.

### Cloud: the Savora cloud (beside the server phases)

The Savora cloud is a small service we run (decision 149). Where it is hosted and whether it lives in this repo (`apps/cloud`) are open questions in its spec; its schemas (the release file, the health report) go in `packages/shared` either way.

| #   | Branch                              | What                                                                                                                                                                                                                                                   | Size |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| C1  | `feature/cloud-base-and-installs`   | Shops, install codes (one-time, 14 days, 90 for a supplied box, limited wrong tries), box claim with its public key, signed box requests, the welcome email with no attachment, the download page, Vijay's admin sign-in with two steps and its audit. | M    |
| C2  | `feature/cloud-tunnels`             | Making a tunnel, its ingress (only `127.0.0.1:3000`) and its random one-level hostname through Cloudflare's API; same answer on a repeat; rotate; move to a new box; delete 30 days after a shop closes (decision 150).                                | M    |
| C3  | `feature/cloud-releases-and-health` | Releases from CI on the trial channel, moving to stable by percentage, pause, mark bad, stepping stones, the daily signed freshness statement per channel, health reports and update results, Offline marks on the admin page (decisions 164, 165).    | M    |
| C4  | `feature/cloud-backup-storage`      | Resumable upload of encrypted backups and update snapshots, listing and download for a restore on a new computer, keep rules, deletion after a shop closes (decisions 149, 152, 166).                                                                  | S    |

Spec: [Savora cloud](specs/everyday-savora-cloud.md).

## 5. Web phases

Starts when the server finish line is reached (or earlier, see section 7). The look, sizes and the 13 rules come from `docs/decisions.md` and `BUILD-NOTES.md`, and each screen is built against its prototype screen id.

| Phase | What                                                                                                                                                                                                                                                                                                                                       | Pull requests (about) |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- |
| W0    | App shell: router, tokens, i18n, side menu with section tabs, back button, API client and live hook wired, sign-in and device flow, offline banner, shared UI parts (button, card, detail row, list heading with search icon, empty, loading and error states), focus mode layout and exit control (decision 142, `Device.startsInFocus`). | 5                     |
| W1    | First-run setup, settings basics (business, tax, service style, devices, printers), notifications list, Ctrl K command search.                                                                                                                                                                                                             | 5                     |
| W2    | Menu screens: categories, items, variants and add-ons, availability, combos, Excel import, the item editor with main and side cards.                                                                                                                                                                                                       | 5                     |
| W3    | Tables floor plan, floor plan editor, and **Billing**: new bill, open bills, dish search, quick keys, bill panel, discounts, payment inside billing, hold, split, day close, bills today.                                                                                                                                                  | 10                    |
| W4    | Kitchen screen (three lanes, station filter, make-now total), token screen for customers, printing from the browser.                                                                                                                                                                                                                       | 3                     |
| W5    | Inventory screens: materials, purchases, suppliers, recipes, wastage, counts, low stock, costing.                                                                                                                                                                                                                                          | 5                     |
| W6    | Staff screens: profiles, roles, roster, attendance, leave, payroll, payslips, activity log.                                                                                                                                                                                                                                                | 5                     |
| W7    | Expenses, cash book, reports, owner dashboard, exports.                                                                                                                                                                                                                                                                                    | 5                     |
| W8    | Bill design and payslip design editors, remaining settings (backups, remote access, updates, theme, numbering, modules).                                                                                                                                                                                                                   | 3                     |
| W9    | Polish: every screen at 1280 by 620, phone layout of shared screens, no visible scrollbars, translations of all 9 languages, empty and error states, accessibility pass.                                                                                                                                                                   | 3                     |

## 6. Mobile phases

| Phase | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Pull requests (about) |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| M0    | Expo shell: navigation, tokens theme, i18n, API client and live hook, QR pairing, secure storage of the device token, PIN sign-in, the connection manager that picks the local or Cloudflare address while the logo shows (decision 135), focus mode on Android (decision 142), the "Update the Savora app" screen from `minAppVersion` and hiding features the server lacks, EAS Update on the shop's channel (decision 162), and setup from the box's QR or the email's setup link (decision 148). | 3                     |
| M1    | Captain: tables, take an order by dish name or code, send to kitchen, the table's bill. **Offline queue** that resends safely.                                                                                                                                                                                                                                                                                                                                                                       | 4                     |
| M2    | Kitchen on a phone, ready alerts, notifications.                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 2                     |
| M3    | Owner's day, sold-out items, add expense, stock (market buy from a bill photo, wastage, evening count, low-stock list).                                                                                                                                                                                                                                                                                                                                                                              | 4                     |
| M4    | Staff: check-in with selfie, my attendance, leave, payslips, manager approvals.                                                                                                                                                                                                                                                                                                                                                                                                                      | 3                     |
| M5    | Hardening: reconnect and reload tests, update channel, build and release setup.                                                                                                                                                                                                                                                                                                                                                                                                                      | 2                     |

The phone view of any screen that is already approved must not change.

## 7. Decided: server first, with one web checkpoint (option B)

Your order (server, then web, then mobile) works because the shared schemas and the typed client keep the apps in step. Its one risk is finding an awkward API only when the first screen is built, after dozens of server pull requests.

- **Option A (not chosen).** Finish all server phases, then start the web. Simple and clean, with the risk above.
- **Option B (chosen): server first, with one checkpoint.** Build the server through Phase 4 to 5 (billing and kitchen), then build web phases W0 and W3 and W4 (shell, billing, kitchen) against it before continuing the server with inventory, staff and reports. The checkpoint proves the contract on the hardest screens early. Everything else stays in your order.

Vijay left the choice to Claude, and B was chosen. The pull request list does not change, only when the web phases W0, W3 and W4 start.

## 8. Decisions needed before the phase that uses them

| #   | Question                                                                                                                 | Needed by     | Proposal                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| D1  | ~~Prettier `printWidth` 100 or 80?~~                                                                                     | 0.2           | **Decided: 80.**                                                                                                                 |
| D2  | ~~Test framework.~~                                                                                                      | 0.3           | **Decided: Vitest.**                                                                                                             |
| D3  | ~~Error body shape `{ error: { code, message } }`.~~                                                                     | 1.2           | **Decided: yes.**                                                                                                                |
| D4  | Money columns: `Int` (largest about ₹2 crore per value) or `BigInt`.                                                     | 1.1           | `Int` for prices, `BigInt` only for report sums if needed.                                                                       |
| D5  | Sign-in details: PIN length, JWT lifetime, refresh or sign in again.                                                     | 1.4           | 4 to 6 digit PIN, 12 hour JWT (one shift), no refresh token.                                                                     |
| D6  | Client-made UUIDs for orders so offline phones can resend safely.                                                        | 4.1           | Yes, the server accepts a client id and ignores a repeat.                                                                        |
| D7  | WhatsApp bill: a `wa.me` link the cashier taps (free), or the WhatsApp Business API (paid, automatic).                   | 6.3           | `wa.me` link for V1.                                                                                                             |
| D8  | Libraries: ESC/POS printing, Excel (import and export), PDF (reports and payslips).                                      | 6.1, 2.6, 9.6 | Chosen at the start of each phase, after a short check that they run on the mini PC Docker image. Excel: exceljs (decision 109). |
| D9  | Financial year for GST numbering: April to March.                                                                        | 1.6           | Yes.                                                                                                                             |
| D10 | ~~Stacked pull requests.~~                                                                                               | now           | **Decided: yes, one deep, with the review loop in section 1.**                                                                   |
| D11 | Multi-branch sync stays out of V1, but `SyncOutbox` rows are written from Phase 1 so nothing is lost later.              | 1.1           | Yes.                                                                                                                             |
| D12 | Business day cut-off hour for bills after midnight (report totals, day close, token numbers).                            | 4.9, 9.2c     | **Decided: a setting per branch, 4 AM by default.**                                                                              |
| D13 | Image registry: GitHub Container Registry (today) or Docker Hub (Vijay mentioned it), public or with a pull key.         | 10.6          | GHCR, public package, pulled by digest.                                                                                          |
| D14 | Code-signing certificate for the Windows files (a yearly cost, key on a hardware token or a cloud signing service).      | 10.6, 10.7    | Buy an organisation certificate before the first shop installs it.                                                               |
| D15 | Where the Savora cloud runs, and whether it lives in this repo.                                                          | C1            | Cloudflare Workers with D1 and R2, in `apps/cloud`.                                                                              |
| D16 | Linux for the box image: Debian or Ubuntu LTS.                                                                           | 10.8          | Debian.                                                                                                                          |
| D17 | Counter app on Linux boxes with a screen too, or Windows only in V1.                                                     | 10.9          | Windows only in V1; Linux boxes stay headless.                                                                                   |
| D18 | Update window default (11:30 PM to 6 AM, a branch setting) and what 24-hour restaurants do.                              | 10.2          | Keep the default; 24-hour shops update only on the owner's tap.                                                                  |
| D19 | Updater language: TypeScript with its own Node, or a small Rust or Go program.                                           | 10.2          | TypeScript in V1.                                                                                                                |
| D20 | The backup key: a recovery code shown once to the owner, or a copy in the Savora cloud locked with the owner's password. | 10.1          | A recovery code shown once, plus an optional copy in the cloud.                                                                  |

## 9. Risks to watch

- **Prisma 7 with SQLite and tsup bundling.** Proven in Phase 1 (1.1), and again in the Docker build in 10.2.
- **Printers in Docker.** USB passthrough and ESC/POS differ by printer model. Get one real printer for testing before 6.1.
- **Bill numbers and GST rules.** A gap or a duplicate invoice number is a legal problem. 1.6 and 4.6 get the deepest tests and a slower review.
- **Two devices changing one bill.** Covered in 4.2 with a test that fires changes at the same time.
- **Offline phones.** The resend must never create a second bill. Covered by D6, tested in 4.10 and M1.
- **Windows native.** `better-sqlite3`, the Prisma schema engine and printing must work on Windows x64 with the bundled Node; mDNS shares port 5353 with Windows' own responder. Prove both on a real shop-like PC early in 10.7.
- **Code signing and SmartScreen.** An unsigned or new certificate can still be warned about until it builds a reputation; buy the certificate early (D14) and sign every build.
- **The counter app's pinned connection.** WebView2 must load the app through the pinned proxy with WebSockets working; a short spike opens 10.9.
- **A failed update at a shop with nobody to help.** Every step must undo itself (decision 159); 10.2 tests pulling the power at each step on both platforms.
- **Scope creep.** Anything marked Later stays out. If the prototype and the docs disagree, ask before building.

## 10. What happens next

1. Phase 0 is done once 0.6 is merged (0.1 to 0.5 are merged).
2. Start Phase 1 with 1.1 `feature/db-core-schema`, after answering D4 (money column type).
3. After billing and kitchen (Phases 4 and 5), pause the server and build web W0, W3 and W4 (section 7).

After each merge we tick the item off here, so this file always shows where we are.
