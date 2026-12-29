# Sign in

| Key        | Value                                                                                                                                                                                                                                                                                                                                                                             |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Everyday screens (feature plan, item 1); Staff item 3                                                                                                                                                                                                                                                                                                                             |
| Build plan | 1.4 `feature/auth-schema-and-pin` (built), 1.5 (PIN pad names), W0 and M0 (screens)                                                                                                                                                                                                                                                                                               |
| Screens    | Sign in at the counter `common-signin`, phone sign in `common-ph-signin`                                                                                                                                                                                                                                                                                                          |
| Depends on | [Device pairing](everyday-device-pairing.md) (the PIN pad's names need an approved device)                                                                                                                                                                                                                                                                                        |
| Status     | Built in PR #12 and #15: PIN and password sign in, 12 hour token, 5 minute lock. Built in 1.5: the PIN pad names and the approved-device check on PIN sign in. Built in PR (API review): 15 minute device lock after 10 wrong PINs within 15 minutes. Built in the security fixes (29 Dec 2026): a PIN token works only with its own device, and sign out. Not built: the screens |

## What it does

At the counter, staff pick their name on a PIN pad and type their PIN; the
owner signs in with a password (its wrong tries are limited on their own, see [limits on wrong tries](everyday-rate-limits.md)). On phones, staff sign in with a PIN. The
server answers with a sign-in token that lasts one shift (12 hours) and
carries the person's permissions. Three wrong tries lock that name for 5
minutes, and ten wrong PINs on one device within 15 minutes of the first PIN tried,
whichever names were picked, lock that device's PIN pad for 15 minutes. Everything a person does is saved under their name.

## User flow

```mermaid
flowchart TD
  s0{"Is this device approved?"} -->|No| p0[["Pair this device (common-ph-pair, set-devices)"]]
  s0 -->|Yes| s1[["Sign in at the counter (common-signin)"]]
  s1 --> d1{"Staff PIN or Owner?"}
  d1 -->|Staff PIN| a1["Pick your name (On shift now, or Show everyone)"]
  a1 --> a2["Type your PIN"]
  d1 -->|Owner| b1["Username and password"]
  a2 --> d2{"Right?"}
  b1 --> d2
  d2 -->|Wrong, under 3 tries| w1["App: That PIN is not correct (the same message for every failure)"]
  w1 --> a2
  d2 -->|Third wrong, or locked| w2["App: Locked. Try again in 5 minutes."]
  d2 -->|Tenth wrong on this device within 15 minutes, or device locked| w3["App: Too many wrong PINs on this device. Try again in 15 minutes, or use another device."]
  d2 -->|Yes| d3{"Shift open? (counter only)"}
  d3 -->|No| sh[["Start of shift (common-shift)"]]
  d3 -->|Yes| home["App: Opens Billing (or the role's first screen)"]
  sh --> home
  home --> t1{"12 hours passed?"}
  t1 -->|Yes| s1
  home --> so["Sign out: every sign-in of this person ends"]
  so --> s1
```

1. The counter shows "Who is at the counter? Pick your name and enter your
   PIN", with the counter name, branch and "Main computer connected".
2. **Staff PIN**: tap your name (people on shift now first, or Show
   everyone), then type your PIN.
3. **Owner**: type the username and password.
4. A wrong PIN shows "That PIN is not correct." (no count, so it gives
   nothing away); the third wrong try in a row locks the name for 5
   minutes. Ten wrong PINs within 15 minutes on one device, across any names, lock
   that device's PIN pad for 15 minutes (other devices and the owner's
   password still work).
5. Signed in: Billing opens (or the Start of shift screen when no shift is
   open). After 12 hours the person signs in again.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  participant UI as Sign in (common-signin)
  participant API as /api/v1/auth
  participant SVC as auth.service
  participant DB as SQLite (Prisma)
  UI->>API: GET /auth/pin-pad (device token header)
  API->>SVC: listPinPadStaff(device)
  SVC->>DB: Active staff of the device's branch with a PIN, who is checked in
  SVC-->>UI: IPinPadPerson[] (id, name, role, onShift)
  P->>UI: Taps Asha, types 1234
  UI->>API: POST /auth/pin (staffId, pin)
  API->>SVC: signInWithPin(body)
  SVC->>DB: Read Staff (pinHash, failedPinCount, pinLockedUntil) and the device's lock
  alt Device locked
    SVC-->>UI: 429 auth.device_pin_locked (nothing is counted)
  end
  SVC->>DB: Staff failedPinCount + 1 (before the PIN check)
  alt Name locked
    SVC-->>UI: 429 auth.pin_locked (the device's count is not touched)
  end
  SVC->>DB: Device failedPinCount + 1 within the 15 minute window (before the PIN check)
  alt Wrong PIN, unknown or inactive person
    SVC->>DB: Lock the name on the third, the device on the tenth
    SVC-->>UI: 401 auth.invalid_pin (same answer for every failure), or 429 when it just locked
  else Right PIN
    SVC->>DB: Reset the name's count, give back the device's one try, read role permissions
    SVC-->>UI: 200 ISignInResponse (token, expiresAt, staff, permissions)
  end
  UI->>UI: Keeps the token in memory (secure store on phones), hides what the permissions do not allow
  UI->>API: Every later call: Bearer token and the same device's X-Device-Token
  alt Token made on another device, or no device secret
    API-->>UI: 401 auth.unauthorized
  end
  P->>UI: Sign out
  UI->>API: POST /auth/sign-out
  API->>SVC: signOut(staff)
  SVC->>DB: Staff tokenVersion + 1, AuditLog auth.sign_out
  SVC-->>UI: 204, every token of the person and their live connections end
```

## API

| Method | Path             | Permission      | Body                       | Answer            |
| ------ | ---------------- | --------------- | -------------------------- | ----------------- |
| GET    | `/auth/pin-pad`  | approved device | none                       | `IPinPadPerson[]` |
| POST   | `/auth/pin`      | approved device | `pinSignInBodySchema`      | `ISignInResponse` |
| POST   | `/auth/password` | none (internet) | `passwordSignInBodySchema` | `ISignInResponse` |
| GET    | `/auth/me`       | signed in       | none                       | `IStaffContext`   |
| POST   | `/auth/sign-out` | signed in       | none                       | `204`             |

The schemas and `ISignInResponse` already exist in `packages/shared/src/auth.ts`.

```ts
interface IPinPadPerson {
  id: string;
  name: string;
  roleName: string;
  onShift: boolean; // checked in today, shown first
}
```

## Data

| Table                | Reads or writes | What changes                                                             |
| -------------------- | --------------- | ------------------------------------------------------------------------ |
| Staff                | reads, writes   | `failedPinCount`, `pinLockedUntil`, `tokenVersion` (sign out)            |
| AuditLog             | writes          | `auth.sign_out`                                                          |
| UserAccount          | reads           | Username and password hash                                               |
| Role, RolePermission | reads           | Permissions for the token                                                |
| Device               | reads, writes   | Approved (from 1.5); `failedPinCount`, `pinTriesSince`, `pinLockedUntil` |
| Attendance           | reads           | Who is on shift now                                                      |

## Live events

None are sent. A sign-in is not broadcast; presence (who is connected) shows
who is on each device.

## Permissions

Anyone with a PIN on an approved device; the owner's password works from the
internet too.

## Rules and edge cases

- Built rules (decisions.md, sign in): PIN 4 to 6 digits, 12 hour token, no
  refresh, scrypt hashes, the same 401 for every failure, the shared lock for
  PIN and password, permissions read from the database on every request
  (decision 43), so a role change works on the person's next request.
- **Device lock:** ten wrong PINs within 15 minutes on one device, whichever names
  were picked (also names that do not exist or belong to another branch),
  lock its PIN pad for 15 minutes (`MAX_WRONG_PINS_PER_DEVICE`,
  `DEVICE_PIN_WINDOW_MINUTES`, `DEVICE_PIN_LOCK_MINUTES` in
  `packages/shared/src/auth.ts`). It stops someone trying one name after
  another to get past each name's lock. A right PIN gives back only its own
  try and never clears the count, so nobody can reset it with their own PIN
  between guesses. The name's try is taken first, so a burst of guesses on
  one name stops at that name's lock and never reaches the device's count.
- **The PIN pad names** are shown only to an approved device (1.5), so nobody
  on the Wi-Fi can list the staff.
- **A PIN sign-in belongs to its device** (security review, 29 Dec 2026). Its
  token names the device, and works only when that device's secret comes with
  it in `X-Device-Token`. A token copied off a shared counter is no use on
  another computer or through the tunnel (401 `auth.unauthorized`). The owner's
  password sign-in names no device and works from anywhere, as before.
- **Sign out** (`POST /auth/sign-out`) raises the person's `tokenVersion`,
  which every token carries, so the token stops working at once, and so does
  every other token the person holds (a phone and a counter alike); their live
  connections are cut. The next person on a shared counter signs in over it.
  The staff screens (8.x) call the same `endStaffSessions` when a PIN or
  password changes. A token made before this field existed counts as version 0.
- **Offline device:** sign in needs the main computer; the screen shows "Main
  computer not reachable".

## Done when

- [x] PIN and password sign in, lock and token rules (tests in PR #12).
- [x] Ten wrong PINs within 15 minutes on one device lock its PIN pad for 15
      minutes, even for another name's right PIN; other devices still work; a
      right PIN in between does not clear the count; a burst on one name does
      not lock the device.
- [x] The PIN pad list works only for an approved device and holds active
      staff with a PIN (people on shift first comes with attendance).
- [ ] The screens hide what the token's permissions do not allow.
- [ ] After 12 hours a call gives 401 and the screen goes back to sign in.
- [x] A PIN token works only with the secret of the device it was made on, and
      is 403 `device.not_approved` once that device is blocked.
- [x] Sign out answers 204, ends that token and every other token of the
      person (PIN or password), writes `auth.sign_out`, and the person can sign
      in again at once.

## Open questions

- **"2 tries left" in the prototype:** the built server gives the same 401
  for every failure and keeps the count on the Staff row (shared by every
  device), so this spec shows a plain message. Showing the count would tell
  someone guessing that the name exists. Keep it plain?
- **Owner sign in by phone number** (the prototype) or by username (the
  plan and the built server)?
- **Sign out on a timer:** should a counter sign the cashier out after some
  idle minutes?
