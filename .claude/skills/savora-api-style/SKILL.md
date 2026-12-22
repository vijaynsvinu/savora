---
name: savora-api-style
description: Vijay's way of building a Node.js + Express + TypeScript + Prisma (PostgreSQL) + Zod API server in Savora. Use it whenever you create or change backend code, including a new feature module (Route, Controller, Service, Repo, Schema), middleware, auth, validation, error handling, Prisma queries, Redis/queue writes, env config or tests. Built from Vijay's Real-Time-Scalable-Chat-Application backend, with its inconsistencies fixed.
---

# Savora API Style (Express + TypeScript + Prisma)

> **In the savora repo, read `savora-project-rules` first.** Where it differs from this skill (formatting is Prettier, SQLite not Postgres, shared Zod schemas, design tokens, i18n, `pnpm check`), **it wins**. Git changes follow `savora-git-workflow`.
> **Savora server differences:** SQLite (not Postgres), no Redis queue (Socket.IO events instead), modules live in `apps/server/src/modules/<module>/` with routes + service + schemas, Zod schemas live in `packages/shared`, no `.js` import suffix, and `loadEnv()` replaces `config/env.ts`. The layering, error handling (`AppError` + one `errorHandler`), status codes, ownership checks and Prisma rules here still apply.

Based on the `backend/src` folder of Vijay's `Real-Time-Scalable-Chat-Application`. The **structure and layering are kept as they are**. The error handling, status codes, typing and security are improved, because the source repeats a try/catch in every layer, returns `404` for bad input, uses `any` for `req`/`res` and swallows database errors.

Files in this skill:

- [references/architecture.md](references/architecture.md): folder layout, the layers and what each may do, request flow, queue pattern.
- [references/error-handling.md](references/error-handling.md): `AppError`, the central error handler, status codes, what to log.
- [references/conventions.md](references/conventions.md): naming, response shape, validation, Prisma rules, auth and security checklist, env config.
- [references/testing.md](references/testing.md): Vitest style for services and controllers.
- [references/source-review.md](references/source-review.md): what the original repo did, what changed here and why.
- [code/](code/): a complete working **Task** feature plus the shared middleware and utils. See [code/README.md](code/README.md). **Copy these when you build a new feature.**

## 0. Before writing anything

- Open one existing feature folder (it has the full pattern) and the shared `middleware/` and `utils/` folders. Match them.
- Reuse `AppError`, `authenticate`, `prisma`, `env`. Don't create a second version of any of them.
- Change only what the task needs. If you notice a bug elsewhere, mention it.
- Before pushing run `pnpm format` and `pnpm check`. Create migrations with `pnpm db:migrate` on the local dev database only, and commit the generated folder. Never run anything against a real restaurant database.
- Stack: Node 20+, ESM (`"type": "module"`), TypeScript `strict`, Express 5, Prisma 7 with the `pg` adapter, Zod 4, Vitest.

## 1. Layers (one job each)

```text
Route  →  Controller  →  Service  →  Repo  →  Prisma / Redis
```

| Layer          | File                     | Does                                                                                          | Doesn't                                                                            |
| -------------- | ------------------------ | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **Route**      | `<Feature>Route.ts`      | Maps method + path to a controller, adds `authenticate`.                                      | Any logic.                                                                         |
| **Controller** | `<Feature>Controller.ts` | Reads `req`, parses it with the Zod schema, calls **one** service function, sends `res`.      | Business rules, Prisma, try/catch.                                                 |
| **Service**    | `<Feature>Service.ts`    | Business rules. Calls repos. **Throws `AppError`** for expected failures. Returns plain data. | Know about `req`/`res`. Build `{ statusCode, status, data }` envelopes. Try/catch. |
| **Repo**       | `<Feature>Repo.ts`       | The only place that talks to Prisma, Redis or other stores. Returns plain data.               | Business rules. Swallow errors.                                                    |
| **Schema**     | `<Feature>Schema.ts`     | Zod schemas, and the TypeScript types from `z.infer`.                                         |                                                                                    |

Controllers never import repos. Repos never import services. Services of one feature may call another feature's **service**, not its repo.

## 2. Folder layout

```text
src/
├── index.ts                  # starts the server: connect, listen, shutdown
├── app.ts                    # builds the Express app (so tests can import it)
├── config/env.ts             # reads and validates process.env once
├── middleware/
│   ├── authenticate.ts
│   └── errorHandler.ts
├── utils/
│   ├── AppError.ts
│   ├── prisma.ts
│   ├── redis.ts              # only if the project uses a queue
│   └── helperfunctions.ts    # small pure functions shared by features
├── <Feature>/                # PascalCase, one folder per feature (Auth, User, Task...)
│   ├── <Feature>Route.ts
│   ├── <Feature>Controller.ts
│   ├── <Feature>Service.ts
│   ├── <Feature>Repo.ts
│   └── <Feature>Schema.ts
├── generated/prisma/         # generated, never edited
└── tests/<Feature>/<Feature>Service.test.ts
```

A new feature is **always** these five files in a new folder, plus one `app.use(...)` line in `app.ts`.

## 3. Errors: throw in the service, catch once

Full guide: [references/error-handling.md](references/error-handling.md).

- A service **throws** `new AppError(statusCode, "message")` for anything the client caused (not found, duplicate, wrong password).
- Express 5 forwards a rejected async handler to the error handler by itself. So **controllers, services and repos have no try/catch**.
- `middleware/errorHandler.ts` is the one place that turns an error into a response:
  - `AppError` → its status code and message.
  - `ZodError` → `400` with the field messages.
  - anything else → logs it with the stack and sends a generic `500`. The real message never reaches the client.
- Add a try/catch **only** when you can do something useful: retry, fall back, add a clearer message, or clean up. Always rethrow what you can't handle.
- Never return `false`, `[]` or `null` from a repo to mean "it failed". A failed query must throw. `[]` means "found nothing".
- Never `throw "string"`.

## 4. Status codes and response shape

| Situation                                     | Code  |
| --------------------------------------------- | ----- |
| Created                                       | `201` |
| OK                                            | `200` |
| Accepted for background processing (queue)    | `202` |
| Bad input (Zod failed, missing param)         | `400` |
| Missing, bad or expired token                 | `401` |
| Logged in but not allowed (not the owner)     | `403` |
| Not found                                     | `404` |
| Duplicate (email exists, conversation exists) | `409` |
| Unexpected                                    | `500` |

Every response has this shape: `{ message: string, data: T | null }`.

```ts
res.status(201).json({ message: 'Task created.', data: task });
```

Errors from the handler use the same shape with `data: null`.

## 5. Validation and typing

- Every body, query and params object is parsed with a Zod schema in the controller, **before** the service is called: `const body = CreateTaskSchema.parse(req.body);`. A failure throws, and the error handler sends `400`.
- Types come from the schema: `export type TCreateTaskBody = z.infer<typeof CreateTaskSchema>;`. Don't write the type twice.
- Controllers use `(req: Request, res: Response)` from `express`. **Never `req: any`.**
- Services take plain typed arguments (`createTask(ownerId: string, body: TCreateTaskBody)`), not `req`.
- The id of the current user comes from the token (`req.user.userId`), **never** from the URL or body. That is what stops one user from reading another user's data.

## 6. Naming

- Folders and files: PascalCase (`Task/TaskService.ts`).
- Functions: camelCase, verb first, saying what comes back. The layer prefix pattern is: Controller `createTask`, `getTaskList`, Service `createTask`, `getTasksForUser`, Repo `insertTask`, `findTaskById`, `findTasksByOwnerId`.
- Repo verbs: `find…` (may return `null`/`[]`), `insert…`, `update…`, `delete…`, `count…`.
- Schemas: `CreateTaskSchema`, types `TCreateTaskBody`. Interfaces `I…`, type aliases `T…`, as in the frontend skill.
- Routes are REST: plural nouns, no verbs, ids in the path: `GET /tasks`, `POST /tasks`, `PATCH /tasks/:taskId`, `DELETE /tasks/:taskId`. No spaces or trailing characters in paths.
- Database columns stay `snake_case` as in the Prisma schema. JSON the API sends may use the same names, but pick one style per API and keep it.
- Imports end in `.js` (ESM with `NodeNext`): `import { prisma } from "../utils/prisma.js";`.

More: [references/conventions.md](references/conventions.md).

## 7. Prisma and data

- One `prisma` client in `utils/prisma.ts`. Import it only in `*Repo.ts` files.
- `select` only the columns you return. **Never return `password`.** Use a shared `select` constant for a model's public fields.
- List endpoints are paginated (`take` + cursor). Never return an unbounded list.
- Changes touching 2+ tables go in `prisma.$transaction`.
- Add an index (`@@index`) for every column you filter or sort by in a list query.
- Schema changes go through a migration, never `db push`, on anything shared.

## 8. Queue writes (only when the project uses the Redis stream pattern)

The chat project pushes writes to a Redis stream and a worker saves them in batches. If the task says to follow that pattern, see [architecture.md §5](references/architecture.md#5-queued-writes-the-redis-stream-pattern). In short: the Repo's `enqueue…` function builds the record (with the id generated here), pushes `{ type, Data }` and the API answers `202`. **Await the push**, and let a failure throw, otherwise the client is told "saved" when it wasn't.

## 9. Security checklist (every new endpoint)

- [ ] Protected route has `authenticate`. Public ones are only sign-up, sign-in and health.
- [ ] The service checks the user is allowed to touch **this** record (owner check → `403`/`404`).
- [ ] Input parsed by Zod, strings have `.max()`, passwords are hashed with bcrypt and never returned or logged.
- [ ] No `console.log` of bodies, tokens or passwords.
- [ ] Secrets only from `env`, **no fallback secret** in code. The server must refuse to start without them.
- [ ] CORS is limited to known origins in production, and `helmet` and a rate limit are on the auth routes.

## 10. Final check

- [ ] The feature has exactly Route, Controller, Service, Repo, Schema, and is mounted in `app.ts`.
- [ ] No try/catch in Controller, Service or Repo (unless it retries, falls back or cleans up).
- [ ] Services throw `AppError` with the right status code. No `{ statusCode, status, data }` envelopes returned from services.
- [ ] Controllers parse input with Zod first, call one service function, and send `{ message, data }`.
- [ ] No `any` for `req`/`res`. No commented-out code. No `console.log`.
- [ ] Prisma only in repos, `select` used, lists are paginated, password never leaves the repo.
- [ ] A service test exists for the happy path and each thrown `AppError`.
- [ ] Formatting is whatever Prettier outputs (`pnpm format`). The readability habits stay: blank line before the final `return`, one idea per line.
