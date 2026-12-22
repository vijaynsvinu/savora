---
name: savora-project-rules
description: The Savora repo's own rules that override the generic Savora style skills. Use it for ANY code or docs change in the savora monorepo (apps/server, apps/web, apps/mobile, packages/*). It covers the monorepo map, where code goes, money/quantity/tax/date rules, shared Zod schemas, the server module layout on SQLite + Prisma, Socket.IO live events, auth and permissions, i18n, design tokens, the UI rules from decisions.md, Prettier formatting and the pnpm check command. Read it together with savora-frontend-style, savora-api-style or savora-mobile-style.
---

# Savora Project Rules

The three style skills describe **how Vijay writes code**. This skill describes **what this repo already decided**. When they differ, **this skill wins**, and the repo's own `CLAUDE.md` and `docs/` win over both.

Related skills: `savora-frontend-style`, `savora-api-style`, `savora-mobile-style` (how to write code), `savora-git-workflow` (branches and PRs, **always** follow it for any change that goes in git).

Files here:

- [references/server-modules.md](references/server-modules.md): server folder layout, a module example, errors, auth/permissions, audit and numbering.
- [references/realtime-events.md](references/realtime-events.md): the numbered event log, emitting, reconnect catch-up, the client hook.
- [references/web-and-mobile.md](references/web-and-mobile.md): tokens, i18n, api-client, the UI rules from decisions.md, Expo notes.

## 0. Before you build anything

1. Read `CLAUDE.md`, then the part of `docs/feature-plan.md` for your module (data model + flow), the matching flow in `docs/BUILD-NOTES.md`, and the rules in `docs/decisions.md`.
2. Open the matching screen in `docs/prototype/restaurant-app-prototype.html` (screen ids such as `f-bill` are in BUILD-NOTES). **The prototype is the source of truth for how a screen looks.**
3. Build only what is marked **V1**. Leave **Later** items out.
4. Check `packages/shared` first: the schema, type or helper you need may already exist. New cross-app code goes there, not in an app.
5. Tell Vijay if the docs and the prototype disagree. Don't pick silently.
6. **Read the feature's spec in `docs/specs/`** (the index is `docs/specs/README.md`) before you write any code, and follow it: its flow diagram, data flow diagram, routes, schema names, events, permissions, edge cases and "Done when" list. If the code has to differ or the spec is missing something, update the spec and both diagrams in the same PR. If it lists an open question your feature needs, ask Vijay (don't guess) and record the answer in `docs/decisions.md`.

## 1. Where code goes

| Code                                                                                         | Goes in                                                         |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Zod schemas, TS types, permission keys, i18n strings, money/tax/quantity helpers             | `packages/shared` (used by server, web, mobile)                 |
| Typed HTTP calls                                                                             | `packages/api-client` (built on the shared schemas)             |
| Colours, spacing, corners, sizes, fonts                                                      | `packages/tokens` (`tokens.css` for web, TS objects for mobile) |
| tsconfig / ESLint settings                                                                   | `packages/config`                                               |
| Server modules                                                                               | `apps/server/src/modules/<module>/`                             |
| Server infrastructure (db, auth, audit log, numbering, stock posting, printing, backup jobs) | `apps/server/src/lib/`                                          |
| Web screens                                                                                  | `apps/web/src/` (feature folders, see the web skill)            |
| Phone screens                                                                                | `apps/mobile/`                                                  |

Rule: **a rule that two apps need is written once, in `packages/shared`.** Never copy a schema or the GST maths into the web or mobile app.

## 2. Data and money rules (never break these)

- **Money** = integer paise. **Quantities** = integer thousandths of a base unit (2.5 g = 2500). **Tax rates** = basis points (5% = 500). No floats for any of them. Convert only for display, through the shared helpers.
- **Times** = UTC (ISO strings or epoch ms). Convert to the branch's time zone only for display.
- **Ids** = UUID v7 text (time-ordered: sorting v7 ids sorts by creation; older v4 ids and the fixed sample ids do not). Make one with `newId()` from `@savora/shared`; the database makes them with `@default(uuid(7))`. Never `crypto.randomUUID()` (it does not exist on plain http pages) and never a v4 for a new row. **Every table** has `id`, `createdAt`, `updatedAt`, `deletedAt` (soft delete, so reads filter `deletedAt: null`). **Branch data** has `branchId`, and every query for it filters by the caller's branch.
- **Enum-like columns** get a CHECK constraint. **Booleans** are 0/1 in SQLite (Prisma handles it).
- **ORM only.** No SQLite-only raw SQL or JSON functions, so a move to Postgres stays easy.
- **SQLite is in WAL mode and only the Express process writes.** Don't open the database file from another process or script.
- A paid or closed bill is locked. Changes after that are new records (refund, adjustment), never edits.

## 3. What differs from the generic skills

| Topic                            | Generic style skills                         | **Savora repo (use this)**                                                                                                                                                                                                                                               |
| -------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Formatting                       | 4 spaces, double quotes                      | **Prettier**: 2 spaces, single quotes, trailing commas, 80 columns (`.prettierrc.json`, `.editorconfig`). Run `pnpm format`, CI runs `format:check`. Keep the vertical-readability habits (blank lines before loops/return, one idea per line) inside Prettier's output. |
| Database                         | PostgreSQL                                   | **SQLite** (better-sqlite3 adapter) through Prisma 7                                                                                                                                                                                                                     |
| Queue                            | Redis stream + worker                        | **None.** Writes are saved directly, then a Socket.IO event is sent. See references/realtime-events.md.                                                                                                                                                                  |
| Server layers                    | Route / Controller / Service / Repo / Schema | `modules/<module>/`: **routes** (parse, call service, respond) + **service** (rules + Prisma) + **schemas**. A separate repo/queries file only when the service passes about 400 lines.                                                                                  |
| Schemas                          | `<Feature>Schema.ts` next to the feature     | **In `packages/shared`**, so the clients validate with the same schema                                                                                                                                                                                                   |
| Imports                          | `.js` suffix                                 | **No suffix** (`'./env'`), the build is tsup/Vite (check `tsconfig`)                                                                                                                                                                                                     |
| Names                            | PascalCase files                             | Follow the existing files in each app: lower-case with dots on the server (`billing.service.ts`), PascalCase for React components                                                                                                                                        |
| Config                           | `config/env.ts` constant                     | `loadEnv()` in `apps/server/src/env.ts`. New settings go there **and** in `.env.example`                                                                                                                                                                                 |
| Auth                             | single JWT                                   | **Two layers:** approved device token, then staff PIN/password → short-lived JWT with the role's permissions                                                                                                                                                             |
| UI text                          | `strings?.Key \|\| "English"`                | **i18n keys from `packages/shared`**, 9 languages. No hard-coded text in JSX. Add the key (English first) in shared.                                                                                                                                                     |
| Colours / spacing (web + mobile) | theme object with hex                        | **`@savora/tokens` only.** Never a hex or a pixel value that has a token.                                                                                                                                                                                                |
| Build commands                   | "Don't run build / tsc" (ET365 only)         | **Run `pnpm check` (lint + typecheck + build + test) and `pnpm format:check` before every push.** Never run `pnpm dev` or Expo in the background without being asked.                                                                                                    |
| Tests                            | Vitest                                       | **Vitest** (chosen, set up in plan item 0.3). Unit tests for helpers and services, with no real database or network. Test money and tax first.                                                                                                                           |

## 4. Server rules in short

Details and code: [references/server-modules.md](references/server-modules.md).

- REST under **`/api/v1`**, plural nouns, ids in the path (`/bills/:id/cancel` for an action that isn't plain CRUD).
- Routes parse with the **shared** Zod schema, call one service function, send the response.
- Services throw `AppError(statusCode, code, message)` for expected failures. **No try/catch** in routes, services or queries. One `errorHandler` (in `lib/`) sends the response. Express 5 forwards async errors by itself.
- The error `code` is a stable key (`bill.already_paid`) that the clients translate. Don't rely on the English `message` in the UI.
- Every protected route has `authenticate` and `requirePermission('<permission.key>')` with keys from `packages/shared`.
- Every state-changing service writes an **audit log** row and emits a **live event** in the same transaction (see realtime-events.md).
- Bill, KOT and token numbers come from the numbering helper in `lib/`, never from `count + 1`.
- Never return a PIN, password hash or device secret. Always `select` columns.

## 5. Web and mobile rules in short

Details: [references/web-and-mobile.md](references/web-and-mobile.md).

- Data comes from `@savora/api-client`, and live changes from the Socket.IO hook. Components don't call `fetch` or `socket.io-client` directly.
- Apply the 13 rules in `docs/decisions.md` to every screen (list search icon on the heading row, one back-button style, no visible scrollbars, fits 1280 × 620, phone view unchanged, billing page never scrolls, ...).
- Show an "Offline" state and keep the user's own changes waiting when the connection drops. Don't lose them.
- Mobile: device token in `expo-secure-store`, QR pairing, local address on the restaurant Wi-Fi and tunnel address elsewhere.

## 6. Final check (adds to each style skill's list)

- [ ] I read the module's plan, flow and the prototype screen, and built only V1.
- [ ] Money is paise, quantities thousandths, tax basis points, times UTC. No floats.
- [ ] Shared things are in `packages/shared`. Nothing is duplicated across apps.
- [ ] Branch data is filtered by `branchId` and soft-deleted rows are excluded.
- [ ] State changes write an audit row and emit an event, in one transaction.
- [ ] No hard-coded colours, sizes or text. Tokens and i18n keys only.
- [ ] A plain-words guide in `docs/features/`, in the folder that matches the code (`server/modules/<module>.md`, `server/lib/...`, `shared/...`), says how Vijay can try the feature by hand (added or updated in this PR, and listed in `docs/features/README.md`).
- [ ] The decisions.md rules hold for the screen (and the phone view is untouched).
- [ ] New settings are in `loadEnv()` and `.env.example`. No secrets in git.
- [ ] `pnpm format` was run, then `pnpm check` passes.
- [ ] If a rule or design changed, `docs/decisions.md` (or the plan) was updated in the same PR.
- [ ] I followed the feature's spec in `docs/specs/`; anything that changed is updated in the spec and its flow and data flow diagrams in this PR, and its row in `docs/specs/README.md` shows the status.
