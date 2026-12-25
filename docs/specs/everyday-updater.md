# Updater: new versions on the main computer

| Key        | Value                                                                                                                                                                                  |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Settings (feature plan, Module 7, item 14); Deployment                                                                                                                                 |
| Build plan | 10.6 `feature/release-pipeline`, 10.2 `feature/updates-and-tunnel` (the server side and the updater), C3 (releases in the cloud)                                                       |
| Screens    | Updates `set-updates`, the "Updating Savora" pause on every device                                                                                                                     |
| Depends on | [Backups](settings-backups.md), [Savora cloud](everyday-savora-cloud.md), [Installation](everyday-installation.md), [Updates and remote access](settings-updates-and-remote-access.md) |
| Status     | Not built                                                                                                                                                                              |

## What it does

New versions reach every shop on their own, only when it is safe, and undo
themselves if anything goes wrong (decisions 156 to 161, 164 and 165). One
release pipeline builds the Docker image and the signed Windows package from the
same commit; a small updater beside the server checks each night, waits until
the shop is closed, backs up, swaps the version, runs the migrations and checks
the server, and goes back to the old version if any step fails.

## User flow

```mermaid
flowchart TD
  t0["Vijay tags a version on main"] --> t1["CI: Builds the image, Windows package, counter app; signs; uploads; publishes the release file to trial"]
  t1 --> t2{"Trial shops fine?"}
  t2 -->|No| t3["Vijay pauses or marks it bad in the cloud"]
  t2 -->|Yes| t4["Vijay moves it to stable (all, or by percentage)"]
  t4 --> n0
  n0["Updater: Nightly check, or owner taps Check now"] --> n1{"Release signed by CI, fresh statement from the cloud, newer, not skipped, for this box?"}
  n1 -->|No| n9(["Nothing to do; Updates shows the last check"])
  n1 -->|Yes| n2["Updater: Downloads in the background, checks checksum and signature"]
  n2 --> n3{"Download fine?"}
  n3 -->|No| n4["Updater: Tries again next night; owner sees Download failed after 3 nights"]
  n3 -->|Yes| n5[["Updates (set-updates): what is new, Install tonight, Update now, Remind me tomorrow"]]
  n5 --> n6{"Auto install in closing hours on?"}
  n6 -->|Yes, or owner chose Tonight| w1{"Safe now? Day closed, no open bills or KOTs, no backup, restore or heavy job, inside the window"}
  n6 -->|No, waits for the owner| n5
  n5 -->|Update now| w2{"Open bills?"}
  w2 -->|Yes| w3["App: Warns billing pauses about 3 minutes; owner confirms"]
  w2 -->|No| s1
  w3 --> s1
  w1 -->|No| w4["Updater: Checks again in 15 minutes; after 3 nights reminds the owner"]
  w4 --> w1
  w1 -->|Yes| s0["App: system.maintenance, the server refuses changes, every device shows Updating Savora"]
  s0 --> s1["Updater: Disk check, local snapshot (cloud copy follows)"]
  s1 --> d1{"Snapshot fine?"}
  d1 -->|No| f0["Updater: Cancel: takes changes again, system.updated so devices resume, tells the owner"]
  d1 -->|Yes| s3["Updater: Stops the server, swaps the version"]
  s3 --> s4["Updater: Runs migrations, starts the server"]
  s4 --> d2{"Health check and self-test pass in 2 minutes?"}
  d2 -->|Yes| s5["Updater: Tells the server Finish; system.updated; devices reload"]
  s5 --> s6(["Owner told: Updated to 1.4.0; result sent to the cloud"])
  d2 -->|No| f1["Updater: Stops the new version, swaps back, restores the snapshot, starts the old version"]
  f1 --> d3{"Old version healthy?"}
  d3 -->|Yes| f2(["Owner told: Update failed, still on 1.3.2, nothing lost; result sent to the cloud"])
  d3 -->|No| f3(["Owner told: Call support; the updater keeps trying the old version every minute"])
```

1. Vijay tags a version; CI builds every package, signs them and publishes the
   release file to the trial channel.
2. When the trial shops are fine, Vijay moves the release to stable from the
   cloud's admin page.
3. Each main computer's updater checks once a night, downloads the new version
   in the background and checks it.
4. **Updates** shows what is new. By default it installs tonight after closing;
   the owner can choose **Update now** or **Remind me tomorrow**.
5. When it is safe, the updater backs up, pauses every device, swaps the
   version, runs the migrations and checks the server.
6. Devices reload on the new version. If anything failed, the old version and
   the snapshot come back and the owner is told.

## Data flow

### An update, step by step

```mermaid
sequenceDiagram
  autonumber
  participant UPD as Updater (service or container)
  participant CL as Savora cloud
  participant SRV as Server (old version)
  participant BK as backups.service
  participant RT as Socket.IO
  participant O as Every device
  participant NEW as Server (new version)
  UPD->>CL: GET /v1/releases/stable (signed request)
  CL-->>UPD: IReleaseFile and the cloud's freshness statement
  UPD->>UPD: Check both signatures, version, statement age, requiresFrom
  UPD->>UPD: Download package or pull image; check sha256 or digest
  UPD->>SRV: GET http://127.0.0.1:3002/internal/update/readiness (shared secret)
  SRV-->>UPD: { safe: true } or { safe: false, reasons[] }
  UPD->>UPD: State file: preparing
  UPD->>SRV: POST /internal/update/prepare { to: 1.4.0 }
  SRV->>SRV: Refuse every change (503 system.updating)
  SRV-)RT: system.maintenance { reason: update, startsAt }
  RT-)O: Devices pause and keep changes in their outbox
  SRV->>BK: Snapshot now (local; the cloud copy follows in the background)
  SRV-->>UPD: { snapshotId }
  UPD->>UPD: State file: swapping
  UPD->>SRV: Stop (service stop, or container stop with 30 s grace)
  UPD->>UPD: Windows: current.json to versions/1.4.0. Linux: compose with image@digest
  UPD->>NEW: prisma migrate deploy, then start
  UPD->>NEW: GET /api/v1/health, then POST /internal/update/selftest
  alt Fails or 2 minutes pass
    UPD->>NEW: Stop
    UPD->>UPD: Swap back, restore snapshot (no migrate on the old version)
    UPD->>SRV: Start, health check
    UPD->>SRV: POST /internal/update/rolled-back
    SRV-)RT: system.updated { old version }
    UPD->>CL: POST update-result { ok: false, step, error }
  else Passes
    UPD->>NEW: POST /internal/update/finish
    NEW-)RT: system.updated { version }
    RT-)O: Devices reconnect, send their outbox, reload (decision 128)
    UPD->>CL: POST update-result { ok: true }
  end
  UPD->>UPD: State file: idle
```

## API

Server routes the owner uses (under `/api/v1`), changed from
[Updates and remote access](settings-updates-and-remote-access.md):

| Method | Path                | Permission        | Body                | Answer                     |
| ------ | ------------------- | ----------------- | ------------------- | -------------------------- |
| GET    | `/updates`          | `settings.manage` | none                | `IUpdateStatus`            |
| POST   | `/updates/check`    | `settings.manage` | none                | `202` (the updater checks) |
| POST   | `/updates/install`  | `settings.manage` | `installBodySchema` | `202 { at }`               |
| POST   | `/updates/rollback` | owner only        | `{ version }`       | `202` (decision 160)       |
| GET    | `/updates/history`  | `settings.manage` | none                | `IUpdateHistoryRow[]`      |

Internal routes between the updater and the server, only on the internal port
`127.0.0.1:3002`, which the tunnel never forwards to (decision 147), with the
shared secret from `secrets.json` in the header `X-Updater-Secret`; anything
else gets 404:

| Method | Path                           | Answer                                                                                                                                               |
| ------ | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/internal/update/readiness`   | `{ safe, reasons[] }`; reasons: `day_open`, `open_bills`, `kots_waiting`, `backup_running`, `restore_running`, `heavy_job_running`, `outside_window` |
| POST   | `/internal/update/prepare`     | stops taking changes, sends `system.maintenance`, then takes the snapshot, returns `{ snapshotId }`                                                  |
| POST   | `/internal/update/cancel`      | takes changes again (nothing was swapped) and sends `system.updated` with the version still running                                                  |
| POST   | `/internal/update/selftest`    | the database opens, the migration count matches the build, settings read, a write in a transaction that is rolled back, the certificate loads        |
| POST   | `/internal/update/rolled-back` | takes changes again, sends `system.updated` with the old version, writes the audit row and the "failed" notification                                 |
| POST   | `/internal/update/finish`      | sends `system.updated`, writes the audit row and the notification                                                                                    |
| POST   | `/internal/update/check`       | the server asks the updater to check now (the updater listens on `127.0.0.1:3001`)                                                                   |

```ts
installBodySchema = z.object({
  when: z.enum(['tonight', 'now', 'tomorrow_reminder']),
  confirmOpenBills: z.boolean().optional(), // needed for now with open bills
});

interface IUpdateStatus {
  current: string; // 1.3.2
  available: { version: string; notes: string; sizeMb: number } | null;
  downloaded: boolean;
  scheduledAt: string | null;
  lastCheckAt: string | null;
  lastResult: { version: string; ok: boolean; at: string } | null;
  previous: string | null; // the version Go back would return to
  autoInstall: boolean; // install in closing hours by itself
  window: { from: string; to: string }; // 23:30, 06:00, branch time
  blockedBy: string[]; // readiness reasons, in plain words on the screen
}
```

## Data

| Table or file                     | Reads or writes | What changes                                                            |
| --------------------------------- | --------------- | ----------------------------------------------------------------------- |
| Setting                           | writes          | `updates` (auto install, window, reminders), last check, scheduled time |
| Notification                      | writes          | Update ready, installed, failed, waiting 3 nights                       |
| AuditLog                          | writes          | Install asked, installed, rolled back, gone back                        |
| `update-state.json` (data folder) | writes          | The updater's step, from, to, snapshot id, started at (decision 161)    |
| `update-skip.json` (data folder)  | writes          | Versions not to install by themselves                                   |
| `versions/` (Windows) or images   | writes          | The new version beside the old one; the last two are kept               |

```ts
settingSchemas['updates'] = z.object({
  autoInstall: z.boolean(), // default true
  windowFrom: z.string().regex(/^\d{2}:\d{2}$/), // 23:30, branch time
  windowTo: z.string().regex(/^\d{2}:\d{2}$/), // 06:00
  remindAfterNights: z.number().int().min(1).max(14), // default 3
});
```

## Live events

| Event                  | Sent when                                         | Screens that update                                       |
| ---------------------- | ------------------------------------------------- | --------------------------------------------------------- |
| `system.maintenance`   | An update is starting (also used by a restore)    | Every device shows "Updating Savora" and keeps its outbox |
| `system.updated` (new) | An update ended: passed, cancelled or rolled back | Every device reconnects, sends its outbox and reloads     |
| `notification.created` | Update ready, installed, failed, or waiting       | Owner phone, notifications list                           |

## Permissions

`settings.manage` (owner, and a manager given it) sees Updates, checks, and
schedules or starts an install. **Go back to the previous version is owner
only**, because it changes what every device runs.

## Rules and edge cases

**When an update may run** (decision 158).

- All of: the business day is closed or past its cut-off (D12), no open or held
  bill, no KOT waiting in New or Cooking, no backup, restore, archive or heavy
  job running, and the branch time inside the update window.
- The window is 11:30 PM to 6 AM by default, a branch setting. Within it the
  updater tries at the start, then every 15 minutes.
- **Update now** skips the window and the day close, but never runs during a
  backup, restore or heavy job. With open bills it needs the owner's
  confirmation; open bills stay open and come back after the reload.
- If it is never safe for `remindAfterNights` nights, the owner gets a
  notification each morning. A release marked urgent (a security fix) says so in
  the notification; it is still never forced.

**Downloading.** In the background, at most once a night, resumable, limited to
2 MB/s on Windows so the shop's internet isn't filled. Only the release this box
is meant to get (channel, rollout percentage, stepping stone). The checksum
(Windows) or the image digest (Linux) must match the release file; the Windows
package must also carry our Authenticode signature (decision 155).

**Disk space.** Before the snapshot: free space at least twice the database,
plus the package size, plus 1 GB. Otherwise the update stops before changing
anything and the owner is told to free space.

**Devices always get an end.** `finish`, `cancel` and the end of a rollback
(`rolled-back`, called once the old version is healthy) all send
`system.updated` with the version now running, so devices leave the pause, send
their outbox and reload. A device that was not connected at that moment is not
left behind: on every connect it asks `GET /api/v1/hello`, whose
`maintenance` flag (held in memory, no database) says whether to stay paused.

**The snapshot** uses the backups service (SQLite's online backup, decision
129's worker for the check) and goes to the local backup folder first. The update carries on as soon as that
copy is checked; the cloud copy uploads in the background, so slow or missing
internet never holds billing. An upload cut off by the restart is picked up
when the server starts again: what is still to be sent is listed in a file in
the data folder, not in the database, so a restored snapshot does not lose it.
If it fails, the owner sees "Cloud copy late". The last 3 update snapshots are kept
besides the normal backups.

**The swap.**

- Windows: the new version is unpacked into `versions/<new>` before anything
  stops. The swap only changes `current.json` and the service's program path,
  and restarts the service. The last two version folders are kept; older ones
  are deleted after a successful update.
- Linux: the image is pulled by digest before anything stops. The swap rewrites
  the image line in `compose.yml` to the new digest and runs
  `docker compose up -d app`. The previous digest is kept for going back; older
  images are pruned.
- The updater also updates cloudflared when the release file names a new
  version, the same way, after the server is healthy.
- The updater updates itself last, only after a successful server update: on
  Windows it installs the new updater into its own folder and asks the service
  manager to restart it; on Linux it starts the new updater container and the
  old one exits.

**Migrations** run once, by the updater, before the new server starts listening
(on Linux the container's start command keeps running `prisma migrate deploy`,
which does nothing when they are done). They follow decision 160: add first,
remove a version later. A release that must remove something the previous version reads is marked
`noGoBack`, so going back is not offered.

**The health check and self-test** must pass within 2 minutes: `/api/v1/health`
(the database answers) and `/internal/update/selftest`. The server refuses
every change from `prepare` until `finish` or the end of a rollback, the new
version included, so no one writes to a version that might be rolled back.

**Rolling back** (decision 159). Stop the new version, swap back to the previous
folder or digest, restore the snapshot over the database (the migrations are
undone with it), and start the old version without running migrations. If the
old version doesn't come up either, the updater keeps trying every minute and
the owner is told to call support; the snapshot and both versions stay on disk.

**Going back later** (decision 160). "Go back to 1.3.2" on Updates swaps only
the program, keeps the data, and runs the same health check. It is offered only
for the previous version and only when the release is not marked `noGoBack`.

**Skipped versions.** A version that failed to install, or that the owner went
back from, is written to `update-skip.json` in the data folder (a file, so a
restored snapshot does not forget it). The nightly install and the reminders
pass over it. The owner can still install it by hand, and a newer version is
offered as usual.

**Power cut or crash during an update** (decision 161). The state file says
where it stopped: before `swapping`, the update is dropped and the old version
starts; during `swapping` or `migrating`, the updater rolls back; after
`finishing`, it finishes. While the state file says an update is half done, the server starts in
maintenance mode: it answers the health check and the self-test and refuses
every change, until the updater says `finish` or has rolled back.

**Release file** (decision 165). Two signatures, both Ed25519, with both public
keys built into the updater. The release file is signed once by CI with our
release key (its private half needs Vijay's approval to use). With each answer the
cloud signs a short statement with its own key for the exact file it offers
that computer (the channel's version, a stepping stone or the version before a
bad one): version, file checksum, the time and whether it is paused. The updater needs both, a
statement under 7 days old, a version higher than the one installed, and
`requiresFrom` satisfied or a stepping stone first. The cloud's key cannot
sign code. When the cloud marks a version bad and offers the one before it,
the updater never installs that older version by itself: the owner is told
and taps Go back, with the same rules (not past `noGoBack`).

**Versions** follow semver: `1.4.0`. Release notes are plain words for the
owner, in English first (translations come with i18n).

**Devices during an update.** The pause screen says "Updating Savora, about 3
minutes. Your orders wait on this phone." Captains keep taking orders offline
(decision 128). After `system.updated` every device reconnects at a random 0 to
2 seconds, sends its outbox and reloads.

**No internet.** The check fails quietly, Updates shows when it last checked,
and nothing changes. A downloaded update can still install offline, without the
cloud copy of the snapshot.

**Logs.** The updater writes `updater.log` in the logs folder, kept 30 days, and
the result of each update goes to the cloud (no business data).

## Done when

- [ ] A version tag builds the image, the signed Windows package and the counter
      app from one commit and publishes a signed release file to trial.
- [ ] A release file with a bad signature or an older version, or with no
      statement from the cloud under 7 days old, is refused.
- [ ] No change is saved between the snapshot and the end of the update or
      rollback.
- [ ] A version that failed or was gone back from is not installed again by
      itself.
- [ ] A tampered download is refused.
- [ ] The updater never starts with an open bill, a waiting KOT, the day open,
      or outside the window, unless the owner taps Update now.
- [ ] A snapshot is taken before every swap; with too little disk space nothing
      changes.
- [ ] A new version that fails its health check is rolled back with the
      snapshot, on Windows and on Linux, and the owner is told.
- [ ] Pulling the power during each step leaves a working server after the
      restart (finished or rolled back).
- [ ] Go back to the previous version keeps bills written after the update.
- [ ] Devices pause during the update and reload after it without losing outbox
      changes.
- [ ] A paused release is never installed; a trial-only release reaches only
      trial shops.
- [ ] The updater updates cloudflared and itself after a successful update.
- [ ] The internal update routes can't be reached through the tunnel or the shop
      network, and refuse a wrong secret.

## Open questions

- **Image registry:** the repo publishes to GitHub Container Registry today;
  Vijay mentioned Docker Hub. Which one, and public or with a pull key on each
  box (GHCR packages start private)?
- **Update window:** keep 11:30 PM to 6 AM by default? Shops open past midnight
  change it per branch.
- **24-hour restaurants** that never close the day: allow updates at the
  quietest hour with the owner's tap only?
- **Updater language:** TypeScript with its own bundled Node (same tools as the
  rest), or a small Rust or Go program (one small file, no Node)? Claude
  suggests TypeScript for V1.
- **Linux on ARM boxes:** build the image for arm64 too, or only x86-64 mini
  PCs?
