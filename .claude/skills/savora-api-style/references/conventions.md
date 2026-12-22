# Conventions

## Naming

| Thing                 | Style                                       | Example                                            |
| --------------------- | ------------------------------------------- | -------------------------------------------------- |
| Feature folder, files | PascalCase                                  | `Conversation/ConversationService.ts`              |
| Functions             | camelCase, verb first, says what comes back | `getTasksForUser`, `findTaskById`, `insertTask`    |
| Zod schemas           | PascalCase + `Schema`                       | `CreateTaskSchema`                                 |
| Types from schemas    | `T` prefix                                  | `TCreateTaskBody`                                  |
| Interfaces            | `I` prefix                                  | `IAuthUser`                                        |
| Constants             | `UPPER_SNAKE_CASE`                          | `TASK_SELECT`                                      |
| DB columns            | `snake_case` as in Prisma                   | `owner_id`                                         |
| Env vars              | `UPPER_SNAKE_CASE`                          | `JWT_SECRET` (fix the source's `JWT_SECRETE` typo) |

The source repo mixes `GetAllConverationForParticularUser` (PascalCase, typo), `addConversation` and `signup`. Use camelCase and check spelling.

Layer verbs:

- **Controller:** `createX`, `getXList`, `getX`, `updateX`, `deleteX` (the HTTP action).
- **Service:** says the rule, `getTasksForUser`, `updateTaskForUser`, `assertUserExists`.
- **Repo:** says the query, `findXById`, `findXsByYId`, `insertX`, `updateX`, `deleteX`, `countXs`.

Same naming rules as the frontend skill: plain words, no vague `data`/`item`/`result` alone, booleans as questions, long is fine up to about 5 words.

## Routes

- Plural nouns, ids in the path, HTTP verb carries the action.
  - `GET /conversations` (the current user's, from the token, not `/conversations/:userId`)
  - `GET /conversations/:conversationId`
  - `POST /conversations`
  - `GET /conversations/:conversationId/messages?cursor=…&limit=20`
  - `POST /conversations/:conversationId/messages`
  - `PATCH /messages/:messageId`, `DELETE /messages/:messageId`
- `conversationId` goes in the **path**, not the query string (the source mixes both).
- No trailing spaces or slashes. (The source has `"/messages/:message_id "` with a trailing space, which never matches.)
- Group by prefix in `app.ts` if you want versioning: `app.use("/api/v1", router)`.

## Response shape

```json
{ "message": "Task created.", "data": { "...": "..." } }
```

Errors: `{ "message": "Task not found.", "data": null }`. Lists: `data: { items: [...], nextCursor: "..." | null }`.

## Validation (Zod 4)

- `z.email()` for emails, `.trim()` and `.max()` on strings, `.min(8).max(72)` on passwords (bcrypt truncates at 72 bytes), `z.enum([...])` for fixed choices, `z.coerce.number()` for query numbers.
- Parse in the controller: `Schema.parse(req.body)`. Don't use `safeParse` + manual `if (!success) return res.status(...)`, the thrown `ZodError` already becomes `400`.
- Never trust `req.body` types: no `req.body as X`.

## Auth and security

- JWT payload `{ userId, email }`, signed with `env.JWT_SECRET`, with `expiresIn`. Verify in `authenticate` only.
- Passwords: bcrypt, `env.SALT_ROUNDS` (10–12). Never in a response, a log or a JWT.
- Ownership: every read/update/delete of a user-owned record checks `record.owner_id === req.user.userId`. Return `404` when it isn't theirs.
- Don't accept `sender_id`/`user_id` from the body when it should be the logged-in user. (The source's `MessageBodySchema` takes `sender_id` from the client, so anyone can send as anyone.)
- `helmet()`, `cors({ origin })` with a fixed origin list in production, `express.json({ limit })`.
- Rate-limit `/auth/*` (`express-rate-limit`), for example 10 requests per minute per IP.
- Secrets come from `env`. `.env` is in `.gitignore` and `.dockerignore`.

## Environment

`config/env.ts` parses `process.env` with Zod once. Everywhere else import `env`. Never read `process.env.X` directly, and never add `|| "default-secret"`.

## Prisma

- `utils/prisma.ts` has the only client. Only `*Repo.ts` imports it.
- Always `select`. Keep a `<MODEL>_SELECT` constant for public fields. Never select `password` outside the Auth repo.
- `findUnique` when filtering by `@id`/`@unique` (the source uses `findFirst` for those).
- Cursor pagination (`take`, `cursor`, `skip: 1`) ordered by a unique, indexed column. Cap `limit` at 50.
- Several writes that must succeed together: `prisma.$transaction([...])`.
- Prisma's unique-violation error code is `P2002`, not found on update/delete is `P2025`.
- Migrations: `npx prisma migrate dev --name <what_changed>` locally, `migrate deploy` in CI/production. Names say what changed (`add_public_key`), not `removed` or `init2`.
- `BigInt` ids: `setupBigIntSerialization()` is already called in `app.ts`.

## Formatting

Same as the frontend skill: 4 spaces, double quotes, semicolons, one parameter per line when there are 2+, blank line before the final `return`, comments only for why. No `console.log`, no commented-out code (git remembers it).
