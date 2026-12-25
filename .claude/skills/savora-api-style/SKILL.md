---
name: savora-api-style
description: How the Savora API server (apps/server) is written, taken from the code that is already there. Express 5, TypeScript, Prisma 7 on SQLite, Zod schemas from packages/shared, Socket.IO live events. Use it whenever you create or change server code - a new module (x.routes.ts and x.service.ts), a route, a service function, a lib/ helper, auth or permissions, validation, errors, Prisma queries, transactions, audit rows, live events, numbering, safe resends, env settings or server tests.
---

# Savora API Style

This skill describes the server **as it is built**. The real files are the example: copy their shape. Read `savora-project-rules` for the rules that cross apps (money in paise, UUID v7, branch data, tokens, i18n) and `savora-git-workflow` for branches and PRs. The repo's `CLAUDE.md` and `docs/` win over both skills.

Files in this skill:

- [references/architecture.md](references/architecture.md): folder layout, request flow, the `lib/` helpers and what each is for, how to add a module.
- [references/conventions.md](references/conventions.md): names, routes, response shape, validation, auth, settings, Prisma.
- [references/error-handling.md](references/error-handling.md): `AppError`, the one error handler, error codes, when a try/catch is right.
- [references/testing.md](references/testing.md): Vitest with a real temporary database, what to test, test names.

## 0. Before writing anything

- Read the feature's spec in `docs/specs/` and the rules it links in `docs/rules/` (each rule id goes in a test name).
- Open the module to copy. **`src/modules/settings/`** is the cleanest full example: a read, a write with a version check, an audit row, a live event, 409 with the current value. `src/modules/devices/` shows actions (`/devices/:deviceId/approve`) and a device-only route. `src/modules/auth/` shows sign-in and wrong-try locks.
- Check `src/lib/` and `packages/shared` first. Reuse `AppError`, `runInTransaction`, `writeAuditLog`, `saveAndEmitEvent`, `takeNextNumber`, `runOnce`, `requirePermission`, `getSignedInStaff`, `getRequestDevice`. Never write a second version of any of them.
- Change only what the task needs. Mention a bug you notice elsewhere instead of fixing it on the side.
- Migrations: `pnpm db:migrate` against your local dev database only, then commit the folder. Prisma does not see CHECK constraints, so read the SQL it writes: if it rebuilds a table that has CHECKs, write `ALTER TABLE ... ADD COLUMN` by hand instead (see `prisma/migrations/*_device_pin_lock`).
- Before pushing: `pnpm format`, then `pnpm check`.

## 1. Two files per module

```text
src/modules/<module>/
├── <module>.routes.ts    # create<Module>Router(db, auth): parse, call one service function, respond
└── <module>.service.ts   # rules + Prisma, throws AppError, returns plain data
```

| File                  | Does                                                                                                                                                                                           | Doesn't                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `<module>.routes.ts`  | A factory `create<Module>Router(db, auth)` that returns a `Router`. Adds the auth checks, parses with the shared Zod schema, calls **one** service function, sends the answer with its status. | Business rules, Prisma, try/catch.                           |
| `<module>.service.ts` | Exported functions `fn(db, actor, ...inputs)`. Every rule, every query, the transaction, the audit row and the event.                                                                          | Know about `req`/`res`. Build response envelopes. Try/catch. |

- Schemas and answer types the apps also use live in **`packages/shared`**, never next to the module. A schema only the server needs (a path param like `z.uuid()`) sits at the top of the routes file.
- A helper only one module needs stays in that module's folder (`modules/auth/signInLocks.ts`). Something two modules need goes in `src/lib/`.
- Split the service into a second file (`<module>.queries.ts`) only when it passes about 400 lines.
- Mount the router in `src/api.ts` with one line. Routers never mount themselves.

## 2. Routes

```ts
export function createSettingsRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();

  router.put(
    '/settings/:key',
    requireStaff,
    requirePermission('settings.manage'),
    async (req, res) => {
      const key = settingKeySchema.parse(req.params.key);
      const body = saveSettingBodySchema.parse(req.body);

      res.json(await saveSetting(db, getSignedInStaff(req), key, body));
    },
  );

  return router;
}
```

- The auth checks are **built once in `src/api.ts`** and passed in as `IRouteAuth` (`requireStaff`, `requireDevice`, `requireDeviceEvenIfPending`). A router never builds its own from the JWT secret.
- Read the caller with **`getSignedInStaff(req)`** or **`getRequestDevice(req)`**, never `req.staff!` or `req.device!`. They answer 401 if a route forgot its check, instead of crashing with a 500.
- Who is acting, and their branch, come from the token or the device secret, **never from the body or the URL**.
- `requirePermission('<key>')` with keys from `packages/shared`, after `requireStaff`.
- Parse `req.params`, `req.query` and `req.body` with Zod in the route, before the service is called. Never `req.body as X`.

## 3. Services

- First argument is `db: TDb` (or `tx: TTx` for a helper that must run inside a transaction), then the actor (`IStaffContext` or `IRequestDevice`), then the inputs. Add `now: Date = new Date()` last when time matters, so tests can pass a fixed time.
- Throw early with plain `if` guards, one rule each: `if (!device) throw new AppError(404, ...)`.
- **Every change** runs in `runInTransaction(db, async (tx) => ...)` and, inside it, writes one `writeAuditLog(tx, ...)` row and one `saveAndEmitEvent(tx, ...)` live event. The event is saved in the transaction and sent only after the commit.
- **Every query on branch data** filters `branchId: actor.branchId` and `deletedAt: null`. Another branch's record is "not found" (404), never 403, so ids give nothing away.
- **Two people at once:** a change to a record others can change carries the version or status the screen saw, and the update is conditional (`updateMany({ where: { id, version } })`). Zero rows changed means 409, with the current value in `details` when the screen needs it. See `saveSetting` and `approveDevice`.
- Bill, KOT and token numbers come from `takeNextNumber(tx, ...)` inside the same transaction. Never `count + 1`.
- Safe resends: section 6.
- Return plain data shaped for the screen (shared `I...` types). Never a row with a hash, PIN, secret or token.

## 4. Errors

Full guide: [references/error-handling.md](references/error-handling.md).

- Services throw `new AppError(status, code, message, details?)`. `code` is a key from `ERROR_CODES` in `packages/shared/src/errors.ts` (`area.problem`), with its English text under `errors.<code>` in `packages/shared/src/i18n/en.ts`. Add both when you add a code.
- No try/catch in routes or services. Express 5 sends a rejected handler to `errorHandler` (`src/lib/errorHandler.ts`), the only place that turns an error into an answer and logs it.
- A `ZodError` becomes 400 `validation.failed`. Anything that is not an `AppError` becomes 500 `server.internal` with nothing the client could use.

## 5. Response shape

| Answer               | Status  | Body                                                                                                                                                                               |
| -------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read or change       | 200     | The object itself: `res.json(setting)`                                                                                                                                             |
| Created              | 201     | The new object: `res.status(201).json(code)`                                                                                                                                       |
| A resend of a create | 200     | The saved object (section 6)                                                                                                                                                       |
| A list               | 200     | An array when it is small and bounded (devices, staff). A list that grows every day (bills, KOTs, audit rows) is paged as its spec says: `{ rows, nextCursor }`, at most 50 a page |
| Any error            | 4xx/5xx | `{ error: { code, message, details? } }`, built by `buildErrorBody` from `packages/shared`                                                                                         |

There is **no `{ message, data }` envelope**. The status says whether it worked, and the typed client in `packages/api-client` reads an error body as `TApiErrorBody`.

| Situation                                                                             | Code |
| ------------------------------------------------------------------------------------- | ---- |
| Bad input (Zod failed, body not JSON)                                                 | 400  |
| Not signed in, bad or expired token, unpaired device                                  | 401  |
| Signed in but not allowed, device not approved                                        | 403  |
| Not found, or another branch's record                                                 | 404  |
| Wrong state or someone changed it first (`order.closed`, `setting.changed_elsewhere`) | 409  |
| Locked after wrong tries                                                              | 429  |
| A bug or a broken dependency                                                          | 500  |

## 6. Safe resends (ids made on the device)

A phone can lose the answer to a request the server saved, and send it again. Decision D6 and rule 3 in `docs/rules/clashes-and-failures.md` say a resend must change nothing.

- **The change makes a new row** (an order, a payment, an expense): the device makes the row's id (`z.uuid()` in the body). The service looks that id up first; if it is saved, it returns the saved result and writes nothing, and the route answers 200.
- **The change makes no row with the device's id** (send to kitchen, cancel a sent dish, the captain's send): the body carries a `requestId`, and the work is wrapped in **`runOnce(db, { id, branchId, kind, body }, (tx) => ...)`** from `src/lib/clientRequests.ts`. It saves the answer in `ClientRequest` in the same transaction and replays it for a resend (`isRepeat: true`, answer 200 instead of 201). Pass the parsed body as `body`: the same id with another body, `kind` or branch is 409 `request.id_reused`.
- Creating bills, payments and KOTs **always** uses one of the two.

## 7. Prisma and SQLite

- One client, made by `createDb` in `src/lib/db.ts` and passed down as `db`. Only services and `lib/` use it. Inside `runInTransaction` use `tx` only: `db` does not see the change there, and a write on it makes the transaction time out, and is then saved on its own (decision 176).
- `select` only the fields you return. Keep a `const xSelect = { ... } as const` when several functions share it.
- `findUnique` for `@id`/`@unique`, `findFirst` when you also filter `deletedAt` or `branchId`.
- **ORM only.** No raw SQL in app code; the PRAGMA lines in `db.ts` and `query_only` in `sqliteAdapter.ts`, its one-time full VACUUM and incremental vacuum helper (decision 125) and the health check's `SELECT 1` are the only exceptions. No SQLite JSON functions: JSON is stored as text (`JSON.stringify`) and read back with the shared Zod schema.
- Money, quantities and rates are `Int` (paise, thousandths, basis points). Times are `DateTime` in UTC.
- Soft delete: set `deletedAt`, never `delete`. `Event` and `SyncOutbox` are append-only logs (rows are never changed; old events are pruned, below). Five jobs hard-delete on purpose, and only these: the clean-up of old `ClientRequest` rows (the id stays taken while the row exists), the clean-up of expired `PairingCode` rows (an expired code can never be used again), the nightly event pruning (events older than 7 days, decision 123), the report totals rebuild (a day's summary rows are deleted and written again, and its `ReportTotalsDirty` mark is removed; those tables never use `deletedAt`, decision 121) and the Later archive job (a year's raw rows, only after its checks pass, decision 125).
- **As few indexes as possible** (decision 133): unique keys, a `businessDay` column for date filters, and only the lookups listed in `docs/rules/indexes.md`. A new `@@index` needs a reason in the PR (which filter in which spec). Small tables (menu, staff, tables, settings) get none beyond their keys.
- **No long synchronous work on the main thread** (decisions 117, 118, 129, 130): Prisma's SQLite calls block it. Lists page; date ranges read the report totals; heavy reads, exports and PDFs go through the worker pool in `docs/specs/everyday-heavy-jobs.md`. A query over 50 ms is logged as a warning.

## 8. Security checklist (every new route)

- [ ] `requireStaff` (or `requireDevice`) unless the spec says the route is public (health, password sign-in, joining with a pairing code).
- [ ] `requirePermission` with the key the spec names.
- [ ] Caller from `getSignedInStaff(req)` or `getRequestDevice(req)`, branch from there.
- [ ] Every query filters the caller's `branchId` and `deletedAt: null`.
- [ ] Strings have `.max()`, amounts use the shared limits (`amountPaiseSchema`), ids are `z.uuid()`.
- [ ] No secret, hash, PIN or token in an answer, an audit row, an event or a log line.
- [ ] Wrong guesses of a secret are counted and locked, claiming the try **before** the slow check (`modules/auth/signInLocks.ts`).
- [ ] New settings in `loadEnv()` (`src/env.ts`) and `.env.example`; no fallback secrets.

## 9. Readability habits (Vijay's, kept from his earlier projects)

- Plain names, verb first, that say what comes back: `listSettings`, `saveSetting`, `findDeviceBySecret`, `approveDevice`. Booleans read as questions (`isAllowed`, `isRepeat`).
- `I` prefix for interfaces (`IRouteAuth`), `T` for type aliases (`TDb`, `TTx`).
- One idea per line, a blank line before the final `return` and before a block that does something new.
- Comments say **why**, in plain words, never what the next line does. Every exported function has a one-line `/** ... */`.
- No `console.log` (use `logger` from `src/lib/logger.ts`), no commented-out code, no `any`.
- Formatting is whatever Prettier writes (2 spaces, single quotes, 80 columns). No `.js` on imports.

## 10. Final check

- [ ] The module is `<module>.routes.ts` + `<module>.service.ts`, mounted in `src/api.ts`, with schemas in `packages/shared`.
- [ ] Routes: auth from `IRouteAuth`, Zod parse first, one service call, caller from the getters.
- [ ] Services: guards throw `AppError` with a shared code; every change in `runInTransaction` with an audit row and a live event; branch filter on every query.
- [ ] Success returns the object (201 on create); errors are `{ error: { code, message, details } }`.
- [ ] Creating bills, payments and KOTs is safe to resend (section 6).
- [ ] Tests for each "Done when" line and each rule id, against a real temporary database ([references/testing.md](references/testing.md)).
- [ ] `docs/api/<module>.http` has a working call per new route, and the guide in `docs/features/server/` says how to try it by hand.
- [ ] `pnpm format` and `pnpm check` pass.
