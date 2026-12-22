# What the source repo did, and what this skill changes

Source: `Vijaynsviji/Real-Time-Scalable-Chat-Application`, `backend/src`.

## Kept (this is Vijay's style)

- Feature folders with `Route / Controller / Service / Repo / Schema`, PascalCase names.
- `Utils/` for `prisma`, `redis`, helpers. Zod for request validation. Prisma + Postgres. bcrypt + JWT.
- Redis stream for write-heavy data, with a separate worker package.
- ESM with `.js` import suffixes, `strict` TypeScript, Vitest tests per feature.
- Thin controllers, services for rules, repos for data.

## Changed

| Source                                                                                                   | Problem                                                                  | Now                                                                             |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| try/catch in controller, service **and** repo, each logging `"Error in signupUser"`                      | Same error logged 3–5 times, wrong function names in the logs, noise     | No try/catch. Services throw `AppError`, `errorHandler` responds and logs once. |
| Services return `GetReturnMessageObject(404, Status.Error, null, "...")`, controllers copy it into `res` | An envelope built in the wrong layer, `Status` enum adds nothing         | Services return data or throw. Controllers build `{ message, data }`.           |
| `404` for invalid input                                                                                  | Wrong code, clients can't tell "bad input" from "missing"                | `400` (Zod), `404` only for missing records, `409` for duplicates.              |
| `(req: any, res: any)` and `if (!req \|\| !res) return null`                                             | No type safety, a dead check (Express always passes both)                | `(req: Request, res: Response)`                                                 |
| Repos `catch { return false }` / `return []`                                                             | A database outage looks like "no data", the service then replies `200`   | Repos throw. `[]` only means "none found".                                      |
| `throw("Unable to Update Public Key")`                                                                   | Throws a string, no stack                                                | `throw new AppError(...)`                                                       |
| `sendMessage(...)` not awaited                                                                           | A Redis failure is lost, the client is told it was saved                 | `await enqueueJob(...)`, `202` response.                                        |
| `process.env['JWT_SECRETE'] \|\| "JWT"`                                                                  | Typo in the name, and a guessable fallback secret means forgeable tokens | `env.JWT_SECRET` validated at startup, no fallback.                             |
| JWT without expiry                                                                                       | Stolen tokens work forever                                               | `expiresIn`                                                                     |
| No auth middleware, user id in the URL (`/conversations/:userId`), `sender_id` in the body               | Anyone can read any user's conversations and send as anyone              | `authenticate` middleware, user id from the token only.                         |
| Sign-in says "User not found" vs "wrong password"                                                        | Reveals which emails exist                                               | One message for both.                                                           |
| `console.log(req.body)` in sign-up, `console.log(response)` in user lookup                               | Passwords and user records land in logs                                  | No logging of bodies.                                                           |
| `/verify` takes the token in the POST body                                                               | Non-standard                                                             | `Authorization: Bearer` header + `GET /auth/me`.                                |
| Route paths with a trailing space `"/messages/:message_id "`                                             | Route never matches                                                      | Clean REST paths.                                                               |
| `findFirst` on unique columns, unbounded `findMany`, no `select`                                         | Slow and leaks fields                                                    | `findUnique`, cursor pagination, `select` constants.                            |
| `safeJSONParse` used on a JWT payload                                                                    | Helper exists to patch a typing problem                                  | `jwt.verify(...) as IAuthUser`, one cast at the door.                           |
| Commented-out Prisma calls left in repos                                                                 | Dead code                                                                | Removed, git keeps history.                                                     |
| `app.listen(8080)` hard-coded, `startRedisServer()` not awaited, no shutdown                             | Starts "healthy" with Redis down                                         | `env.PORT`, awaited startup, `SIGTERM` handler.                                 |
| Folder `tests/` has no controller tests for some features                                                | Gaps                                                                     | Service tests are mandatory per feature.                                        |

## Not over-defensive on purpose

The improvements **remove** code (try/catch layers, `if (!req)` checks, envelope builders) instead of adding more guards. The only extra checks added are the ones that protect data: Zod parsing at the door, the ownership check in the service, and the `P2002` duplicate catch.
