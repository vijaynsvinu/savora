# Server modules (apps/server)

The server's own rules are in **`savora-api-style`**, which is written from the real code: the two-file module (`<module>.routes.ts` + `<module>.service.ts`), router factories mounted in `src/api.ts`, the auth checks built once and passed in as `IRouteAuth`, `getSignedInStaff(req)` and `getRequestDevice(req)`, `AppError` and the one `errorHandler`, transactions with an audit row and a live event, numbering, safe resends with `runOnce`, Prisma on SQLite and tests against a real temporary database. Read it before any server change; this file does not repeat it, so the two can't drift apart.

The example module to copy is `apps/server/src/modules/settings/`.

## What the server must keep for the other apps

These cross-app points are why the server looks the way it does. Keep them when you change it:

- **Schemas, types, permission keys and error codes live in `packages/shared`.** The web and phone apps validate with the same schemas and translate the same error codes (`errors.<code>` in `packages/shared/src/i18n/`). A new code is added there with its English text in the same PR.
- **The error body is `{ error: { code, message, details? } }`** (`buildErrorBody`). `packages/api-client` reads it as `TApiErrorBody`; the screens show the translation of `code`, never `message`, and fill placeholders like `{minutes}` from `details`.
- **Success returns the object itself** (201 on create, 200 for a resend of a create), so `api-client` types are the shared `I...` answer types with no wrapper.
- **Every change sends a live event** after the commit (see [realtime-events.md](realtime-events.md)); screens never poll.
- **Ids made on the device** (orders, payments, request ids) make resends safe for phones that were offline.
- **Money in paise, quantities in thousandths, tax in basis points, times in UTC**, in requests and answers alike.
