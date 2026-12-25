# Updates and remote access

| Key        | Value                                                                                                           |
| ---------- | --------------------------------------------------------------------------------------------------------------- |
| Module     | Settings (feature plan, Module 7, items 13 and 14); Deployment                                                  |
| Build plan | 10.2 `feature/updates-and-tunnel`, W8 (screens)                                                                 |
| Screens    | Updates `set-updates`, remote access card in `set-backups`, devices card "How devices connect" in `set-devices` |
| Depends on | [Backups](settings-backups.md), [Device pairing](everyday-device-pairing.md)                                    |
| Status     | Not built                                                                                                       |

## What it does

**Updates:** the main computer checks for a new Savora version, shows what is
new, and installs it tonight after closing, now, or reminds tomorrow. A backup
is taken first. If an update causes trouble, the owner can go back to the
version before it. Phones update themselves when they next connect.

**Remote access:** a Cloudflare Tunnel gives the branch's phones a web
address that works from anywhere, with no router changes. Anyone who belongs to
the branch may use it from an approved device (decision 131); phones pick it
on their own when the shop's local address does not answer
([Connecting in the shop or from outside](everyday-connection.md)). The screen shows whether it
is connected, tests it from outside, and restarts it.

## User flow

```mermaid
flowchart TD
  u0["App: Checks for a new version once a day"] --> u1{"New version?"}
  u1 -->|No| u9(["Nothing to do"])
  u1 -->|Yes| u2[["Updates (set-updates): what is new, size"]]
  u2 --> u3{"When to install?"}
  u3 -->|Remind me tomorrow| u9
  u3 -->|Tonight after closing| u4["App: Waits for the day close, then 11:45 PM"]
  u3 -->|Now| u5{"Open bills?"}
  u5 -->|Yes| u6["App: Warns billing stops for about 3 minutes"]
  u6 --> u7
  u5 -->|No| u7["App: Backs up, tells devices to pause, pulls the image, restarts, migrates"]
  u4 --> u7
  u7 --> u8{"Starts and passes its health check?"}
  u8 -->|No| ub["App: Goes back to the old version and restores the backup, tells the owner"]
  u8 -->|Yes| ue(["Devices reload; phones update when they connect"])
  r0[["Remote access card (set-backups)"]] --> r1{"Set up yet?"}
  r1 -->|No| r2["Steps: sign in to Cloudflare, pick the domain, name the address, connect this computer"]
  r1 -->|Yes| r3["App: Connected, up since 6:02 AM, last check, phones using it"]
  r3 --> r4{"Problem?"}
  r4 -->|Test from outside fails| r5["Restart tunnel, or Set up again"]
  r4 -->|No| re(["Owner app works away from the restaurant"])
```

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Updates (set-updates)
  participant API as POST /api/v1/updates/install
  participant SVC as updates.service
  participant BK as backups.service
  participant UPD as Updater (outside the app container)
  participant RT as Socket.IO
  participant O as Every device
  UI->>API: GET /updates (current, available, notes, kept versions)
  P->>UI: Install tonight after closing
  UI->>API: installBodySchema (when tonight)
  API->>SVC: scheduleInstall(staff, body)
  SVC-->>UI: 202 scheduled for 23:45
  Note over SVC: At the time, after the day close
  SVC->>BK: Back up now
  SVC-)RT: system.maintenance
  RT-)O: Devices show Updating and keep their changes waiting
  SVC->>UPD: Ask to pull the new image and restart
  UPD->>UPD: docker compose pull and up, prisma migrate deploy on start
  alt Health check fails
    UPD->>UPD: Start the old image again and restore the backup
  end
  UPD-->>O: Server back, devices reconnect and reload their screens
```

## API

| Method | Path                     | Permission        | Body                | Answer          |
| ------ | ------------------------ | ----------------- | ------------------- | --------------- |
| GET    | `/updates`               | `settings.manage` | none                | `IUpdateStatus` |
| POST   | `/updates/install`       | `settings.manage` | `installBodySchema` | `202 { at }`    |
| POST   | `/updates/rollback`      | `settings.manage` | `{ version }`       | `202`           |
| GET    | `/remote-access`         | `settings.manage` | none                | `IRemoteAccess` |
| POST   | `/remote-access/test`    | `settings.manage` | none                | `{ ok, ms }`    |
| POST   | `/remote-access/restart` | `settings.manage` | none                | `202`           |

```ts
installBodySchema = z.object({
  when: z.enum(['tonight', 'now', 'tomorrow_reminder']),
});

interface IRemoteAccess {
  status: 'not_set_up' | 'connected' | 'down';
  address: string | null; // https://...
  upSince: string | null;
  lastCheckAt: string | null;
  phonesUsing: number;
}
```

## Data

| Table        | Reads or writes | What changes                                  |
| ------------ | --------------- | --------------------------------------------- |
| Setting      | writes          | Auto install in closing hours, scheduled time |
| Notification | writes          | Update ready, installed, failed; tunnel down  |
| AuditLog     | writes          | Install, rollback                             |

## Live events

| Event                        | Sent when                           | Screens that update |
| ---------------------------- | ----------------------------------- | ------------------- |
| `system.maintenance` (new)   | An update starts                    | Every device pauses |
| `notification.created` (new) | Update ready or failed, tunnel down | Owner phone         |

## Permissions

`settings.manage` (owner).

## Rules and edge cases

- **Only in closing hours by default** (11:30 PM to 6 AM, never during
  service), unless the owner taps Now.
- **Backup first, always.**
- **Migrations** run when the new container starts (`prisma migrate deploy`).
- **Keep the last version** so going back is possible.
- **Phones** get app fixes through EAS Update when they next connect.
- **The tunnel token** is a setting in `docker/.env`, never shown on screen.
- **The tunnel also serves `/api/v1/hello`,** the light check phones use to
  choose an address (decision 128); `/health` keeps its database check for the
  updater.
- **Offline internet:** the check fails quietly and the screen shows when it
  last checked.

## Done when

- [ ] The update check reads the latest release and its notes.
- [ ] Install tonight waits for the day close and runs after a backup.
- [ ] A failing new version goes back to the old one and the backup.
- [ ] Remote access status, test and restart work.

## Open questions

- **How the app updates itself from inside Docker:** the app container can't
  safely run `docker compose` on itself. Options: a small updater container
  with the Docker socket, or Watchtower. Which one?
- **Setting up the tunnel from a screen:** Cloudflare sign-in from inside the
  app needs Cloudflare's API and a token. Is a guided screen in V1, or a
  one-time setup during installation?
- **GHCR packages start private** (repo notes): the mini PC needs a login, or
  the package made public.
