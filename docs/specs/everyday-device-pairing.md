# Device pairing and approval

| Key        | Value                                                                    |
| ---------- | ------------------------------------------------------------------------ |
| Module     | Everyday screens (feature plan, item 7); Settings item 10                |
| Build plan | 1.5 `feature/device-pairing`, W1 and M0 (screens)                        |
| Screens    | Devices `set-devices`, pair this phone `common-ph-pair`                  |
| Depends on | [Sign in](everyday-sign-in.md), [Live updates](everyday-live-updates.md) |
| Status     | Server built in 1.5 (PR for 1.5). Not built: the screens (W1, M0)        |

## What it does

Every phone, tablet, counter and TV must be approved before it connects. The
main computer shows a QR code (with the local Wi-Fi address, the outside
tunnel address, the server id and its certificate fingerprint); the new device
scans it, names itself, asks to join, and the owner approves it in the list. A lost phone is blocked at once and every
connection it has is cut. This is the first of the two sign-in layers: an
approved device, then a staff PIN.

## User flow

```mermaid
flowchart TD
  a0[["Settings, Devices (set-devices)"]] --> a1["App: Shows a QR code that works for 10 minutes"]
  a1 --> b0[["New phone: Pair this phone (common-ph-pair)"]]
  b0 --> b1["Step 1: scan the code (or type the address)"]
  b1 --> d1{"Code still valid?"}
  d1 -->|No| b9["App: Code ran out, make a new code on the main computer"]
  d1 -->|Yes| b2["Step 2: name the phone and pick its use (taking orders, kitchen, owner)"]
  b2 --> b3["Ask to join"]
  b3 --> b4["Step 3: App: Waiting for approval"]
  b4 --> a2["Owner sees the request in Devices"]
  a2 --> d2{"Approve?"}
  d2 -->|Decline| b8(["App: The phone is told, start again"])
  d2 -->|Approve| k1["Confirm or change the kind of device"]
  k1 --> b5["App: The phone gets its device token, then sign in with a PIN"]
  b5 --> b6["App: Picks the local or tunnel address at each start (Connecting in the shop or from outside)"]
  a2 --> x1["Later: Block a lost phone"]
  x1 --> x2(["App: Its connections are cut at once, every call refused"])
```

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant MC as Devices (set-devices)
  participant PH as New phone (common-ph-pair)
  participant API as /api/v1/devices
  participant SVC as devices.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  MC->>API: POST /devices/pairing-code
  API->>SVC: makePairingCode(staff)
  SVC-->>MC: QR payload (local https address, tunnel address, server id, key fingerprint (decision 178), one-time code, expires in 10 minutes)
  PH->>API: POST /devices/join (code, name, platform, kind)
  API->>SVC: requestJoin(body)
  alt Code wrong, used or expired
    SVC-->>PH: 400 device.code_invalid
  end
  SVC->>DB: Device (status pending, tokenHash of a new secret)
  SVC-->>PH: 201 deviceId and the secret (shown once, kept in secure storage)
  SVC-)RT: device.changed
  RT-)MC: The request appears in the list
  O->>MC: Approve, confirming or changing the kind the phone asked for
  MC->>API: POST /devices/:deviceId/approve (kind)
  API->>SVC: approve(staff, deviceId, kind)
  SVC->>DB: Transaction: Device approved with the approver's kind, AuditLog, Event
  SVC-)RT: device.changed
  PH->>API: GET /devices/me (polling every 3 seconds while waiting)
  API-->>PH: approved, with the current local address (IDeviceSelf.localUrl), the phone moves on to sign in
  Note over SVC,RT: Block sets status blocked and disconnects every socket of that device at once
```

## API

| Method | Path                         | Permission          | Body                             | Answer                     |
| ------ | ---------------------------- | ------------------- | -------------------------------- | -------------------------- |
| POST   | `/devices/pairing-code`      | `device.manage`     | none                             | `IPairingCode`             |
| POST   | `/devices/join`              | none (needs a code) | `joinDeviceBodySchema`           | `201 { deviceId, secret }` |
| GET    | `/devices/me`                | device secret       | none                             | `IDeviceSelf`              |
| GET    | `/devices`                   | `device.manage`     | none                             | `IDevice[]`                |
| POST   | `/devices/:deviceId/approve` | `device.manage`     | `approveDeviceBodySchema` (kind) | `IDevice`                  |
| POST   | `/devices/:deviceId/block`   | `device.manage`     | none                             | `IDevice`                  |
| PUT    | `/devices/:deviceId`         | `device.manage`     | `{ name, kind, startsInFocus? }` | `IDevice`                  |

```ts
joinDeviceBodySchema = z.object({
  code: z.string().min(6).max(64),
  name: z.string().trim().min(1).max(40),
  platform: z.enum(['web', 'android', 'ios', 'desktop']), // desktop: the counter app
  kind: clientKindSchema, // counter, kitchen, captain, owner, token_screen, kiosk
});

interface IPairingCode {
  qr: string; // JSON: { localUrl, tunnelUrl, serverId, certFingerprint, code }
  expiresAt: string;
}
```

Every later request sends the device secret in `X-Device-Token` and, after
sign in, the staff token in `Authorization: Bearer`. A blocked device is
refused (403 `device.not_approved`) even when the staff token on it is still
valid, because the token carries the device id and the server checks it. A
PIN sign-in token works only with the secret of the device it was made on
(security review, 29 Dec 2026): without it, or with another device's, the
answer is 401 ([Sign in](everyday-sign-in.md)).

**The approver sets the kind** (security review, 29 Dec 2026). The `kind` a
phone sends with `/devices/join` is only what it asks to be, and does nothing
while it waits. `POST /devices/:deviceId/approve` needs `{ kind }`: the Devices
screen fills in the kind the phone asked for, shows it clearly next to the
name, and the approver confirms or changes it. The kind decides what the device
hears live and whether it opens in focus mode, so a phone that calls itself
"Kitchen" cannot make itself the owner's phone.

## Data

| Table                       | Reads or writes | What changes                                                                 |
| --------------------------- | --------------- | ---------------------------------------------------------------------------- |
| Device                      | writes          | Pending, approved, blocked; `tokenHash`, `lastSeenAt`, kind, `startsInFocus` |
| Setting                     | reads           | Local and tunnel addresses                                                   |
| AuditLog, Event, SyncOutbox | writes          | One each                                                                     |

## Live events

| Event                  | Sent when                                              | Screens that update              |
| ---------------------- | ------------------------------------------------------ | -------------------------------- |
| `device.changed` (new) | A device asks to join, is approved, renamed or blocked | Devices list, "who is connected" |

## Permissions

`device.manage` (owner, manager).

## Rules and edge cases

- **The secret is shown once** to the device, stored hashed on the server and
  in `expo-secure-store` on phones (local storage on the web counter).
- **Pairing codes** are one-time and last 10 minutes (the prototype).
- **Blocking cuts at once:** the server disconnects the device's sockets and
  refuses its secret, even if a staff token on it is still valid.
- **Kind** decides what a device may do: a `token_screen` reads only the token
  board; a `kiosk` only lists names and punches attendance.
- **This replaces `lib/devSocketAuth.ts`** (decisions.md, live events 5): the
  socket checks the device secret, then the file is deleted.
- **HTTPS on the restaurant Wi-Fi too** (decision 140): the local address is
  `https://` with the server's own certificate, and the phone accepts only the
  key whose fingerprint came in the QR. No `usesCleartextTraffic`. Which
  address a phone uses is in
  [Connecting in the shop or from outside](everyday-connection.md).
- **Counter PCs pair through the counter app** (decision 153), with platform
  `desktop`. A PC can't scan a QR, so the app finds the main computer as
  `savora.local` on the Wi-Fi (or the owner types its address), and shows the first 16 characters of the certificate key's fingerprint.
  Settings, Devices shows the server's own beside the pairing code; only when
  the owner confirms they match does the app send the one-time code. Nothing
  the connection itself says is trusted before that. Then the usual approval follows
  ([Counter app](everyday-counter-app.md)).
- **The device that finishes the first-run setup is approved at once** as the
  owner's (decision 56 holds the code), so the owner never has to approve their
  first device from a screen they can't reach yet ([First-run
  setup](everyday-first-run-setup.md)). This replaces the rule that the main
  computer's browser starts unapproved, for the counter app on the server's own
  PC.
- **Pairings survive a move to a new computer** because the certificate, its key
  and `server.id` are in every backup (decision 152); a restore on a new
  computer keeps every device paired.

## Done when

- [x] A code works once and only for 10 minutes.
- [x] A pending or blocked device is refused on every route and socket
      (403 `device.not_approved`).
- [x] Approve lets the device sign in; block disconnects it within a second.
- [x] Approving needs the kind, set by the approver; what the phone asked for
      has no effect (security review, 29 Dec 2026).
- [x] The secret is never stored or returned in plain form after the join.
- [x] `devSocketAuth.ts` is removed.
- [ ] The Devices screen and the pairing screens (web W1, phone M0).
- [x] The QR adds the server id and the certificate fingerprint, and the local
      address is `https://` (1.9, decision 134).

## Open questions

None. Answered while building 1.5 (decisions.md, Devices 17 to 19):

- **The header name** is `X-Device-Token`.
- **Web counters** pair the same way, by QR or by typing the code.
- **The main computer's browser** is not approved by default. The owner signs in
  there with the password (no device needed), pairs it and approves it.
