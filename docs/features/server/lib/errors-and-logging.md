# Errors, logging and safe shutdown

**Code:** `apps/server/src/lib/` (`AppError.ts`, `errorHandler.ts`, `requestLogger.ts`, `logger.ts`, `shutdown.ts`) and `src/app.ts`. **Built in:** item 1.2.

## What it does

The shell every feature plugs into:

- **One error shape:** every problem, from any feature, answers `{ "error": { "code": "...", "message": "..." } }`. Screens turn the `code` into the user's language.
- **Request log:** the server prints one line for every request. It never prints what was sent (PINs and tokens could be in it).
- **Safe shutdown:** when the server is stopped, it finishes the requests it is doing and closes the database properly.
- **A last safety net:** a forgotten promise that fails is written to the log and the server keeps running. An error nothing caught stops the server cleanly (exit code 1) and Docker starts it again.

## Before you start

Do the one-time steps in the [README](../../README.md#before-you-try-anything-one-time-about-5-minutes) and keep `pnpm dev` running.

## Try it

### 1. A path that does not exist

Open <http://localhost:3000/api/v1/nothing-here> in a browser. You should see **404** and the shared error shape:

```json
{
  "error": { "code": "request.not_found", "message": "We could not find that." }
}
```

### 2. Broken data

Send this (the body is not valid JSON). You should see **400** `validation.failed`.

```text
curl -X POST http://localhost:3000/api/v1/auth/pin -H "Content-Type: application/json" -d "{bad"
```

### 3. The request log

Look at the terminal where `pnpm dev` runs. Every call you made printed one line:

```text
GET /api/v1/health 200 6ms
GET /api/v1/nothing-here 404 1ms
```

Check that a query string like `?pin=1234` is **not** shown if you add it to a URL.

### 4. Safe shutdown

Press **Ctrl+C** in the `pnpm dev` terminal. The program should end within a second or two and not hang.

On Linux (the restaurant's mini PC) you also see `Shutting down...`. On Windows, Ctrl+C may end the program before it can print that. This is a Windows habit, not a fault. The real shutdown steps are tested automatically (below).

## Tested automatically

(`apps/server/tests/errorHandler.test.ts`, `app.test.ts`, `shutdown.test.ts`)

- every kind of error gives the right status and shape: expected problems, wrong input, broken JSON, an unknown path
- a real bug shows the user nothing technical, only "Something went wrong.", and the full detail goes to the log
- one log line per request, without the query string
- shutdown stops the server, closes the database once, exits with 0, and exits with 1 if closing fails

## Good to know

- **The server never translates.** It sends a stable `code` and, for the numbers inside a sentence, `details` (like `{ minutes: 5 }`). A screen calls `translateApiError(language, body)` from `@savora/shared`, which finds the text for `errors.<code>` in the person's language and fills the numbers in. The English `message` is only for logs and developers.

- Error **messages** are in English. The `code` is what screens translate (`errors.<code>` in `packages/shared`).
- Shutdown waits up to 10 seconds for running requests to finish. After that it exits anyway.

## Related

- [Health check](../modules/health.md)
