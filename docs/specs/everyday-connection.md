# Connecting in the shop or from outside

| Key        | Value                                                                                                                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Everyday screens (feature plan, item 7); Deployment                                                                                                                                      |
| Build plan | 1.9 `feature/connection-check` (server), M0 (the phone's connection manager)                                                                                                             |
| Screens    | App logo (splash), "In shop" or "Remote" marker in the header, offline banner `common-ph-offline`                                                                                        |
| Depends on | [Device pairing](everyday-device-pairing.md), [Live updates](everyday-live-updates.md), [Remote access](settings-updates-and-remote-access.md), [Installation](everyday-installation.md) |
| Status     | `server.id`, `/hello`, the internal port, the certificate, HTTPS, the QR fields and `localUrl` built (1.9, two parts). `savora.local` built (1.9, three parts). The phone side is M0     |

## What it does

A paired phone knows two ways to reach the main computer: its address on the
shop Wi-Fi and the Cloudflare address that works from anywhere. While the app
logo shows, the phone picks the one that answers, the shop's own server first,
so in the shop it is fast and still works when the internet is down, and away
from the shop it works through Cloudflare. Nobody picks anything and nobody
waits (decisions 134 to 141).

## User flow

```mermaid
flowchart TD
  s1[["App logo (splash)"]] --> d1{"On Wi-Fi or a wired network?"}
  d1 -->|No| a1["App: Checks the Cloudflare address only"]
  d1 -->|Yes| a2["App: Checks the local and the Cloudflare address at the same time"]
  a2 --> d2{"Local answered within 500 ms with this shop's server id?"}
  d2 -->|Yes| l1["App: Uses the local address, header shows In shop"]
  d2 -->|No| d3{"Cloudflare answered?"}
  a1 --> d3
  d3 -->|Yes| r1["App: Uses the Cloudflare address, header shows Remote"]
  d3 -->|No, 1.5 s passed| o1["App: Opens offline, changes wait in the outbox"]
  l1 --> s2[["The screen the person was on, or sign in"]]
  r1 --> s2
  o1 --> s2
  s2 --> n1{"Network changed, socket dropped, or 45 s passed while Remote on Wi-Fi?"}
  n1 -->|Yes| b1["App: Runs the same check in the background"]
  b1 --> d4{"A better address answered?"}
  d4 -->|No| s2
  d4 -->|Yes| b2["App: Closes the socket, opens it on the new address, sends the outbox, reloads"]
  b2 --> s2
  r1 --> d5{"Local failed but Cloudflare answered on Wi-Fi?"}
  d5 -->|Yes| f1["App: Asks the server's current local address over Cloudflare and saves it"]
  f1 --> b1
```

1. The person opens the app; the logo shows as it does today.
2. The phone checks the addresses it saved at pairing and keeps the logo up
   until one answers, 1.5 seconds at most.
3. The app opens on the chosen address, and the header says "In shop" or
   "Remote".
4. Later moves (walking into the shop, leaving it, a router restart) happen in
   the background; the screen reloads once the new address has answered.

## Data flow

### At start, while the logo shows

```mermaid
sequenceDiagram
  autonumber
  participant APP as Phone (connection manager)
  participant NET as NetInfo
  participant LOC as Local address (https, own certificate)
  participant CF as Cloudflare address
  participant API as API client and socket
  APP->>NET: Network type?
  alt No Wi-Fi or wired network
    APP->>CF: GET /api/v1/hello
  else On Wi-Fi or wired
    par At the same time
      APP->>LOC: GET /api/v1/hello (accepts only the pinned key)
    and
      APP->>CF: GET /api/v1/hello
    end
  end
  LOC-->>APP: { serverId, version } in a few ms (in the shop)
  Note over LOC,CF: The server keeps the answer in memory, so /hello reads no database
  APP->>APP: Pick: local if it answered within 500 ms with the saved serverId, else whichever answered, else offline at 1.5 s
  APP->>API: setBaseUrl(chosen) once; socket connects there
  APP->>APP: Hide the splash screen
```

### What the server does at start and at pairing

```mermaid
sequenceDiagram
  autonumber
  participant SRV as Server start
  participant F as Certificate folder
  participant DB as SQLite (Prisma)
  participant SVC as devices.service
  participant NET as Network adapters
  actor O as Owner
  SRV->>DB: Read or make server.id
  SRV->>F: Read the key and certificate
  alt First start
    SRV->>F: Make the key, then the certificate
  else Key without certificate
    SRV->>F: New certificate for the same key
  else Key lost or damaged, or the two don't match
    SRV->>SRV: Stop with the reason
  end
  SRV->>SRV: HTTPS on 3443 and http on 127.0.0.1:3000, one app and one socket server
  O->>SVC: POST /devices/pairing-code
  SVC->>DB: Read network.localUrl and network.tunnelUrl
  opt No local address typed
    SVC->>NET: Which Wi-Fi address now?
  end
  SVC-->>O: QR: local https address, tunnel address, server id, fingerprint, code
  Note over SRV,NET: In production the server also answers mDNS: savora.local and _savora._tcp
```

### When the local address has changed

```mermaid
sequenceDiagram
  autonumber
  participant APP as Phone (connection manager)
  participant CF as Cloudflare address
  participant API as GET /api/v1/devices/me
  participant SVC as devices.service
  participant LOC as New local address
  APP->>CF: Local check failed on Wi-Fi, Cloudflare answered
  APP->>API: Over Cloudflare, with X-Device-Token
  API->>SVC: me(device)
  SVC-->>APP: IDevice with localUrl (the server's current Wi-Fi address)
  APP->>APP: Saves the new localUrl if it differs
  APP->>LOC: Next check: GET /api/v1/hello, same pinned key
  LOC-->>APP: Same serverId
  APP->>APP: Switch: socket closes and reopens on local, outbox, reload
```

## API

| Method | Path          | Permission                     | Body | Answer                                                       |
| ------ | ------------- | ------------------------------ | ---- | ------------------------------------------------------------ |
| GET    | `/hello`      | none (no sign-in, no database) | none | `IHello`                                                     |
| GET    | `/devices/me` | device secret (built in 1.5)   | none | `IDeviceSelf`: `IDevice` and `localUrl`, null until approved |

```ts
interface IHello {
  serverId: string; // the server.id setting, read once at start
  version: string;
  minAppVersion: string; // oldest phone app it accepts (decision 162)
  features: string[]; // what this server can do (decision 162)
  maintenance: boolean; // an update or restore is running: stay paused
}

interface IPairingQrPayload {
  localUrl: string | null; // https://192.168.1.20:3443, null when not known
  tunnelUrl: string | null; // https://shop.example.com
  serverId: string;
  certFingerprint: string; // SHA-256 of the public key (SPKI DER), 64 hex characters
  code: string; // one-time pairing code
}
```

`/hello` needs no device token, so it says only what `IHello` holds: the server
id, the versions, the features and whether it is in maintenance; the local address is only given to an approved device through
`/devices/me`.

## Data

| Table   | Reads or writes | What changes                                                |
| ------- | --------------- | ----------------------------------------------------------- |
| Setting | reads, writes   | `server.id` (made once at first start, a business-wide row) |

The certificate and its key are files in the data volume, made at first start,
never in the database or the repo.

## Live events

None. A switch of address is a reconnect, which follows decision 128.

## Permissions

None of its own. Anyone who belongs to the branch may connect through the
Cloudflare address (decision 139); the approved device and the staff PIN still
decide who gets in and what they may do.

## Rules and edge cases

- **One connection manager.** The API client (`packages/api-client`) and the
  socket take their base address from it and never read the saved addresses
  themselves.
- **The logo never waits more than 1.5 seconds.** After that the app opens on
  whichever answered, or offline, and the check goes on in the background.
- **The server id must match.** An answer from a machine with another id (the
  same IP on someone's home Wi-Fi) counts as no answer.
- **Only the pinned key on the local address.** The phone accepts the local
  server's certificate only if its public key matches the fingerprint from
  pairing, for both fetch and the socket. Phones reject a certificate no
  authority signed by default, so the app needs a native trust check for that
  one key (an Expo config plugin). 1.9 proves in a server test that another key
  is refused; M0 proves it on an Android phone first.
- **A new certificate needs a new pairing.** The certificate is made once and
  kept with the data, so a restore of a backup to a new computer copies it
  too; if it is ever lost, phones say "Pair this phone again".
- **Which address is the local one** (decision 178): the typed
  `network.localUrl`, else the address the computer finds, else the one the
  request came to if it is private. Always `https://` on the HTTPS port. A
  typed address that means the computer itself is ignored. `localUrl` null
  from `/devices/me` means "not known": the phone keeps the saved one. A taken
  HTTPS port is tried again every 10 seconds.
- **The server must know its own Wi-Fi address** for `/devices/me` and to
  announce `savora.local`. Inside Docker it sees only the container's address,
  so the app container runs with host networking (decision 147); the Windows
  install runs natively and sees it directly (decision 146).
- **Which port answers what** (decision 147): HTTPS on 3443 for the shop
  network, `127.0.0.1:3000` only for cloudflared, and the internal port
  `127.0.0.1:3002` for the health check and the updater, which the tunnel
  never reaches.
- **No address is reserved in the router** (decision 151): the self-repair
  below, `savora.local` and the address in the cloud health check cover a
  changed address.
- **savora.local** is the fallback when the saved IP fails and the internet is
  down too: the phone looks the name up on the Wi-Fi (mDNS), checks the server
  id and saves the address it found.
- **Finding its own box** (decision 179): two boxes on one network both answer
  `savora.local`, so the phone looks for `_savora._tcp` and takes the one whose
  `id` is its saved server id. The name is only a way to an address: anyone on
  the Wi-Fi can answer it with the same id, so the phone completes the pinned
  handshake before it saves a found address or sends its secret there.
- **Retry while Remote on Wi-Fi:** every 45 seconds, only while the app is in
  front; on mobile data there is no local retry.
- **Counter PCs** use the Savora counter app (decision 153), which picks the
  address with the same rules as the phone, inside its pinned connection
  ([Counter app](everyday-counter-app.md)). The owner on any browser uses the
  Cloudflare address.
- **`/hello` also carries the oldest app version the server accepts and the
  server's features** (decision 162), read while the logo shows
  ([Phone and counter app updates](everyday-app-updates.md)).
- **Times:** the 500 ms, 1.5 s and 45 s figures are constants in the mobile
  app, not settings.

## Done when

- [x] The server answers `savora.local` and `_savora._tcp` on the Wi-Fi with
      its current address and server id (checked on Windows; from a phone and on
      Linux still to be tried).
- [ ] `GET /api/v1/hello` answers without a database call and without
      sign-in, in under 10 ms on the mini PC.
- [x] The pairing QR holds the local `https://` address, the tunnel address,
      the server id and the certificate fingerprint.
- [x] The server makes its certificate and `server.id` once, keeps them over a
      restart and an update, and serves the local address over HTTPS.
- [x] `GET /devices/me` carries the server's current local address.
- [ ] In the shop, the app leaves the logo within 500 ms of the local answer
      and shows "In shop".
- [ ] On mobile data, the app makes no local check and shows "Remote".
- [ ] On another Wi-Fi, a hanging local check does not delay the Cloudflare
      answer.
- [ ] A machine with another server id at the saved address is never used.
- [ ] A certificate with another key at the local address is refused.
- [ ] After the mini PC's address changes, the phone is back on local within
      one retry, without pairing again.
- [ ] A switch of address keeps waiting changes and reloads the screen once.

## Open questions

- **Fixing the mini PC's address at installation:** answered by decision 151
  (no reservation; `savora.local`, the cloud health check and the self-repair).
- **Host networking or a set address:** answered by decision 147 (host
  networking on Linux; Windows runs natively).
- **Web counters in a browser:** answered by decision 153 (the Savora counter
  app, with the pinned key, no browser warning).
