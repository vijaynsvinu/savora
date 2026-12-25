# Limits on wrong tries from outside

| Key        | Value                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Module     | Everyday screens (feature plan, item 1)                                                                                                          |
| Build plan | 10.3 `feature/server-hardening`, the rate limit part, done early as `feature/server-rate-limits` because the owner will use the internet address |
| Screens    | None of its own. Sign in (`common-signin`), pair this device (`common-ph-pair`) and first-run setup show the "try again in N minutes" answer     |
| Depends on | [Sign in](everyday-sign-in.md), [Device pairing](everyday-device-pairing.md), [First-run setup](everyday-first-run-setup.md)                     |
| Status     | Built in `feature/server-rate-limits`. CORS and body size limits stay in 10.3.                                                                   |

## What it does

Three things can be guessed by someone who is not signed in: the owner's
password, a pairing code and the setup code. This stops a person (or a script)
from trying them over and over. Only **wrong** tries count: a right answer gives
its try back, so the owner is never slowed down by what other people tried.

The password also stops sharing the PIN's counter. Before, three wrong
passwords from the internet locked that person's PIN pad name for 5 minutes
(decision 36). Now the password has its own limits, and the PIN pad is never
touched by what happens over the tunnel.

## User flow

```mermaid
flowchart TD
  s1[["Sign in, pair a device or setup (common-signin, common-ph-pair)"]] --> a1["Person sends a password, a pairing code or the setup code"]
  a1 --> d1{"Over the limit for this address or this username?"}
  d1 -->|Yes| e1["App: Too many tries. Try again in N minutes (nothing is checked, nothing is counted)"]
  d1 -->|No| a2["App: Counts one try, then checks the answer"]
  a2 --> d2{"Right?"}
  d2 -->|Yes| a3["App: Gives the try back and carries on"]
  d2 -->|No| e2["App: The usual wrong answer (401, 400 or 403), the try stays counted"]
  e1 --> end1(["Wait for the window to end"])
  e2 --> d3{"This was the last try allowed?"}
  d3 -->|Yes| end1
  d3 -->|No| s1
  a3 --> end2(["Done"])
```

1. A wrong try is counted against the **address** it came from. A password try
   is also counted against the **username** that was typed, whether or not that
   username exists, so the answer never tells a stranger which usernames are
   real.
2. When a limit is full, the request is refused with 429 before anything is
   checked, and the refused request is not counted again.
3. A right answer gives back its own try only. It never clears the other
   tries, so a person cannot reset the count with their own right answer
   between guesses.
4. The window is fixed: it starts at the first counted try and ends after 15
   minutes, when the count starts again from zero.
5. The PIN pad is not changed here. It keeps its name lock and its device lock
   (decision 36 and the sign-in spec).

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Person or script
  participant UI as Sign in, pair or setup screen
  participant API as POST /auth/password, /devices/join, PUT /setup/steps/:step, POST /setup/finish
  participant LIM as lib/rateLimit (memory)
  participant SVC as auth, devices or setup service
  participant DB as SQLite (Prisma)
  P->>UI: Sends a password, a code or the setup code
  UI->>API: Request with the address the server sees
  API->>LIM: Is the address (and username) full?
  LIM-->>API: Full: seconds left
  API-->>UI: 429 rate.too_many_tries with details.minutes
  LIM-->>API: Not full: one try counted
  API->>SVC: Check the answer
  SVC->>DB: Read the account, the code or the business
  DB-->>SVC: Rows
  SVC-->>API: Right, or a wrong answer error
  API->>LIM: Right: give the try back. Wrong: keep it
  API-->>UI: The answer (200, or the 401, 400 or 403 as before)
```

The counts live in the server's memory, not the database. A restart empties
them, and only someone who can restart the server could use that. No live event
is sent, no table changes and no audit row is written for a refused try.

## API

No new routes. These existing routes now answer 429 when a limit is full.

| Method | Path                                       | Counted against                     | Limit                      |
| ------ | ------------------------------------------ | ----------------------------------- | -------------------------- |
| POST   | `/auth/password`                           | the address, and the username typed | 10 per address, 5 per name |
| POST   | `/devices/join`                            | the address                         | 10 per address             |
| PUT    | `/setup/steps/:step`, POST `/setup/finish` | the address (wrong setup code only) | 10 per address             |

All windows are 15 minutes. The answer is the shared error body:

```ts
// 429
{ error: { code: 'rate.too_many_tries', message: string, details: { minutes: number } } }
```

`details.minutes` is at least 1 and fills `{minutes}` in the screen's own
translation of the code.

The server decides the address like this: the connection's address, unless the
setting `TRUST_PROXY` lists the address of a proxy the server trusts (the
Cloudflare Tunnel connector), and then the client address that proxy reports.
With `TRUST_PROXY` empty, everyone who comes through the tunnel shares one
address, so the address limit then acts as one limit for the internet.

## Data

None. The counts are kept in memory only. No table, no migration.

## Live events

None.

## Permissions

None. These routes need no sign-in, which is the reason for the limits. The
screen shows the 429 text and the minutes left.

## Rules and edge cases

- A refused try (429) is not counted. Only a try that was checked and was
  wrong stays counted.
- A body that is not valid (400) is refused before anything is counted: it has no
  password or code to guess, so it costs a person nothing to send and tells
  them nothing.
- Two tries at the same moment each claim their own try before the answer is
  checked, so a hundred guesses sent together get only as many real checks as
  the limit allows.
- Usernames are at most 40 letters, digits, dots, dashes and underscores (the
  body schema), so the list of names kept in memory cannot be filled with long
  text. Windows that have ended are dropped when the list grows.
- A person who is locked out of the password can still sign in with their PIN at
  an approved device.
- The setup code limit counts only a wrong or missing code. After setup is
  finished the setup routes answer 409 before any code is checked, so nothing
  is counted.
- Limits per address assume the address is real. With `TRUST_PROXY` set to a
  proxy that is not the one in front of the server, a person could invent
  addresses. The setting is the address of the tunnel connector only.
- **With host networking and the Windows install** (decision 139), cloudflared
  runs on the same computer and reaches the server on `127.0.0.1:3000`, so the
  setting becomes `loopback`. Devices on the shop network come in on port 3443
  from their own addresses, which are never loopback, so they still can't invent
  an address. The change lands in 1.9 with the three ports; until then the
  Compose file's fixed connector address stays.

## Done when

Each line becomes at least one automated test.

- [x] A limit of N tries allows N wrong tries, refuses the next with 429 and `details.minutes`, and starts again when its window ends.
- [x] A refused try is not counted, so the window still ends when it was going to.
- [x] A right answer gives its try back, and only its own.
- [x] Two tries at the same moment each claim a try, so no more than the limit get checked.
- [x] Ten wrong passwords from one address are refused on the eleventh, whichever usernames were typed, and a right password from the same address is also refused while the limit is full.
- [x] Five wrong passwords for one username are refused on the sixth from any address, for a real username and for one that does not exist, with the same answer.
- [x] Wrong passwords never lock the PIN pad of the same person (the PIN still signs in).
- [x] Ten wrong pairing codes from one address are refused on the eleventh, and a right code still works while there are tries left.
- [x] Ten wrong setup codes from one address are refused on the eleventh, and a right code works while there are tries left.
- [x] With `TRUST_PROXY` empty the address is the connection's address, and with it set to the connector's address the client address from the proxy is used.
- [x] The error code `rate.too_many_tries` has an English text with `{minutes}`.

## Open questions

- None.
