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

## Who is this server: `/hello`

Open <http://localhost:3000/api/v1/hello>. You should see the server's own id, its version, `minAppVersion` `0.0.0`, an empty `features` list and `maintenance` `false`. Restart the server and ask again: the **id is the same**. A phone uses it to know it has found its own shop, not some other machine at the same address.

## The internal port

<http://127.0.0.1:3002/api/v1/health> answers the same health check, **on this computer only**: from another computer on the Wi-Fi it does not open. Under Docker it is for now reachable only from inside the container (item 10.2 changes that). Nothing else is served there (`/api/v1/hello` gives 404). `INTERNAL_PORT` in `.env` changes it. If the port is taken, the server logs it and carries on.

Not built yet: the certificate and HTTPS, the pairing QR's new fields and the local address in `GET /devices/me` (the next part of item 1.9), then `savora.local`.

## Tested automatically

(`apps/server/tests/app.test.ts`)

- health says ok when the database answers
- health says **503** with `"database": "down"` when the database query fails

## Related

- [Errors, logging and shutdown](../lib/errors-and-logging.md): what every other call answers when something goes wrong.
