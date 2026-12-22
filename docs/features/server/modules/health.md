# Health check

**Code:** `apps/server/src/modules/health/`. **Built in:** item 1.2. **Request file:** [docs/api/health.http](../../../api/health.http).

## What it does

One call that says whether the server is up and the database answers. The owner's phone and the Docker setup use it to know the server is healthy. It needs no sign-in.

## Before you start

Do the one-time steps in the [README](../../README.md#before-you-try-anything-one-time-about-5-minutes) and keep `pnpm dev` running.

## Try it

### Ask the server

Send **"Is the server up"** in [docs/api/health.http](../../../api/health.http), or open <http://localhost:3000/api/v1/health> in a browser.

You should see **200**:

```json
{ "status": "ok", "database": "ok", "version": "0.0.0" }
```

### What you cannot easily try by hand

The "database is down" answer (**503**, `"database": "down"`) needs a broken database, which is awkward to make safely. It is tested automatically instead.

## Tested automatically

(`apps/server/tests/app.test.ts`)

- health says ok when the database answers
- health says **503** with `"database": "down"` when the database query fails

## Related

- [Errors, logging and shutdown](../lib/errors-and-logging.md): what every other call answers when something goes wrong.
