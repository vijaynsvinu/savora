# Backups and restore

| Key        | Value                                                                                |
| ---------- | ------------------------------------------------------------------------------------ |
| Module     | Settings (feature plan, Module 7, item 12); Architecture, Backups                    |
| Build plan | 10.1 `feature/backups`, W8 (screen)                                                  |
| Screens    | Backups and remote access `set-backups`, phone backups `set-ph-backups`              |
| Depends on | [Notifications](everyday-notifications.md), [Savora cloud](everyday-savora-cloud.md) |
| Status     | Not built                                                                            |

## What it does

The data is copied two ways so one failed disk can't lose it: a local backup
every day at closing (kept 30 days), and a copy to cloud storage every few
minutes. Each backup is checked that it opens. The owner can back up now,
restore from a backup (the app saves a backup of right now first, so a
restore can be undone), and is told if a backup fails.

## User flow

```mermaid
flowchart TD
  j0["App: Every 5 minutes, and daily at closing time"] --> j1["App: Makes a consistent copy of the database and photos"]
  j1 --> j2{"Copy opens fine?"}
  j2 -->|No| f1["App: Tells the owner (backup failed), keeps the last good one"]
  j2 -->|Yes| j3{"Daily or cloud?"}
  j3 -->|Daily| j4["App: Saves to the backup folder (and USB if plugged in), deletes ones older than 30 days"]
  j3 -->|Cloud| j5{"Internet up?"}
  j5 -->|No| j6["App: Tries again next time, shows Cloud copy late"]
  j5 -->|Yes| j7["App: Uploads to cloud storage"]
  s1[["Settings, Backups (set-backups)"]] --> a1["See last local backup, last cloud copy, space left, recent backups"]
  a1 --> a2{"What now?"}
  a2 -->|Back up now| j1
  a2 -->|Restore a backup| r1["Confirm: data after that time will be replaced"]
  r1 --> r2["App: Backs up right now first"]
  r2 --> r3["App: Tells every device to pause, about a minute"]
  r3 --> r4["App: Swaps the database, restarts, devices reload"]
  r4 --> e1(["Back to work on the restored data; the pre-restore backup can undo it"])
```

1. Settings, **Backups**: local backup (last night 11:30 PM, kept 30 days),
   cloud copy (2 minutes ago, every 5 minutes), space left.
2. Choose where local backups go, the daily time, copy to a USB drive when
   plugged in, lock backups with a password, tell the owner if a backup fails.
3. **Back up now**, or **Restore** on a row of Recent backups (each shows
   "Opens fine"), or **Restore from a file**.
4. Restore asks to confirm, backs up right now first, pauses every device for
   about a minute, then everything reloads.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Backups (set-backups)
  participant API as POST /api/v1/backups/:backupId/restore
  participant SVC as backups.service (lib/backup)
  participant DB as SQLite (Prisma)
  participant FS as Backup folder and cloud storage
  participant RT as Socket.IO
  participant O as Every device
  P->>UI: Restore yesterday 11:30 PM, confirm
  UI->>API: restoreBodySchema (password if locked)
  API->>SVC: restore(staff, backupId, body)
  SVC->>FS: Check the backup opens and its schema version
  alt Backup does not open, or is from a newer app version
    SVC-->>UI: 409 backup.unusable
  end
  SVC->>DB: Make a backup of right now (SQLite online backup API)
  SVC-)RT: system.maintenance (pause, about a minute)
  RT-)O: Devices show Paused and keep their own changes waiting
  SVC->>DB: Close, replace the file, run prisma migrate deploy, reopen
  SVC->>DB: AuditLog (restore, who, which backup), Notification
  SVC-)RT: system.restored
  RT-)O: Every device sends its outbox and reloads all data (decision 128)
  SVC-->>UI: 200 IBackupRow
```

## API

| Method | Path                         | Permission                            | Body                                            | Answer           |
| ------ | ---------------------------- | ------------------------------------- | ----------------------------------------------- | ---------------- |
| GET    | `/backups`                   | `settings.manage`                     | none                                            | `IBackupStatus`  |
| POST   | `/backups`                   | `settings.manage`                     | none (back up now)                              | `201 IBackupRow` |
| POST   | `/backups/:backupId/restore` | owner only, with the owner's password | `restoreBodySchema`                             | `IBackupRow`     |
| POST   | `/backups/restore-file`      | owner only, with the owner's password | backup file (multipart) and `restoreBodySchema` | `IBackupRow`     |
| PUT    | `/settings/backups`          | `settings.manage`                     | `{ value, version }`                            | `ISetting`       |

```ts
settingSchemas['backups'] = z.object({
  localFolder: z.string().max(200), // a folder under BACKUP_BASE_DIR only (checked on the server)
  dailyTime: z.string().regex(/^\d{2}:\d{2}$/), // branch local time
  keepDays: z.number().int().min(7).max(365),
  copyToUsb: z.boolean(),
  passwordLock: z.boolean(),
  notifyOnFailure: z.boolean(),
  cloud: z.object({
    enabled: z.boolean(),
    provider: z.string(),
    everyMinutes: z.number().int().min(1).max(60),
  }),
});
restoreBodySchema = z.object({
  confirm: z.literal(true),
  ownerPassword: z.string().min(1).max(200), // the owner types it again
  backupPassword: z.string().optional(), // for a locked backup
});
```

## Data

| Table                        | Reads or writes   | What changes                |
| ---------------------------- | ----------------- | --------------------------- |
| Setting                      | writes            | `backups`                   |
| Notification                 | writes            | Backup failed, restore done |
| AuditLog                     | writes            | Back up now, restore        |
| The database file and photos | read and replaced | The backup itself           |

## Live events

| Event                        | Sent when                       | Screens that update             |
| ---------------------------- | ------------------------------- | ------------------------------- |
| `system.maintenance` (new)   | A restore or update is starting | Every device pauses             |
| `system.restored` (new)      | The restore is done             | Every device reloads            |
| `notification.created` (new) | A backup fails                  | Owner phone, notifications list |

## Permissions

`settings.manage` for the backup settings and Back up now. **Restoring is owner
only** and needs the owner's password typed again (`restoreBodySchema.ownerPassword`
checks it), because a restored file replaces every role and password: a
manager with `settings.manage` must not be able to make themselves owner by
restoring an edited backup.

## Rules and edge cases

- **Consistent copy:** use SQLite's online backup (through better-sqlite3)
  in the server process, which copies in small steps; never copy the file
  while it is being written (WAL).
- **The check runs in its own worker:** each backup spawns a worker thread to
  open and check the copy, and ends it when the check is done (decision 129),
  so a several-GB check never freezes billing. Compression runs in a worker
  too ([Heavy jobs](everyday-heavy-jobs.md)).
- **Photos and logos** go with the backup.
- **The server's certificate, its key and `server.id` go with every backup**
  (decision 152), encrypted with the rest, so a restore on a new computer keeps
  every phone and counter paired. The tunnel token, the box key and the other
  secrets in `secrets.json` do not: a new computer gets its own from the Savora
  cloud (decision 166).
- **Cloud copies go to the Savora cloud** (decision 149), encrypted on the main
  computer before they leave, so the cloud stores files it can't read. The key
  is made at installation and kept in the data folder (see open questions for
  how the owner keeps a copy).
- **Every update takes a snapshot first** (decision 159), locally and to the
  cloud; the last 3 update snapshots are kept besides the daily backups.
- **Restore on a new install:** the installer offers the latest cloud backup for
  the shop (decision 166), and the restore runs before the server opens to
  devices.
- **Backup password:** the backup is encrypted with it; without it a locked
  backup can't be restored (the screen says to keep it safe).
- **Restore after the event log moved back:** devices get `system.restored`
  and reload, as on any reconnect (decision 128).
- **Unsent phone changes** made before the restore are sent after it; the
  server treats them as new (their ids may not exist any more, and are
  refused with a plain message if so).
- **The backup folder** is always under `BACKUP_BASE_DIR` (a setting in
  `.env`); the server refuses any other path, so nobody can make it write
  elsewhere on the mini PC.
- **Cloud credentials** live in `.env`, never in the database or a backup.

## Done when

- [ ] A backup made while bills are being saved opens and holds every
      committed bill.
- [ ] Old daily backups beyond the keep days are removed.
- [ ] A failed backup notifies the owner.
- [ ] Restore makes a backup of now first, then swaps, and devices reload.
- [ ] A backup from a newer app version is refused.
- [ ] A locked backup needs its password.
- [ ] A manager (not owner) gets 403 on both restore routes; the owner needs
      their password.
- [ ] A local folder outside `BACKUP_BASE_DIR` (or with `..`) is refused.

## Open questions

- **Cloud storage:** answered in part by decision 149: cloud copies go to the
  Savora cloud. Where the cloud keeps them (Cloudflare R2, Backblaze, or
  another) is open in [Savora cloud](everyday-savora-cloud.md).
- **The backup key:** if the main computer is lost, the cloud backups open
  only with the key. Show the owner a recovery code once at the end of setup,
  or keep a copy of the key in the Savora cloud locked with the owner's
  password?
- **Restore from a file:** allowed for any `.db` file, or only Savora backups
  with a check?
- **Who can restore:** owner only (this spec), or managers too?
