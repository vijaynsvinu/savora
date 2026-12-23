# Conventions

## Names

| Thing                    | Style                                                    | Example                                                         |
| ------------------------ | -------------------------------------------------------- | --------------------------------------------------------------- |
| Module folder and files  | lower case, dot-separated                                | `modules/settings/settings.routes.ts`, `settings.service.ts`    |
| Router factory           | `create<Module>Router`                                   | `createDevicesRouter`                                           |
| Service functions        | camelCase, verb first, says what comes back              | `listSettings`, `saveSetting`, `approveDevice`, `signInWithPin` |
| Small query helpers      | `find...`, `count...`                                    | `findActiveStaff`, `findDeviceBySecret`                         |
| Zod schemas (in shared)  | camelCase + `Schema`; request bodies end in `BodySchema` | `saveSettingBodySchema`, `pinSignInBodySchema`                  |
| Types from schemas       | `T` prefix                                               | `TSaveSettingBody`                                              |
| Interfaces               | `I` prefix                                               | `ISetting`, `IRouteAuth`, `IRequestDevice`                      |
| Constants                | `UPPER_SNAKE_CASE`                                       | `MAX_WRONG_PINS`, `DEVICE_TOKEN_HEADER`                         |
| Error codes              | `area.problem`                                           | `setting.changed_elsewhere`, `auth.pin_locked`                  |
| Event types              | `entity.what_happened`                                   | `setting.changed`, `kot.created`                                |
| Prisma models and fields | PascalCase models, camelCase fields                      | `Device.failedPinCount`                                         |
| Env settings             | `UPPER_SNAKE_CASE`                                       | `JWT_SECRET`                                                    |

Plain words, no vague `data`, `item` or `result` alone, booleans as questions (`isLocked`), up to about 5 words is fine.

## Routes

- Everything is under `/api/v1` (set in `app.ts`); a router's paths start at the module: `/settings/:key`.
- Plural nouns, ids in the path, the HTTP method is the action: `GET /devices`, `PUT /devices/:deviceId`.
- An action that is not plain create, read, update or delete is a POST on the record: `/devices/:deviceId/approve`, `/bills/:billId/cancel`.
- Quantities in a change are absolute ("set it to 4"), never "+1", so the last change to arrive wins cleanly (rule CL-02).
- The current person's things come from the token (`GET /auth/me`), never `/staff/:myId`.

## Response shape

- Success: the object itself, 200, or 201 for a create. A resend of a create: 200 with the saved object.
- Small bounded lists: an array. Lists that grow every day: `{ rows, nextCursor }` (at most 50 a page), as each spec defines.
- Errors: `{ error: { code, message, details? } }`, always from `errorHandler` through `buildErrorBody`.
- Dates go out as ISO strings in UTC (JSON does this for `Date`). Money as integer paise.

## Validation (Zod 4, schemas in packages/shared)

- Parse in the route: `const body = saveSettingBodySchema.parse(req.body);`. A failure throws, and the handler answers 400.
- Strings: `.trim()`, `.min()`, `.max()`. Ids: `z.uuid()`. Fixed choices: `z.enum([...])`. Query numbers: `z.coerce.number().int()` with limits. Money: `amountPaiseSchema` from `schemas/limits.ts`.
- A JSON value read back from the database is parsed with its schema too, falling back to the default when it no longer fits (see `readValue` in `settings.service.ts`).
- Types come from the schema (`z.infer`), never written twice.

## Auth

- Two layers. **Device:** the `X-Device-Token` header, a random secret stored as a SHA-256 hash. `requireDevice` refuses an unknown secret (401) and a waiting or blocked device (403 `device.not_approved`). **Staff:** a PIN on an approved device, or the owner's password, gives a 12 hour JWT. `requireStaff` checks the token and then the database on every request, so removing a person, a role or a permission, or blocking their device, works at once.
- PINs and passwords are scrypt hashes (`lib/passwords.ts`). Every failure gets the same 401 (wrong PIN, unknown name, other branch), and a missing name takes as long to check as a wrong PIN.
- Wrong tries: 3 in a row lock a name for 5 minutes; 10 within 15 minutes on one device lock its PIN pad for 15 minutes (a right PIN never clears the device's count). The try is claimed before the slow check (`modules/auth/signInLocks.ts`).
- Never log, return, audit or emit a PIN, password, hash, token or device secret.

## Settings (environment)

`loadEnv()` in `src/env.ts` parses `process.env` with Zod once at start and stops on a missing or wrong value. `createApp` receives the result as `env`, and code below it gets the values it needs as arguments (`env.JWT_SECRET` into `createAuthRouter`). Never read `process.env.X` elsewhere, and never add a fallback secret. A new setting also goes into `.env.example` with a comment.

Business rules the owner can change (discount limits, numbering) are not env settings: they are `Setting` rows read through `src/modules/settings/` with defaults in `packages/shared/src/rules/ruleSettings.ts`.

## Prisma

- `select` what you return. Never select a hash or secret outside auth and devices.
- `findUnique` on `@id`/`@unique`; `findFirst` with `deletedAt: null` and `branchId`.
- A conditional update (`updateMany` with the expected state or version in `where`, then check `count`) is how a change refuses to overwrite someone else's.
- Changes that touch two or more tables, or write an audit row or event, go in `runInTransaction`.
- Migrations: `pnpm db:migrate` locally, commit the folder, name it for what changed (`device_pin_lock`). Check the SQL for table rebuilds that would drop hand-written CHECKs.
- A unique violation is `P2002`, not found on update is `P2025` (`Prisma.PrismaClientKnownRequestError`).
