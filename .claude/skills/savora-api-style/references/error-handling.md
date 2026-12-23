# Error Handling

**Expected failures are thrown as `AppError` by the service, unexpected ones are left alone, and `errorHandler` in `src/lib/errorHandler.ts` turns both into the answer.**

## The kinds of failure

| Kind                      | Example                                     | Who creates it                                                                    | Answer                                            |
| ------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------- |
| Bad input                 | PIN `12`, missing field, body not JSON      | Zod `.parse()` in the route, `express.json()`                                     | 400 `validation.failed` with the field messages   |
| Expected business failure | not found, wrong state, someone saved first | the service: `throw new AppError(409, 'setting.changed_elsewhere', ..., current)` | that status and code, with `details` if given     |
| Unexpected                | database down, a bug                        | nobody, it just throws                                                            | 500 `server.internal`, logged once with the stack |

## AppError

```ts
throw new AppError(
  409,
  'setting.changed_elsewhere', // a key from ERROR_CODES in packages/shared/src/errors.ts
  'Someone else saved this setting. Check their change and try again.', // English, for logs and developers
  current, // details: what the screen needs, like the current value after a 409, or { minutes } for a lock
);
```

- The `code` is what the apps translate (`errors.<code>` in `packages/shared/src/i18n/en.ts`). The apps never show the English `message`.
- Adding a code: add it to `ERROR_CODES` **and** its English text to `en.ts` in the same change. The text may use `{name}` placeholders that the screen fills from `details` (`{minutes}`).
- A helper that builds a repeated error returns it, and the caller throws: `throw conflict(before);` (see `settings.service.ts`).

## Door, middle, top (from the ET365 style)

Check once where the data comes in, trust it inside, and catch once at the top.

- **The door:** the route parses `req.body`, `req.query` and every `req.params` id with the shared Zod schema, and the socket handler checks what a client sends the same way (`safeParse`, then an ack with `validation.failed`). Nothing raw goes past the route.
- **The middle:** a service gets typed values and does **not** check them again. It checks only what can really be missing (a row that may not exist, an optional field) and throws `AppError`. No `try/catch`, no catch and rethrow.
- **The top:** one `errorHandler` for Express. Where there is no Express above you, you are the top and must catch yourself: a socket message handler, a timer, a callback that runs after the commit, and anything started with `void` and not waited for. Each one catches, logs with `logger.error`, and (for a socket message) answers the client. `installProcessGuards` (`lib/processGuards.ts`) is the last net under all of them: a stray rejected promise is logged and the server carries on, an uncaught exception stops it cleanly with code 1 so Docker restarts it.
- **Stored JSON** that this server wrote and reads back (an event payload, a saved answer) may be parsed with `JSON.parse`. JSON that a person or an older version could have left behind (a setting, a device value) is parsed inside a `try` and checked with its schema, and falls back to the default.
- **An index read or a `find` can be undefined:** `list[0]?.id`, never `list[0].id` (`noUncheckedIndexedAccess` is on, so the compiler says so). Do not add `?.` or `!` to a value that is already typed as present.
- **Cleanup goes in `finally`**, so a failure never leaves a lock, a timer or a half-done state behind.

## What each layer does

```ts
// Service: guards throw, nothing is caught (from devices.service.ts)
export async function approveDevice(
  db: TDb,
  actor: IActor,
  deviceId: string,
): Promise<IDevice> {
  return runInTransaction(db, async (tx) => {
    const before = await findInBranch(tx, actor.branchId, deviceId); // throws 404

    if (!deviceLifecycle.canMove(before.status, 'approved')) {
      throw new AppError(
        409,
        'request.conflict',
        'This device is already approved.',
      );
    }

    // ...conditional update, audit row, event
  });
}

// Route: parse, call, send. A throw goes to errorHandler by itself (Express 5).
router.post('/devices/:deviceId/approve', ...canManage, async (req, res) => {
  const deviceId = deviceIdSchema.parse(req.params.deviceId);

  res.json(await approveDevice(db, getSignedInStaff(req), deviceId));
});
```

## When a try/catch IS right

Only when you do something useful with the error. Otherwise let it rise.

- **Turn a known database error into the right answer:** `runOnce` catches `P2002` (two copies of a request saved at once) and answers with the saved result; anything else is rethrown.
- **Best-effort work that must not fail the request:** saving "last seen" for a device logs and carries on (`findDeviceBySecret`); an after-commit callback that fails is logged, because the data is already saved (`runInTransaction`).
- **A stored value that no longer parses:** falls back to the default instead of breaking every screen (`readValue` in settings).
- **Cleanup that must always run:** `try { ... } finally { ... }`.

Always rethrow what you don't handle, and never `catch (e) { throw new Error(e.message) }` (it loses the stack).

## Logging

- `errorHandler` logs every 500 once, with the method and path. Don't log the same error again in a service.
- Use `logger` from `src/lib/logger.ts` (quiet in tests), never `console.log`.
- Never log bodies, PINs, passwords, tokens, device secrets or whole rows.

## Don'ts

- `try { ... } catch { return null; }` in a service: the caller can't tell "not found" from "database down".
- `res.status(404)` for bad input. That's 400 (Zod does it).
- 403 for another branch's record. That's 404, so ids give nothing away.
- `throw 'text'`. Always `AppError` or `Error`.
- Sending an unknown error's `message` to the client.
- Answering from a service with `{ statusCode, data }`. Services return data or throw.
