# Limits on wrong tries

Code: `apps/server/src/lib/rateLimit.ts`. Spec: [everyday-rate-limits](../../../specs/everyday-rate-limits.md).

## What it does, in plain words

Three secrets can be guessed by someone who is not signed in: the owner's
**password**, a **pairing code** and the **setup code**. This stops anyone from
trying them again and again.

- Only **wrong** tries count. A right answer gives its own try back.
- When a limit is full the answer is **429** ("Too many tries. Try again in N
  minutes") and nothing is checked, even if the answer would have been right.
- Everything resets 15 minutes after the first counted try.

| What                | Counted against    | Limit in 15 minutes |
| ------------------- | ------------------ | ------------------- |
| Password sign-in    | the address        | 10 wrong            |
| Password sign-in    | the username typed | 5 wrong             |
| Pairing code (join) | the address        | 10 wrong            |
| Setup code          | the address        | 10 wrong            |

The username limit counts a name that does not exist the same way, so a lock
never shows a stranger which usernames are real.

Wrong passwords no longer touch the PIN. A person locked out of the password can
still sign in with their PIN at an approved device. The PIN keeps its own locks
(3 wrong on a name, 10 wrong on a device).

## Where the address comes from

The address of the connection. Behind the Cloudflare Tunnel that is the tunnel
connector, so everyone from the internet would share one address, which makes
the address limit one limit for the whole internet. To count each visitor
separately, set `TRUST_PROXY` in `apps/server/.env` to the connector's address.
The Docker compose file already does this: the connector has the fixed address
`172.28.0.10` and only that address is trusted. Do not trust a wide range: it
would let anyone on the Wi-Fi invent an address.

## Try it by hand

1. `pnpm dev`, then send `POST /api/v1/auth/password` from `docs/api/auth.http`
   with a wrong password for the same username six times.
2. The sixth answer is `429` with `error.code` `rate.too_many_tries` and
   `error.details.minutes` of 15, even if you type the right password.
3. Try another username: it is not refused yet (the address limit is 10).
4. Restart the server to clear the counts while you test. They live in memory
   only, so nothing is left in the database.
5. The same works for `POST /api/v1/devices/join` with a wrong code (ten tries),
   and for a setup save with a wrong `x-setup-code` (ten tries).

## For the next feature

Put a new guessable secret behind `runWithTries([[limit, key]], work)` (the
answer is checked inside `work`), or `claimTries([...])` when there is no single
place to run it, as the setup code check does. Add the limit in
`createRateLimits`.
