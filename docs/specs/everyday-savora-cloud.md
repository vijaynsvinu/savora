# Savora cloud

| Key        | Value                                                                                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Deployment (feature plan, Architecture and Deployment); Settings items 12 to 14                                                                                                                   |
| Build plan | 10.0 `feature/cloud-link` (the main computer's side), C1 `feature/cloud-base-and-installs`, C2 `feature/cloud-tunnels`, C3 `feature/cloud-releases-and-health`, C4 `feature/cloud-backup-storage` |
| Screens    | None in the restaurant app. A small admin page for Vijay (shops, install codes, releases, rollout, health) and the download page                                                                  |
| Depends on | [Installation](everyday-installation.md), [Updater](everyday-updater.md), [Backups](settings-backups.md)                                                                                          |
| Status     | Not built                                                                                                                                                                                         |

## What it does

A small service that we run, beside the shops' main computers, so nothing has to
be set up by hand at a shop (decision 149). It keeps each shop's account and
install codes, sends the welcome email, makes the shop's Cloudflare tunnel
through Cloudflare's API (decision 150), publishes releases and decides which
shop gets which version (decision 164), takes the health report each main
computer sends, and stores the encrypted backups. It never holds bills,
customers or staff data in a form it can read, and the restaurant keeps working
while it is down.

## User flow

```mermaid
flowchart TD
  v1[["Admin: New shop"]] --> v2["Vijay types the shop name, owner's email, channel (trial or stable)"]
  v2 --> c1["App: Makes the shop, an install code and a setup link"]
  c1 --> c2["App: Sends the welcome email (link, code, phone app link, support)"]
  c2 --> d1{"Email delivered?"}
  d1 -->|Bounced| c3["App: Shows Bounced on the shop; Vijay fixes the address and sends again"]
  d1 -->|Yes| i1["Owner installs (Installation spec)"]
  i1 --> c4["App: Claims the code, registers the box key, makes the tunnel"]
  c4 --> d2{"Cloudflare API answered?"}
  d2 -->|No| c5["App: Retries with backoff; box shows remote access Not connected yet"]
  c5 --> c4
  d2 -->|Yes| c6["App: Box gets its tunnel token and hostname"]
  c6 --> h1["App: Box reports health every 5 minutes"]
  h1 --> d3{"Report missing for 30 minutes in the shop's open hours?"}
  d3 -->|Yes| h2["App: Marks the shop Offline on the admin page"]
  d3 -->|No| h1
  r1[["Admin: Releases"]] --> r2["New release arrives from CI on the trial channel"]
  r2 --> r3{"Trial shops healthy after it?"}
  r3 -->|No| r4["Vijay pauses it or marks it bad"]
  r3 -->|Yes| r5["Vijay moves it to stable, all at once or by percentage"]
```

1. Vijay adds a shop on the admin page; the cloud makes its install code and
   sends the welcome email.
2. The installer claims the code, registers the box's public key and gets the
   tunnel.
3. Every 5 minutes the main computer reports its health; the admin page shows
   each shop's version, last report and tunnel state.
4. A new release from CI lands on the trial channel; Vijay moves it to every
   shop when the trial shops are fine.

## Data flow

### Making the tunnel

```mermaid
sequenceDiagram
  autonumber
  participant BOX as Main computer
  participant CL as Savora cloud
  participant CFAPI as Cloudflare API
  participant DNS as Our zone on Cloudflare
  BOX->>CL: POST /v1/boxes/:boxId/tunnel (signed with the box key)
  CL->>CL: Box known and active, shop active?
  alt Tunnel already exists for this box
    CL-->>BOX: Same hostname and token
  end
  CL->>CFAPI: Create tunnel savora-<shopId>-<boxId> (config managed by Cloudflare)
  CL->>CFAPI: Set ingress: <hostname> to http://127.0.0.1:3000 (never the internal port 3002), everything else 404
  CL->>DNS: CNAME <random>.<our domain> to <tunnelId>.cfargotunnel.com (proxied)
  CL->>CFAPI: Get the tunnel token
  CL-->>BOX: { hostname, token }
  BOX->>BOX: Saves the token in secrets.json, starts cloudflared
```

### Health report

```mermaid
sequenceDiagram
  autonumber
  participant BOX as Main computer
  participant CL as Savora cloud
  BOX->>CL: POST /v1/boxes/:boxId/health (signed), every 5 minutes and when the address changes
  CL->>CL: Saves the report, last seen, local address
  CL-->>BOX: { channel, releaseFileUrl, paused, commands[] }
```

## API

Cloud routes (under `https://api.<our domain>/v1`). A main computer signs each
request with its box key (Ed25519; the cloud keeps only the public key from the
claim). Admin routes need Vijay's sign-in with two-step verification.

| Method  | Path                              | Who              | Body                                      | Answer                                                         |
| ------- | --------------------------------- | ---------------- | ----------------------------------------- | -------------------------------------------------------------- |
| POST    | `/installs/claim`                 | installer        | `{ installCode, boxPublicKey, platform }` | `{ shopId, boxId, channel, release }`                          |
| POST    | `/boxes/:boxId/hello`             | box (signed)     | `IBoxHello`                               | `{ tunnel? }`                                                  |
| POST    | `/boxes/:boxId/tunnel`            | box (signed)     | none                                      | `{ hostname, token }`                                          |
| POST    | `/boxes/:boxId/health`            | box (signed)     | `IBoxHealth`                              | `IHealthAnswer`                                                |
| POST    | `/boxes/:boxId/setup-token`       | box (signed)     | `{ token, expiresAt }`                    | `204`                                                          |
| POST    | `/setup-links/redeem`             | phone app        | `{ link }`                                | `{ localUrl, serverId, certFingerprint, setupToken }`          |
| GET     | `/releases/:channel`              | box (signed)     | none                                      | `IReleaseFile` for this box and the signed freshness statement |
| POST    | `/boxes/:boxId/update-result`     | box (signed)     | `{ from, to, ok, step?, error? }`         | `204`                                                          |
| POST    | `/boxes/:boxId/backups`           | box (signed)     | encrypted backup (multipart, resumable)   | `{ backupId }`                                                 |
| GET     | `/boxes/:boxId/backups`           | box (signed)     | none                                      | the shop's backups                                             |
| GET     | `/boxes/:boxId/backups/:backupId` | box (signed)     | none                                      | the encrypted file, resumable                                  |
| POST    | `/boxes/:boxId/report`            | box or installer | a failure log, no business data           | `204`                                                          |
| (admin) | `/admin/...`                      | Vijay            | shops, codes, releases, rollout, pause    |                                                                |

```ts
interface IBoxHealth {
  version: string;
  platform: 'windows' | 'docker';
  localUrls: string[]; // https://192.168.1.20:3443, the addresses on the shop network
  certFingerprint: string;
  uptimeSec: number;
  tunnel: 'up' | 'down';
  lastBackupAt: string | null;
  lastCloudCopyAt: string | null;
  diskFreeMb: number;
  dbSizeMb: number;
  updater: { state: string; lastCheckAt: string | null };
}

interface IHealthAnswer {
  channel: 'trial' | 'stable';
  releaseFileUrl: string;
  paused: boolean; // the release this box would get is paused
  commands: Array<'rotate_tunnel' | 'check_update_now' | 'send_logs'>;
}
```

## Data

The cloud's own database (not the shop's):

| Table        | Holds                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------- |
| Shop         | Name, owner's email, channel, status (active, paused, closed), created                         |
| InstallCode  | Code hash, shop, expires, reserved for (box key), used at, used by box                         |
| SetupToken   | Box, the token (encrypted), expires; deleted once redeemed or expired                          |
| Box          | Shop, public key, platform, version, last health, local addresses, tunnel id, hostname, status |
| Release      | Version, channel, release file, rollout percentage, paused, bad, stepping stone                |
| UpdateResult | Box, from, to, ok, failed step, error, time                                                    |
| BackupObject | Box, size, created, storage key (the file is encrypted by the box; the cloud has no key)       |
| AdminAudit   | Who did what on the admin page                                                                 |

## Live events

None in the restaurant app. The cloud answers each health report with any
waiting command (rotate the tunnel, check for an update now, send logs).

## Permissions

Main computers prove who they are with their box key; an unknown or closed box
gets 401. A box only reaches its own shop's tunnel, releases and backups (so a new
computer can restore what the old one sent). The server keeps only a hash of
the setup token; the cloud keeps the token itself, encrypted, until the phone
collects it or it expires. The
phone's setup link is one-time and valid 24 hours. Admin pages are for Vijay
only, with two-step sign-in, and every admin action is written to `AdminAudit`.

## Rules and edge cases

- **The shop never depends on it while working.** Billing, the kitchen and
  phones on the Wi-Fi work with the cloud down. Remote access keeps working too,
  because the tunnel runs between the box and Cloudflare; only making a new
  tunnel, updates and cloud backups wait.
- **Our Cloudflare API token** is scoped to tunnels and to DNS for our one zone,
  and lives only in the cloud's settings. A box only ever gets its own tunnel
  token.
- **Hostnames** are one level under our domain (decision 150), random, 6
  characters, never reused after a shop closes.
- **A shop that closes or stops paying:** Vijay pauses it; the cloud stops
  releases and new backups, and after 30 days deletes the tunnel and its DNS
  name. The shop's own data stays on its computer.
- **Rotate the tunnel:** "Set up again" on the remote access card, or a command
  from the admin page, makes a new token and stops the old one.
- **Moving to a new computer** (decision 166): a new install code for the same
  shop claims a new box; the old box is marked replaced and its tunnel token is
  turned off.
- **Backups are encrypted on the box** before upload (see
  [Backups](settings-backups.md)); the cloud stores files it cannot read.
- **Health reports carry no business data:** versions, disk, uptime, addresses
  on the shop network, backup times. They are kept 90 days.
- **Privacy:** what the cloud holds is listed in the shop's terms; customers'
  phone numbers are only inside encrypted backups (see open questions on India's
  data protection law).
- **Rate limits:** wrong install codes 5 an hour per address; health reports at
  most one a minute per box.
- **Email:** sent through a transactional email service from our domain, with
  SPF and DKIM set, and no attachments (decision 144).
- **Download page** detects the system: Windows gets `SavoraSetup-<code>.exe`
  with the code in its name; others see the box offer and the Linux script for
  helpers.

## Done when

- [ ] A new shop gets a working install code and a welcome email with no
      attachment.
- [ ] A claimed code can't be claimed again; a wrong code is refused and
      limited.
- [ ] A box gets a tunnel and hostname with one call, and the same answer on a
      repeat call.
- [ ] Rotating the tunnel stops the old token.
- [ ] A box sees only its own releases and backups; a request with a wrong
      signature is refused.
- [ ] The admin page shows each shop's version, last report and tunnel state,
      and marks a silent shop Offline.
- [ ] A paused release is offered to no box.

## Open questions

- **Where to host it:** Claude suggests Cloudflare's own platform (Workers, a D1
  database and R2 storage), since we already use Cloudflare and R2 suits backups
  and release files; or a small server on a VPS. Which?
- **In this repo or its own:** an `apps/cloud` folder in this monorepo shares
  the release file and health schemas through `packages/shared`. Claude suggests
  this repo.
- **Domain:** which domain the tunnels, downloads and API live under.
- **Cloudflare's per-account tunnel limit:** check before passing a few hundred
  shops, and ask Cloudflare for more if needed.
- **Alert the owner when the box goes silent:** the cloud is the only one that
  can tell, by a push to the owner's phone. In V1 or later?
- **India's data protection law (DPDP Act):** do the shop's terms need to say
  what the cloud keeps (backups holding customer phone numbers)?
