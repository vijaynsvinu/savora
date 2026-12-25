# Architecture

## 1. Folder layout

```text
apps/server/
├── prisma/
│   ├── schema.prisma            # the data model (see docs/feature-plan.md)
│   └── migrations/              # committed; read the SQL Prisma writes (CHECKs)
├── src/
│   ├── index.ts                 # loadEnv, createDb, createApp, Socket.IO, listen, shutdown
│   ├── app.ts                   # createApp({ db, env }): JSON body, /api/v1, web app, errorHandler last
│   ├── api.ts                   # createApiRouter: builds the auth checks once, mounts every module
│   ├── env.ts                   # loadEnv(): Zod-checked settings, stops on a bad one
│   ├── lib/                     # shared server parts (table below)
│   ├── modules/<module>/        # <module>.routes.ts + <module>.service.ts
│   ├── scripts/                 # seedDev, liveListen (development only)
│   └── generated/prisma/        # made by `pnpm db:generate`, never edited
└── tests/
    ├── helpers/                 # createTestDb, startTestServer, seed helpers
    ├── lib/                     # one test file per lib helper
    └── modules/                 # one test file per module
```

## 2. Request flow

```text
HTTP request
  → app.ts: requestLogger, express.json({ limit: '1mb' })
  → api.ts: the module's router
  → requireStaff / requireDevice (built once in api.ts): sets req.staff / req.device
  → requirePermission('<key>')
  → route handler: Zod-parse params, query, body, then one service call
  → service: guards (throw AppError), runInTransaction: Prisma, audit row, event row
  ← commit, then afterCommit callbacks (the Socket.IO emit, later printing)
  ← route: res.json(result) or res.status(201).json(result)
  ← (a throw at any step) errorHandler: { error: { code, message, details } }
```

A throw anywhere skips straight to `errorHandler`, which is why no step needs its own try/catch.

## 3. The lib/ helpers

| File                                           | Use it for                                                                                                                                                    |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `db.ts`                                        | `createDb(url)` and the `TDb` type. WAL, busy timeout. With `sqliteAdapter.ts` (reads on their own connection, writes in turn), the only SQLite-specific code |
| `AppError.ts`                                  | `new AppError(status, code, message, details?)` for every expected failure                                                                                    |
| `errorHandler.ts`                              | `errorHandler` and `notFoundHandler`, mounted in `app.ts`. Nothing else turns errors into answers                                                             |
| `transaction.ts`                               | `runInTransaction(db, (tx) => ...)`, `TTx`, `afterCommit(tx, fn)` for work after the commit                                                                   |
| `audit.ts`                                     | `writeAuditLog(tx, { branchId, entity, entityId, action, userId, reason, before, after })`                                                                    |
| `events.ts`                                    | `saveAndEmitEvent(tx, { branchId, type, entity, entityId, payload, userId, deviceId })`                                                                       |
| `numbering.ts`                                 | `takeNextNumber(tx, { branchId, series, periodKey })`, `getPeriodKey`, `peekNextNumber`                                                                       |
| `clientRequests.ts`                            | `runOnce(db, { id, branchId, kind, body }, (tx) => ...)` for safe resends of device-made request ids                                                          |
| `auth.ts`                                      | `createAuthenticateStaff` (built in `api.ts` as `requireStaff`), `getSignedInStaff(req)`, `IRouteAuth`                                                        |
| `deviceAuth.ts`                                | `createRequireDevice` (built in `api.ts`), `getRequestDevice(req)`, `findDeviceBySecret`, the socket check                                                    |
| `permissions.ts`                               | `requirePermission(...keys)`                                                                                                                                  |
| `jwt.ts`, `passwords.ts`, `deviceSecret.ts`    | Sign-in tokens, scrypt hashes, device secrets and pairing codes. Only auth and devices use them                                                               |
| `realtime.ts`                                  | Socket.IO rooms per branch and device, `disconnectDevice`                                                                                                     |
| `logger.ts`, `requestLogger.ts`, `shutdown.ts` | Log lines (quiet in tests), one line per request, a safe stop                                                                                                 |

Live events: see `savora-project-rules/references/realtime-events.md` and `docs/rules/live-events.md` for the event names and payloads.

## 4. Adding a module

1. Read the spec. Add the Prisma model and a migration if the spec needs new tables or columns.
2. Add the Zod schemas, `I...` answer types, permission keys and error codes (with their English text) to `packages/shared`.
3. Write `src/modules/<module>/<module>.service.ts`: one exported function per route, `fn(db, actor, ...inputs)`.
4. Write `src/modules/<module>/<module>.routes.ts`:

   ```ts
   export function createMenuRouter(
     db: TDb,
     { requireStaff }: IRouteAuth,
   ): Router {
     const router = Router();

     // routes

     return router;
   }
   ```

5. Mount it in `src/api.ts`: `router.use(createMenuRouter(db, auth));`.
6. Tests in `tests/modules/<module>.test.ts`, one per "Done when" line and rule id.
7. `docs/api/<module>.http` and the guide `docs/features/server/modules/<module>.md`.

## 5. Where something goes

| Code                                                        | Place                           |
| ----------------------------------------------------------- | ------------------------------- |
| A schema, type, permission key or error code the apps need  | `packages/shared`               |
| A rule for one module                                       | that module's service           |
| A helper only one module uses                               | a file in that module's folder  |
| Something two or more modules use (stock posting, printing) | `src/lib/`                      |
| A new environment setting                                   | `src/env.ts` and `.env.example` |
