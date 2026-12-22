# Architecture

## 1. Request flow

```text
HTTP request
  → app.ts: helmet, cors, express.json
  → Route:      matches method + path, runs `authenticate` if protected
  → Controller: Zod-parses req.body / req.params / req.query, calls one service function
  → Service:    business rules, throws AppError, calls repos
  → Repo:       Prisma / Redis
  ← Service returns plain data
  ← Controller sends { message, data }
  ← (any throw, at any step) errorHandler sends { message, data: null }
```

A throw anywhere in this chain skips to `errorHandler`. That is why no layer needs its own try/catch.

## 2. Layer rules in detail

**Controller**

- One service call per handler. If you need two, the Service should do the combining.
- Gets the current user from `req.user!.userId` (set by `authenticate`). The `!` is safe because the route is protected, and a missing user would already be a `401`.
- Sends `res.status(code).json({ message, data })`. The success code is chosen here (`201` for create).

**Service**

- Takes typed arguments, not `req`.
- Does the ownership check (`getOwnedTask` in `code/src/Task/TaskService.ts`).
- Returns data. Never `{ statusCode, status, data, statusText }`.
- May call another feature's service (`UserService.assertUserExists(id)`), never another feature's repo.

**Repo**

- One function = one query (or one transaction). Named after the query: `findTaskById`, `findTasksByOwnerId`.
- `findX` returns the record or `null`. `findXs` returns an array (possibly empty).
- Has `select` on every query.

## 3. Cross-feature calls

Conversation needs to check that a user exists:

```ts
// ConversationService.ts
import * as userService from '../User/UserService.js';

await userService.assertUserExists(otherUserId); // throws AppError(404) itself
```

Not `UserRepo.checkValidUserOrNot` from the Conversation feature. The Service owns the rule and its message.

## 4. Auth feature (what it contains)

- `POST /auth/signup`: Zod parse → `409` if the email exists → hash with bcrypt (`env.SALT_ROUNDS`) → insert → return the user **without** `password`.
- `POST /auth/signin`: find by email → bcrypt compare → sign JWT `{ userId, email }` with `expiresIn: env.JWT_EXPIRES_IN`. Use the same message for "no such email" and "wrong password" (`"Invalid email or password."`, `401`) so attackers can't discover which emails exist.
- `GET /auth/me` (protected): replaces the old `/verify` that took a token in the body. The token comes from the header, and `authenticate` has already verified it.

## 5. Queued writes: the Redis stream pattern

Used in the chat project for write-heavy data (messages). The API doesn't write to Postgres. It pushes a job to a Redis stream, and `backend-worker` reads the stream and saves in batches. This keeps API responses fast and protects the database during spikes.

```ts
// utils/redis.ts
export const enqueueJob = async (type: string, data: object): Promise<void> => {
  await redis.xAdd('chat-stream', '*', {
    message: JSON.stringify({ type, Data: data }),
  });
};

// MessageRepo.ts
export const enqueueMessage = async (
  conversationId: string,
  body: TMessageBody,
) => {
  const message = {
    message_id: uuidv4(),
    conversation_id: conversationId,
    ...body,
  };

  await enqueueJob('SaveMessage', message);

  return message;
};

// MessageController.ts: 202 = accepted, not yet saved
res.status(202).json({ message: 'Message accepted.', data: message });
```

Rules:

- **Generate the id in the API** (uuid) so the client has it before the worker saves.
- **`await` the push.** The source calls `sendMessage(...)` without `await`, so a Redis failure is silently lost and the client is told "saved".
- Job `type` is PascalCase verb+noun (`SaveMessage`, `UpdateMessage`, `DeleteMessage`) and must match a handler in the worker.
- Validate everything **before** enqueueing. The worker can't send an error back to the user.
- Reads still go straight to Postgres. Be aware a just-queued write may not be readable for a moment.
- Connect Redis once at startup and fail startup if it can't connect (the source logs and continues, and then every write fails).

## 6. Worker (separate package)

`backend-worker/src/jobs/*`: reads the stream with a consumer group, groups jobs by `type`, writes each group with `createMany`/transactions, then `xAck`s. A bad job is logged and acked to a dead-letter stream so one poison message can't block the queue. Same `AppError`-free style: the worker has no HTTP, so it logs errors and decides retry or dead-letter.
