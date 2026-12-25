# Savora

Savora is a local-first restaurant management app for an Indian restaurant (a food hotel, no rooms yet): counter and table billing with GST, menu, kitchen tickets (KOT), inventory, staff and payroll, expenses and reports. One main computer at the restaurant runs the server and keeps the data in SQLite: a Linux mini PC we supply (Docker) or the shop's own Windows PC (native, as Windows services). Staff use the web app or the phone app over the restaurant Wi-Fi with no internet needed; the owner reaches it from anywhere through a Cloudflare Tunnel. It is built for several branches and 9 languages, starting with one branch.

## Read these first

- [docs/feature-plan.md](docs/feature-plan.md): modules (each marked V1 or Later), data model with ER diagrams, rules for money and dates, API shape, auth, deployment. Version 1 is everything in the approved prototype (confirmed Dec 22, 2026); build what is marked V1, and leave Later items out.
- [docs/BUILD-NOTES.md](docs/BUILD-NOTES.md): app menu, look and spacing values, live-update events, and a flow diagram for each feature.
- [docs/decisions.md](docs/decisions.md): the design chosen for each screen and the rules Vijay set. Follow them exactly.
- [docs/design-system.md](docs/design-system.md): colours, type scale and weights, corners, borders, shadow, icons, motion and screen widths. Every value is in `packages/tokens`.
- [docs/prototype/restaurant-app-prototype.html](docs/prototype/restaurant-app-prototype.html): the clickable prototype, the source of truth for how each screen looks. Its source files are in `docs/prototype/source/`. Screen ids such as `f-bill` in the build notes match the prototype.
- [docs/specs/](docs/specs/README.md): one spec per V1 feature, with a flow diagram (what the person and the app do, with every choice and error) and a data flow diagram (screen, API, service, tables, live event, other screens), plus the API, data, permissions, edge cases and a "Done when" test list. **Read the feature's spec before you write its code.**

## Stack and layout

pnpm workspaces with Turborepo. Node and pnpm versions are pinned (`.nvmrc`, `packageManager`).

- `apps/server`: Express 5, Prisma 7 on SQLite (better-sqlite3 adapter, WAL), Socket.IO. REST under `/api/v1`. Also serves the built web app. Settings are checked with Zod in `src/env.ts`.
- `apps/web`: React with Vite. In development it forwards `/api` and `/socket.io` to the server on port 3000.
- `apps/mobile`: Expo (React Native).
- `packages/shared`: Zod schemas, types, money and tax helpers, permission keys, i18n strings. Shared by all apps.
- `packages/api-client`: typed API client on top of `@savora/shared`.
- `packages/tokens`: the design system in code: colours, type, spacing, corners, borders, shadow, icons, motion and breakpoints (`tokens.css` for web, TS objects for mobile). Use these, never hard-coded values.
- `packages/config`: shared tsconfig and ESLint settings.
- `docker/`: Dockerfile and compose file (app plus cloudflared; host networking and the updater come in 10.2, decision 147).

## Build order

1. Prisma schema from the data model in the feature plan.
2. Sign in, first-run setup and the everyday screens, then billing (with tables, tokens, captain orders, customer points and payment), menu, the kitchen screen and printing.
3. Inventory, staff and payroll, expenses and reports.
4. Multi-branch sync and the standby cloud server later.

## Rules

- **Specs first.** Before coding a feature, read its spec in `docs/specs/` and follow it: its flows, routes, schema names, events, permissions, edge cases and "Done when" list (each line becomes a test). If the code has to differ, or the spec is missing something, update the spec and both of its diagrams in the same pull request. If the spec lists an open question the feature needs, ask Vijay instead of guessing, and record the answer in `docs/decisions.md`. A new feature gets a spec (from `docs/specs/_template.md`) before its code.
- Money in paise (integers), quantities in thousandths of a base unit, tax rates in basis points, times in UTC. UUID v7 ids (time-ordered, from the `uuid` package, so sorting by id sorts by creation; never `crypto.randomUUID`); `createdAt`, `updatedAt`, `deletedAt` on every table (`Event` and `SyncOutbox` are append-only logs with a counting id and no `updatedAt` or `deletedAt`, see `docs/decisions.md`; events are pruned after 7 days by 10.4, decision 123); `branchId` on branch data. ORM only, no SQLite-only SQL in app code (the plan keeps a Postgres move easy); the only exceptions are the PRAGMA lines (in `lib/db.ts`, and `query_only` on the read connection in `lib/sqliteAdapter.ts`, decision 176), the one-time full VACUUM and the incremental vacuum helper in `lib/db.ts` (decision 125), and the health check's `SELECT 1`.
- Real time like a chat app: every change is sent over Socket.IO so other devices update without a refresh.
- Follow the look and spacing in BUILD-NOTES and the rules in decisions.md: no search in the top bar (search icon on each list's heading row), phone view as approved, desktop fits 1280 x 620, one back button style, no visible scrollbars, billing's bill panel always in view, focus mode only on billing, tables, owner today, kitchen and token screens (decision 142, `docs/specs/everyday-focus-mode.md`).
- No secrets in the repo: settings go in `.env` files, which git ignores; document new settings in `.env.example`.

## Business rules and helpers

- [docs/rules/](docs/rules/README.md): the rules that cross features, with real numbers: worked bill examples (GST, discounts, combos, round-off, split payment), status lifecycles, who can do what, clash and failure rules, the live event catalogue, full-day walkthroughs and Indian billing rules (GSTIN, FSSAI, bill numbers). Each rule has an id; use it in the test's name.
- **Keep the one server thread free:** decisions 117 to 133 in `docs/decisions.md` (worker threads for heavy jobs, report totals for date ranges, reload on reconnect instead of event replay, as few indexes as possible per [docs/rules/indexes.md](docs/rules/indexes.md)).
- **Phones pick the local or Cloudflare address while the logo shows:** decisions 134 to 141 in `docs/decisions.md` and `docs/specs/everyday-connection.md` (one connection manager, a light `/api/v1/hello` check, local HTTPS with the server's own pinned certificate, anyone in the branch may connect remotely).
- **Installing and updating with nobody at the shop:** decisions 143 to 167 in `docs/decisions.md` and the specs `everyday-installation.md`, `everyday-savora-cloud.md`, `everyday-updater.md`, `everyday-counter-app.md` and `everyday-app-updates.md` (an emailed install code, Windows native and Linux Docker from one release, the Savora cloud for tunnels and releases, the three server ports, updates only when the shop is closed with a snapshot first and rollback, migrations that add first and remove a version later).
- [docs/glossary.md](docs/glossary.md): what each word means (KOT, token, parcel, captain, service style) and its name in code.
- `packages/shared`: `src/rules/` (lifecycles, default roles, rule settings with defaults) and `src/schemas/` (stored record shapes and money limits). Use them; never write a second copy.
- `@savora/shared/fixtures`: the sample restaurant (menu, tables, staff, three days of bills) for the seed and for tests.
- [docs/claude-code.md](docs/claude-code.md): the hooks that lint, typecheck and test after edits, the `/build-feature <spec>` command, and `pnpm screenshots` for prototype pictures in [docs/screens/](docs/screens/README.md).

## Commands

- `pnpm install`, then `cp apps/server/.env.example apps/server/.env`
- `pnpm dev` (server and web), `pnpm dev:mobile` (Expo)
- `pnpm check` runs lint, typecheck, build and the Vitest tests, the same as CI. Run it before every push. `pnpm test` runs only the tests.
- `pnpm db:generate`, `pnpm db:migrate` for Prisma.
