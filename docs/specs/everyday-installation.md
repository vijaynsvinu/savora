# Installing Savora at a shop

| Key        | Value                                                                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Module     | Deployment (feature plan, Deployment and power); Everyday screens item 2                                                                                                                               |
| Build plan | 1.9 `feature/connection-check` (the three ports), 10.7 `feature/windows-package`, 10.8 `feature/linux-box-image`, C1 and C2 (Savora cloud)                                                             |
| Screens    | Installer windows (Windows), box start screen with the setup QR (new, not in the prototype), then First-run setup `common-setup`                                                                       |
| Depends on | [Savora cloud](everyday-savora-cloud.md), [First-run setup](everyday-first-run-setup.md), [Connecting](everyday-connection.md), [Counter app](everyday-counter-app.md), [Updater](everyday-updater.md) |
| Status     | Not built                                                                                                                                                                                              |

## What it does

A new shop gets Savora running with nobody setting anything up by hand (decision
143). The owner gets an email with a download link and a one-time install code
(decision 144); on the shop's own Windows PC they run one installer, and a mini
PC we supply arrives ready and only needs power and the Wi-Fi cable or password.
Either way the main computer gets its tunnel, its certificate and its backups
set up by itself, and the owner finishes the first-run setup on the phone or at
the counter.

## User flow

### Windows: the shop's own PC

```mermaid
flowchart TD
  e1[["Email: Welcome to Savora (link, install code, phone app link)"]] --> a1["Owner opens the link on the shop PC"]
  a1 --> w1[["Download page: detects Windows, offers SavoraSetup.exe"]]
  w1 --> a2["Runs the installer"]
  a2 --> u1{"Windows admin prompt: allow?"}
  u1 -->|No| x1(["Installer closes: Savora needs admin rights once, to install a service"])
  u1 -->|Yes| c1["App: Checks Windows 10 or 11 64-bit, disk, memory, clock, ports, an older install"]
  c1 --> d1{"Checks pass?"}
  d1 -->|No| x2["App: Says what is missing in plain words, with Try again"]
  x2 --> c1
  d1 -->|Yes| d2{"Install code found in the file name?"}
  d2 -->|Yes| k1["App: Uses it"]
  d2 -->|No| k2["Owner types the install code from the email"]
  k1 --> v1["App: Checks the code with the Savora cloud"]
  k2 --> v1
  v1 --> d3{"Internet and code fine?"}
  d3 -->|No internet| x3["App: Needs internet once to install, Try again"]
  d3 -->|Code used, expired or wrong| x4["App: Says so, and how to get a new code"]
  x3 --> v1
  x4 --> k2
  d3 -->|Yes| d4{"Savora data already on this PC, or a backup in the cloud for this shop?"}
  d4 -->|Data on this PC| r1["App: Keeps it (reinstall or repair)"]
  d4 -->|Cloud backup, new PC| r2{"Restore the latest backup?"}
  r2 -->|Yes| r3["App: Will restore after install (decision 166)"]
  r2 -->|No, start fresh| f1
  d4 -->|Neither| f1["App: Downloads the full package for the shop's channel"]
  r1 --> f1
  r3 --> f1
  f1 --> d5{"Download complete and signature and checksum right?"}
  d5 -->|No| x5["App: Tries again, resumes where it stopped, then says Try later"]
  x5 --> f1
  d5 -->|Yes| i1["App: Installs files, service account, data folder, firewall rule, power settings, savora.local, cloudflared, updater, counter app"]
  i1 --> i2["App: Starts the services, waits for the health check"]
  i2 --> d6{"Healthy within 2 minutes?"}
  d6 -->|No| x6["App: Undoes the install, keeps any data, offers Send report"]
  d6 -->|Yes| t1["App: Asks the cloud for the tunnel, starts cloudflared"]
  t1 --> d7{"Tunnel up?"}
  d7 -->|No| t2["App: Carries on; remote access card says Not connected yet and keeps retrying"]
  d7 -->|Yes| s1
  t2 --> s1[["Counter app opens on First-run setup (common-setup), with a QR to do it on the phone instead"]]
  s1 --> end1(["Setup finished: start billing"])
```

1. The owner opens the email on the shop PC and taps **Download Savora**. The
   download page sees Windows and offers `SavoraSetup-K7M2-9QXA.exe`, a small
   signed installer whose name carries the install code.
2. The owner runs it and says yes to Windows' admin prompt, the one unavoidable
   click: a service can only be installed with admin rights.
3. The installer checks the PC (see Rules) and reads the install code from its
   own file name; if the browser renamed the file (for example
   `SavoraSetup (1).exe`), it asks for the code in one box.
4. It checks the code with the Savora cloud, downloads the full package for the
   shop's channel, checks its signature and checksum, and installs everything.
5. It starts the server, waits for its health check, gets the tunnel from the
   cloud and starts cloudflared.
6. The counter app opens on the first-run setup, with the setup code filled in.
   A QR on the same screen lets the owner do the setup on the phone instead.

### Linux: a mini PC we supply

```mermaid
flowchart TD
  b0["We image the box, link it to the shop's account in the cloud, ship it"] --> b1["Owner plugs in power and the network cable, or the box's Wi-Fi hotspot asks for the shop Wi-Fi"]
  b1 --> b2["App: First start makes the machine id, secrets, server id and certificate"]
  b2 --> d1{"Internet?"}
  d1 -->|No| o1["App: Works on the Wi-Fi without remote access, retries the cloud every minute"]
  d1 -->|Yes| b3["App: Tells the cloud it is up, gets the tunnel token, starts cloudflared, reports its local address"]
  o1 --> d2
  b3 --> d2{"Screen attached?"}
  d2 -->|Yes| q1[["Box start screen: setup QR and setup code"]]
  d2 -->|No| q2["Owner opens Set up Savora in the email on the phone"]
  q1 --> p1["Owner scans the QR with the Savora app"]
  q2 --> p2["App: The cloud tells the phone the box's local address, certificate fingerprint and a setup token"]
  p1 --> s1[["First-run setup on the phone (common-setup)"]]
  p2 --> d3{"Phone on the same Wi-Fi as the box?"}
  d3 -->|No| x1["App: Join the shop Wi-Fi, then Try again"]
  x1 --> p2
  d3 -->|Yes| s1
  s1 --> end1(["Setup finished: the phone is paired as the owner's device"])
```

1. We write the image to the box. The cloud makes an install code for the shop
   that is valid 90 days, and we put it in a file on that box's own disk (never
   in the shared image). Then we ship it.
2. The owner plugs it in. With a network cable it is online at once. Without
   one, the box starts a short-lived Wi-Fi hotspot named `Savora-setup-XXXX` and
   a captive page where the owner picks the shop Wi-Fi and types its password
   (see open questions).
3. On its first start the box makes its own secrets and certificate, gets its
   tunnel token from the cloud and reports its local address.
4. With a screen attached (the counter's monitor) it shows the setup QR and
   code. With no screen, the owner opens **Set up Savora** from the email on the
   phone; the Savora app gets the box's local address and a setup token through
   the cloud and opens the first-run setup.

### Linux: a shop's own Linux PC

1. The email's download page offers one command for a technical helper:
   `curl -fsSL https://get.<our domain>/install.sh | sh -s -- --code K7M2-9QXA`.
2. The script checks the system, installs Docker Engine (28 or later) if missing, writes
   `/opt/savora/compose.yml` and `/opt/savora/.env` (made by the script, with
   fresh secrets), starts the stack and prints the setup QR in the terminal and
   the setup address.
3. This path is for helpers and testing; shops without one get a box from us
   (see open questions).

## Data flow

### Windows install, from the code to the setup screen

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant INS as SavoraSetup.exe
  participant CL as Savora cloud
  participant REL as Release storage
  participant WIN as Windows (services, firewall, power)
  participant SRV as Savora server service
  participant CF as cloudflared service
  participant APP as Counter app
  P->>INS: Runs it, allows the admin prompt
  INS->>INS: System checks, reads the install code from its file name
  INS->>CL: POST /v1/installs/claim (installCode, box public key, platform, os version)
  alt Code used, expired or unknown
    CL-->>INS: 409 install.code_used, 410 install.code_expired, 404 install.code_unknown
  end
  Note over INS,CL: The code is reserved for this box key and counts as used only after its first health report, so a failed install can be run again
  CL-->>INS: shopId, boxId, channel, release file (signed)
  INS->>INS: Checks the release file signature (decision 165)
  INS->>REL: Downloads the Windows package (resumable)
  INS->>INS: Checks SHA-256 and the Authenticode signature
  INS->>WIN: Files to Program Files\Savora\versions\x.y.z, data to ProgramData\Savora
  INS->>WIN: Service account, folder rights, firewall rule, power plan, services
  INS->>SRV: Start
  SRV->>SRV: First start: server.id, certificate, JWT key, setup code
  INS->>SRV: GET http://127.0.0.1:3002/api/v1/health until ok (2 minutes at most)
  INS->>CL: POST /v1/boxes/:boxId/tunnel (signed with the box key)
  CL-->>INS: tunnel token, public hostname
  INS->>CF: Saves the token in the secrets file, starts the service
  CF->>CL: (Cloudflare) connector up
  INS->>APP: Opens the counter app on setup
  APP->>SRV: GET http://127.0.0.1:3002/api/v1/setup/local-code (internal port, before setup is done)
  SRV-->>APP: setup code
  APP->>P: First-run setup, step 1, with a QR for the phone
```

### Pre-imaged box with no screen

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant BOX as Box (server, updater, cloudflared)
  participant CL as Savora cloud
  participant PH as Savora phone app
  BOX->>BOX: First start: secrets, server.id, certificate, setup code
  BOX->>CL: POST /v1/installs/claim (the box's install code, box public key)
  CL-->>BOX: shopId, boxId, channel
  BOX->>CL: POST /v1/boxes/:boxId/hello (signed): version, local address, port, fingerprint
  CL-->>BOX: tunnel token, hostname (made at first hello)
  BOX->>CL: POST /v1/boxes/:boxId/setup-token (one-time token, valid 24 h)
  CL->>P: Email with a new setup link (the box is online now)
  P->>PH: Taps Set up Savora in the email (https://<our domain>/s#<shop link>)
  PH->>CL: POST /v1/setup-links/redeem (shop link)
  CL-->>PH: local address, fingerprint, server id, setup token
  PH->>BOX: GET https://<local>/api/v1/hello (pinned key)
  BOX-->>PH: serverId matches
  PH->>BOX: First-run setup with x-setup-code = setup token
  BOX-->>PH: Setup finished, this phone paired and approved as the owner's device
```

## API

Server routes added (under `/api/v1`):

| Method | Path                | Permission                                                                      | Body | Answer             |
| ------ | ------------------- | ------------------------------------------------------------------------------- | ---- | ------------------ |
| GET    | `/setup/local-code` | none; only on the internal port `127.0.0.1:3002`, only before setup is finished | none | `{ code }`         |
| GET    | `/setup/qr`         | none; only on the internal port, only before setup is finished                  | none | `ISetupQr` (below) |

Cloud routes the installer uses are in [Savora cloud](everyday-savora-cloud.md).

```ts
interface ISetupQr {
  localUrl: string | null; // https://192.168.1.20:3443, null with no network
  serverId: string;
  certFingerprint: string; // SHA-256 of the certificate's public key
  setupCode: string; // decision 56, valid until the server restarts
}

// The release file the installer and the updater read (decision 165).
interface IReleaseFile {
  version: string; // 1.4.0
  channel: 'trial' | 'stable';
  issuedAt: string; // UTC, when CI signed it (freshness is the cloud's statement, decision 165)
  minAppVersion: string; // oldest phone app the server accepts (decision 162)
  steppingStone: boolean; // older shops must install this one first
  requiresFrom: string | null; // lowest installed version that may jump to this one
  noGoBack: boolean; // removes something the version before reads: going back is not offered
  notes: { en: string }; // plain-words notes for set-updates
  packages: {
    windowsX64: { url: string; sha256: string; size: number };
    dockerImage: { ref: string; digest: string }; // image@sha256:...
    cloudflared: { windowsUrl: string; sha256: string; image: string };
    updater: { windowsUrl: string; sha256: string; image: string };
  };
  signature: string; // Ed25519 over everything above
}
```

## Data

| Table or file                          | Reads or writes | What changes                                                                                                  |
| -------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------- |
| Setting                                | writes          | `server.id`, `install.boxId`, `install.shopId`, `install.platform` (`windows` or `docker`), `install.channel` |
| `secrets.json` in the data folder      | writes          | JWT key, box private key, tunnel token, updater shared secret; readable by the service account only           |
| Certificate and key in the data folder | writes          | Made at first start (decision 140), backed up (decision 152)                                                  |
| AuditLog                               | writes          | Installed, reinstalled, restored on install                                                                   |

## Live events

None: no device is paired yet.

## Permissions

The installer needs Windows admin rights once. `/setup/local-code` is served
only on the internal port `127.0.0.1:3002`, which the tunnel never forwards to
(decision 147), and only before setup is finished. `/setup/qr`, which carries the setup code too, is served the same way: only the box's own screen and the install script can ask for it, never the shop network or the tunnel. After setup both answer 409 `setup.done`, like every
setup route.

## Rules and edge cases

**Checks before installing (Windows).**

- Windows 10 (22H2) or Windows 11, 64-bit (x64). 32-bit and ARM Windows are
  refused with a plain message.
- At least 10 GB free on the system drive, and 4 GB of memory (8 GB suggested).
- The clock is within 5 minutes of the cloud's time, or the installer asks
  Windows to sync it, because signatures and the tunnel need a right clock.
- Port 3443 free; if not, the next free port from 3444 is used and saved, and
  the QR carries it.
- An older Savora found: repair or update in place, never a second copy.
- Not a domain-managed PC with policies that block services; if the service
  can't be created, the installer says so in plain words.

**What the installer puts where (Windows).**

- Program: `C:\Program Files\Savora\versions\<version>\` with `node.exe` (the
  version in `.nvmrc`), the server build, `better-sqlite3` built for that Node
  on Windows x64, the Prisma schema engine for migrations, and the built web
  app. A `current.json` names the version in use. The last two versions are kept
  (decision 159).
- Data: `C:\ProgramData\Savora\data\` (database, photos, certificate,
  `secrets.json`), `C:\ProgramData\Savora\backups\`,
  `C:\ProgramData\Savora\logs\` (kept 30 days). The installer takes away other
  users' read access to the data folder: it holds the certificate's key and the
  secrets, and Windows lets every user read ProgramData by default (decision
  178).
- Services: `SavoraServer` (the server, through a small service wrapper such as
  WinSW), `SavoraUpdater` and `SavoraTunnel` (cloudflared). The server runs as
  its own virtual service account (`NT SERVICE\SavoraServer`) with rights only
  to its data folder; the updater runs as LocalSystem because it changes
  services and Program Files, and accepts commands only from the same computer.
- Services start at boot with nobody signed in, restart after a crash (3 tries a
  minute, then every 5 minutes), and stop cleanly on shutdown so SQLite closes.
- Firewall: inbound TCP on the HTTPS port and UDP 5353 (for `savora.local`) for
  the Savora server program only, allowed from the local subnet on every network
  type, because a shop Wi-Fi is often marked Public in Windows.
- Power: never sleep or hibernate on mains power, the network card is not
  switched off to save power, and Windows Update's active hours are set to cover
  service hours (6 AM to midnight by default) so Windows doesn't restart during
  service. After any restart the services come back on their own.
- `savora.local`: the server announces the name and a `_savora._tcp` service
  with its server id over mDNS (decision 179). Windows has its own mDNS
  responder on port 5353; the server shares the port. Seen working on a Windows
  development PC in 1.9; proven from a phone on a shop-like PC in 10.7.
- Time zone: taken from Windows; the restaurant's time zone in setup is checked
  against it and the owner is told if they differ.

**What the box image holds (Linux).**

- Debian or Ubuntu LTS (see open questions), Docker Engine from Docker's own
  packages, `/opt/savora/compose.yml` with the app, the updater and cloudflared,
  data in `/var/lib/savora`.
- Security fixes for the system install by themselves at night (unattended
  upgrades), with a restart only inside the update window if one is needed.
- No default passwords. Remote login (SSH) is off; remote help for support is an
  open question.
- The first start makes the machine id, SSH host keys, the JWT key, the box key,
  `server.id`, the certificate and the setup code, so no two boxes share any of
  them.
- The box's console shows the setup QR on a connected screen until setup is
  finished, then only the Savora logo and the local address.

**Secrets.** The installer and the first start make every secret; nobody types
or sees one. They live in `secrets.json` in the data folder (Windows: readable
only by the server service account, the updater and admins; Linux: mode 600,
owned by the container user), never in the database and never in the repo. The
tunnel token is not in backups: a restore on a new computer gets a new token
(decision 166).

**Install code.** One-time, 8 characters in two groups of four from an alphabet
without look-alike letters (no 0, O, 1, I, L), valid 14 days, can be issued
again from the cloud's admin. The cloud refuses more than 5 wrong codes an hour
from one address.

**No internet at install.** The Windows installer needs internet once, to check
the code and download the package. A box we supply works on the Wi-Fi without
internet from its first start; remote access, cloud backups and updates start
when the internet comes.

**Repair, reinstall and move** (decision 166). An existing data folder is always
kept. A new PC with the same shop's code offers to restore the latest cloud
backup, including the certificate and `server.id`, so phones and counters stay
paired; the cloud moves the tunnel to the new computer and turns the old one's
token off.

**Uninstall** (decision 167). From Windows' Apps list: a last backup, then the
program, services, firewall rule and counter app go; the data folder stays
unless "Also delete all Savora data" is ticked, which warns twice. The cloud is
told, which stops the tunnel after 7 days unless the shop installs again.

**Antivirus.** Signed files (decision 155) are rarely flagged. If one is, the
installer's message names the file and the support contact; we send false
positives to the antivirus maker.

**Printers.** On Windows, USB printers are reached through Windows' own printer
list (raw ESC/POS to the printer queue) or the USB port directly; on Linux
through device passthrough in the Compose file. Both are proven in 6.1 with a
real printer.

**Logs and support.** The installer writes `install.log` to the logs folder. If
an install fails, **Send report** uploads that log (no business data) to the
cloud with the box id.

## Done when

- [ ] On a fresh Windows 10 and Windows 11 PC, the installer runs from the email
      link with only the admin prompt as input and ends on the first-run setup.
- [ ] A renamed installer asks for the code; a used, expired or wrong code is
      refused with a plain message.
- [ ] A tampered package (wrong checksum or signature) is refused and nothing is
      installed.
- [ ] The server service starts at boot with nobody signed in and comes back
      after a crash and a power cut.
- [ ] A phone on the shop Wi-Fi reaches the server on a network Windows marks
      Public.
- [ ] The PC doesn't sleep on mains power.
- [ ] `savora.local` resolves from a phone on the same Wi-Fi, on Windows and on
      the box.
- [ ] Two boxes made from the same image have different secrets, server ids and
      certificates.
- [ ] A box with no screen is set up from the email link on the phone.
- [ ] The tunnel comes up with no Cloudflare step by the owner; with no internet
      the shop still works on the Wi-Fi.
- [ ] Reinstalling keeps the data; installing on a new PC with a restore keeps
      phones paired.
- [ ] Uninstalling keeps the data folder unless the owner chooses to delete it.
- [x] `/setup/local-code` and `/setup/qr` are not reachable through the shop
      network or the tunnel, and answer 409 after setup (1.11).

## Open questions

- **Linux for the box:** Debian 13 or Ubuntu 24.04 LTS? Claude suggests Debian
  for a smaller, steadier base.
- **Getting a supplied box online without a cable:** a short-lived setup hotspot
  with a captive page, or always ship it for a cable to the router?
- **A shop's own Linux PC:** offer the install script at all in V1, or only
  boxes we supply?
- **Remote help for support:** none in V1, or a support session the owner
  switches on from Settings, through the tunnel, that ends by itself?
- **Supported Windows versions:** Windows 10 is out of Microsoft's support but
  common in shops. Keep supporting it in V1?
- **Service wrapper on Windows:** WinSW, or Node's own service support through a
  small native helper?
- **Signing in to Windows on a counter PC:** the counter app starts when someone
  signs in to Windows; should the installer offer Windows' automatic sign-in for
  a shared counter PC (less secure, but it starts after a power cut on its own)?
