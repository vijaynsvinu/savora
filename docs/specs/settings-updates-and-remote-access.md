# Updates and remote access

| Key        | Value                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Module     | Settings (feature plan, Module 7, items 13 and 14); Deployment                                                                                         |
| Build plan | 10.2 `feature/updates-and-tunnel`, W8 (screens)                                                                                                        |
| Screens    | Updates `set-updates`, remote access card in `set-backups`, devices card "How devices connect" in `set-devices`                                        |
| Depends on | [Updater](everyday-updater.md), [Savora cloud](everyday-savora-cloud.md), [Backups](settings-backups.md), [Device pairing](everyday-device-pairing.md) |
| Status     | Not built                                                                                                                                              |

## What it does

**Updates:** the owner's screen for the updater
([Updater](everyday-updater.md)). It shows the version in use, what is new, when
the next install will run and why it is waiting, and lets the owner install
tonight, now, or be reminded tomorrow, check now, or go back to the previous
version. A backup is always taken first, and a failed update undoes itself.

**Remote access:** a Cloudflare Tunnel gives the branch a web address that works
from anywhere, with no router changes. The Savora cloud makes it at installation
(decision 142), so the owner never sees Cloudflare. Anyone who belongs to the
branch may use it from an approved device (decision 131); phones and the counter
app pick it on their own when the shop's local address does not answer
([Connecting in the shop or from outside](everyday-connection.md)). The card
shows whether it is connected, tests it from outside, restarts it, and can ask
the cloud to set it up again.

## User flow

```mermaid
flowchart TD
  u0[["Updates (set-updates)"]] --> u1["App: Version in use, last check, next install and why it waits"]
  u1 --> u2{"New version ready?"}
  u2 -->|No| u3["Check now"]
  u3 --> u1
  u2 -->|Yes| u4{"When to install?"}
  u4 -->|Remind me tomorrow| u9(["Asked again tomorrow"])
  u4 -->|Tonight after closing| u5["App: Waits until it is safe inside the window (Updater spec)"]
  u4 -->|Now| u6{"Open bills?"}
  u6 -->|Yes| u7["App: Warns billing pauses about 3 minutes; owner confirms"]
  u6 -->|No| u8
  u7 --> u8["Updater: Snapshot, pause devices, swap, migrate, check"]
  u5 --> u8
  u8 --> d1{"Passed?"}
  d1 -->|Yes| e1(["Devices reload on the new version; phones update their app on their own"])
  d1 -->|No| e2(["Back on the old version with the snapshot; owner told"])
  u1 --> g1["Owner: Go back to the previous version"]
  g1 --> g2{"Offered for this release?"}
  g2 -->|No| g3["App: Not possible for this version, says why"]
  g2 -->|Yes| g4["App: Confirm; swaps only the program, keeps the data (decision 152)"]
  r0[["Remote access card (set-backups)"]] --> r1{"Status?"}
  r1 -->|Connected| r2["App: Address, up since 6:02 AM, last check, devices using it"]
  r1 -->|Not connected yet| r3["App: Keeps asking the cloud; says if there is no internet"]
  r1 -->|Down| r4["Restart tunnel, or Set up again"]
  r2 --> r5["Test from outside"]
  r5 --> d2{"Answered?"}
  d2 -->|Yes| e3(["Works away from the restaurant"])
  d2 -->|No| r4
  r4 --> r6["App: Set up again asks the cloud for a new tunnel token, the old one stops"]
```

1. Settings, **Updates**: the version in use, the last check, what is new and
   the next install time, or why it is waiting (day still open, 2 bills open,
   outside the update window).
2. **Install tonight** (the default when auto install is on), **Update now**,
   **Remind me tomorrow**, **Check now**; and **Go back to 1.3.2** for the
   owner, when the release allows it.
3. History: each update with its result.
4. Settings, Backups, **Remote access**: the address, connected or not, **Test
   from outside**, **Restart**, **Set up again**.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Updates (set-updates)
  participant API as /api/v1/updates
  participant SVC as updates.service
  participant UPD as Updater (127.0.0.1:3001)
  participant RT as Socket.IO
  participant O as Every device
  UI->>API: GET /updates
  API->>SVC: status()
  SVC->>UPD: GET /status (what is downloaded, last check)
  SVC-->>UI: IUpdateStatus (with blockedBy reasons)
  P->>UI: Install tonight
  UI->>API: POST /updates/install { when: tonight }
  API->>SVC: scheduleInstall(staff, body)
  SVC->>UPD: POST /schedule { when: tonight }
  SVC-->>UI: 202 { at: 23:30 window start }
  Note over UPD: The rest is in the Updater spec
  UPD-)RT: (through the server) system.maintenance, then system.updated
  RT-)O: Devices pause, then reload
```

## API

| Method | Path                     | Permission        | Body                 | Answer                                           |
| ------ | ------------------------ | ----------------- | -------------------- | ------------------------------------------------ |
| GET    | `/updates`               | `settings.manage` | none                 | `IUpdateStatus` ([Updater](everyday-updater.md)) |
| POST   | `/updates/check`         | `settings.manage` | none                 | `202`                                            |
| POST   | `/updates/install`       | `settings.manage` | `installBodySchema`  | `202 { at }`                                     |
| POST   | `/updates/rollback`      | owner only        | `{ version }`        | `202`                                            |
| GET    | `/updates/history`       | `settings.manage` | none                 | `IUpdateHistoryRow[]`                            |
| PUT    | `/settings/updates`      | `settings.manage` | `{ value, version }` | `ISetting`                                       |
| GET    | `/remote-access`         | `settings.manage` | none                 | `IRemoteAccess`                                  |
| POST   | `/remote-access/test`    | `settings.manage` | none                 | `{ ok, ms }`                                     |
| POST   | `/remote-access/restart` | `settings.manage` | none                 | `202`                                            |
| POST   | `/remote-access/reset`   | owner only        | none                 | `202` (the cloud makes a new token)              |

```ts
interface IRemoteAccess {
  status: 'not_set_up' | 'connecting' | 'connected' | 'down';
  address: string | null; // https://k7m2qx.<our domain>
  upSince: string | null;
  lastCheckAt: string | null;
  devicesUsing: number;
}

interface IUpdateHistoryRow {
  from: string;
  to: string;
  ok: boolean;
  failedStep: string | null; // download, snapshot, swap, migrate, health
  startedAt: string;
  endedAt: string;
  by: 'night' | 'owner' | 'rollback';
}
```

## Data

| Table        | Reads or writes | What changes                                          |
| ------------ | --------------- | ----------------------------------------------------- |
| Setting      | writes          | `updates` (auto install, window, reminders)           |
| Notification | writes          | Update ready, installed, failed, waiting; tunnel down |
| AuditLog     | writes          | Install asked, installed, rolled back, tunnel reset   |

## Live events

| Event                  | Sent when                                      | Screens that update  |
| ---------------------- | ---------------------------------------------- | -------------------- |
| `system.maintenance`   | An update starts                               | Every device pauses  |
| `system.updated` (new) | The new version passed its checks              | Every device reloads |
| `notification.created` | Update ready, installed or failed; tunnel down | Owner phone          |

## Permissions

`settings.manage` (owner, and a manager given it) for Updates and the remote
access card. **Go back** and **Set up again** are owner only.

## Rules and edge cases

- **Only when safe** (decision 150): day closed, no open bills or waiting KOTs,
  inside the window (11:30 PM to 6 AM by default, a branch setting), unless the
  owner taps Update now.
- **Backup first, always**, and a failed update undoes itself (decision 151).
- **Migrations** run once, by the updater, before the new version listens.
- **Keep the last version** so going back is possible (decision 152).
- **Phones** update through Expo's over-the-air updates and the Play Store; the
  counter app through its own updater
  ([Phone and counter app updates](everyday-app-updates.md)).
- **The tunnel token** is in `secrets.json` in the data folder, never shown on
  screen and never in a backup (decision 158).
- **The tunnel serves only the public port** `127.0.0.1:3000`, including
  `/api/v1/hello` (decision 128); the internal port is never reachable through
  it (decision 139).
- **Offline internet:** the update check and the tunnel fail quietly; the screen
  shows when it last checked, and the shop keeps working on the Wi-Fi.
- **The remote access card no longer has Cloudflare sign-in steps** (decision
  142); a shop's own domain is Later.

## Done when

- [ ] Updates shows the version, what is new, the next install time and the
      reasons it waits.
- [ ] Install tonight waits until it is safe; Update now warns about open bills.
- [ ] A failing new version goes back to the old one and the snapshot, and the
      owner is told.
- [ ] Go back is owner only and keeps the data.
- [ ] Remote access status, test, restart and set up again work; set up again
      stops the old token.

## Open questions

- **How the app updates itself from inside Docker:** answered by decision 149
  (our own updater, a small container with access to Docker).
- **Setting up the tunnel from a screen:** answered by decision 142 (the Savora
  cloud makes it at installation; no Cloudflare step for the owner).
- **GHCR packages start private:** still open, see
  [Updater](everyday-updater.md) (which registry, public or with a pull key).
