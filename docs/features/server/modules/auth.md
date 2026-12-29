# Staff sign-in

**Code:** `apps/server/src/modules/auth/`, `src/lib/auth.ts`, `jwt.ts`, `passwords.ts`. **Built in:** items 1.4 and 1.5. **Request file:** [docs/api/auth.http](../../../api/auth.http).

## What it does

Staff prove who they are with a **PIN** (counter, kitchen, phones) or a **username and password** (owner and managers). The server answers with a **token**. The token says who the person is and what they may do, and lasts **12 hours** (one shift). After that they sign in again.

Three wrong tries in a row **lock that person for 5 minutes**. Ten wrong PINs within 15 minutes on **one device**, whichever names were picked, **lock that device's PIN pad for 15 minutes**, so nobody can get round the first lock by trying one name after another.

A PIN sign-in must come from an **approved device** (see [devices.md](devices.md)). The sample counter that `pnpm db:seed` adds is one, and `auth.http` already sends its secret. The owner's password sign-in works without a device, so the owner can always get in and approve one.

## Before you start

Do the one-time steps in the [README](../../README.md#before-you-try-anything-one-time-about-5-minutes), so the server is running and the sample people exist.

## Try it

Open [docs/api/auth.http](../../../api/auth.http) and click **Send Request** above each call.

### 0. See the names on the PIN pad

Send **"The names on the PIN pad"**. You should see **200** and the active people with a PIN. Remove the `X-Device-Token` line and send it again: you should see **401**.

### 1. Sign in with a PIN

Send **"Sign in with a PIN"** (Asha, the cashier, PIN `1234`).

You should see **200** and an answer like this (the token is a long text):

```json
{
  "token": "eyJhbGciOi...",
  "expiresAt": "2026-12-23T08:30:00.000Z",
  "staff": { "name": "Asha (cashier)", "roleName": "Cashier", ... },
  "permissions": ["bill.create", "bill.edit", "bill.reprint", "customer.manage",
                  "expense.add", "menu.view", "payment.take", "table.manage"]
}
```

Check: `expiresAt` is 12 hours from now. The permissions are the cashier's, and there is no `role.manage`.

With curl:

```text
curl -X POST http://localhost:3000/api/v1/auth/pin -H "Content-Type: application/json" -H "X-Device-Token: sample-counter-secret-for-trying-things-out-only" -d "{\"staffId\":\"00000000-0000-4000-8000-000000000102\",\"pin\":\"1234\"}"
```

### 2. Sign in as the owner with a password

Send **"Sign in with a username and password"** (`owner` / `owner-password-1`). You should see **200**, and `permissions` holds all 26 keys.

### 3. Ask who the token says you are

Send **"Who the token says you are"**. You should see **200** with the staff id, branch id and the permissions.

In the file this call uses the token from call 1 automatically. With curl, put your token after `Bearer `.

A PIN token belongs to the device it was made on: every call with it also sends that device's `X-Device-Token`. Send **"REFUSED: the cashier's PIN token without the device"**: you should see **401** `auth.unauthorized`. A token copied off a counter is no use anywhere else. The owner's password token needs no device.

### 3b. Sign out

Send **"Sign out"**. You should see **204**. Now send **"Who the token says you are"** again: **401**. Signing out ends every token the person holds, on every device, and cuts their live connection. Sign in again (call 1) to carry on.

### 4. Things that must be refused

Each of these must fail, and the answer always has the same shape: `{ "error": { "code": "...", "message": "..." } }`.

| Try this                                                    | You should see                                                                              |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Wrong PIN (`0000`) for the cook                             | **401** `auth.invalid_pin` "That PIN is not correct."                                       |
| A PIN of `12` or `abcd` or `1234567`                        | **400** `validation.failed` "pin: The PIN must be 4 to 6 digits."                           |
| A staff id that does not exist                              | **401** `auth.invalid_pin`, the same as a wrong PIN (so nobody can find out who works here) |
| Wrong password                                              | **401** `auth.invalid_credentials`                                                          |
| "Who the token says you are" with no token, or `Bearer abc` | **401** `auth.unauthorized` "Please sign in."                                               |
| A PIN token with no `X-Device-Token`, or another device's   | **401** `auth.unauthorized`                                                                 |

### 5. The 5 minute lock

1. Send the cook's wrong PIN (`0000`) **three times**. The first two give 401. **The third gives 429**: `auth.pin_locked` "Too many wrong tries. Try again in 5 minutes."
2. Now send the cook's **right** PIN (`5678`). It is **still refused with 429**. That is the point: a thief cannot keep guessing.
3. Either wait 5 minutes (a right PIN then works), or put the sample people back as they were by running `pnpm db:seed` again.

Also try: two wrong tries, then the right PIN (signs in, and the count starts again from zero), and wrong tries on Ravi do not lock Asha.

The password sign-in does **not** use this counter. It has its own limits (5 wrong per username and 10 per address in 15 minutes, answer **429** `rate.too_many_tries`), so wrong passwords from the internet never lock a PIN pad. See [../lib/rate-limits.md](../lib/rate-limits.md).

### 6. The 15 minute device lock

1. On the sample counter, send a wrong PIN (`0000`) twice for Asha, twice for Ravi and twice for the owner. Each gives **401** (no name is locked yet, because none had three).
2. Send a PIN three more times for a staff id that does not exist (`00000000-0000-7000-8000-000000000000`). Those count for the device too, and give **401**, the same answer as a wrong PIN.
3. Send it once more. That is the **tenth** wrong PIN, and it gives **429** `auth.device_pin_locked` "Too many wrong PINs on this device. Try again in 15 minutes."
4. Now send Asha's **right** PIN (`1234`) from this device. It is **still refused with 429**: the whole PIN pad is locked, not one name.
5. The owner's password sign-in still works (it needs no device). Run `pnpm db:seed` to put the sample counter back to normal.

A right PIN in between does **not** clear the device's count (it only gives back its own try), so nobody can reset it with their own PIN. The count starts again 15 minutes after the first PIN tried in the window, right or wrong (a fixed window, not a sliding one).

## Tested automatically

You can skip retesting these (35 tests, in `apps/server/tests/modules/auth.test.ts` and `tests/lib/credentials.test.ts`):

- right and wrong PIN and password, inactive people, removed people, people whose role was removed, people with no PIN
- the lock: exact timing (3rd wrong try, minutes left counting down, free again after 5 minutes), counted correctly when tries arrive at the same moment, and a count left full by a request that failed half way still ends after 5 minutes
- the device lock: the 10th wrong PIN across five names locks the PIN pad for 15 minutes (even for another name's right PIN), other devices still work, unknown and other-branch names count, a right PIN in between does not clear the count, the count starts again after 15 minutes, a burst of guesses on one name does not lock the device, a sign-in refused over the limit sets no lock and costs the name nothing, a name already locked does not count
- a token that is changed, signed with another secret, signed another way, made with a permission that does not exist, or past 12 hours is refused
- a PIN token works only with its own device's secret, and stops at once when that device is blocked
- sign out ends that token and every other token of the person, PIN or password, and writes `auth.sign_out`
- the PIN is stored only as a salted hash, never the PIN itself

## Good to know, and not built yet

- **A person's permissions are read from the database on every request.** If you change a role, remove a permission or move a person to another role, it works on their next request, not at their next sign-in (decision 43).
- **The list of staff names for the PIN pad** is not built. It must only work on an approved device, so it comes in 1.5. Until then PIN sign-in needs the staff id.
- **No screens yet.** This is the server only. The sign-in screens come with the web and phone apps.
- **No way to add staff yet** except `pnpm db:seed`. Staff screens come later.
- **Changing `JWT_SECRET`** signs everyone out.
