# Phone and counter app updates

| Key        | Value                                                                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Settings (feature plan, Module 7, item 14); Everyday screens                                                                             |
| Build plan | 1.9 `feature/connection-check` (`minAppVersion` in `/hello`), M0 (update screen, EAS channels), M5 (rollout), 10.9 (counter app updater) |
| Screens    | "Update the Savora app" (new, phone and counter), the update dot on About in settings                                                    |
| Depends on | [Connecting](everyday-connection.md), [Updater](everyday-updater.md), [Counter app](everyday-counter-app.md)                             |
| Status     | Not built                                                                                                                                |

## What it does

Phones and counter PCs keep up with the main computer by themselves (decisions
162 to 164). Small changes to the phone app arrive through Expo's over-the-air
updates, bigger ones through the Play Store, and the counter app's thin shell
through its own updater. The server says which is the oldest app version it
accepts and keeps one version back working, so on the night the main computer
updates, no phone or counter is locked out.

## User flow

```mermaid
flowchart TD
  a0[["App logo (splash)"]] --> a1["App: GET /hello: server version and the oldest app version it accepts"]
  a1 --> d1{"App older than minAppVersion?"}
  d1 -->|Yes| u1[["Update the Savora app: Play Store button (phone) or Update now (counter)"]]
  u1 --> u2{"Updated?"}
  u2 -->|No| u1
  u2 -->|Yes| a1
  d1 -->|No| d2{"App newer than the server?"}
  d2 -->|Yes| n1["App: Hides what the server can't do yet, by its feature list"]
  d2 -->|No| n2["App: Normal"]
  n1 --> o1
  n2 --> o1["App: In the background, checks for an over-the-air update on its channel"]
  o1 --> d3{"Update found?"}
  d3 -->|No| e1(["Carry on"])
  d3 -->|Yes| o2["App: Downloads it; applies at the next start, never in the middle of an order"]
  o2 --> d4{"Starts fine with it?"}
  d4 -->|Yes| e1
  d4 -->|No, crashes| o3["App: Goes back to the version it had (Expo's own rollback)"]
  o3 --> e1
```

1. While the logo shows, the app asks `/hello` and learns the server's version
   and the oldest app version it accepts.
2. An app older than that shows "Update the Savora app" with the Play Store
   button; nothing else opens until it is updated.
3. An app newer than the server hides the features the server doesn't have yet.
4. Over-the-air updates download in the background and apply at the next start.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant APP as Phone app
  participant SRV as Main computer
  participant EAS as Expo updates
  participant PS as Play Store
  APP->>SRV: GET /api/v1/hello
  SRV-->>APP: { serverId, version, minAppVersion, features[] }
  alt App older than minAppVersion
    APP->>PS: Opens the Savora page
  end
  APP->>EAS: Check the channel (trial or stable) for this runtime version
  EAS-->>APP: Update or none
  APP->>APP: Download, apply at the next start
```

## API

| Method | Path     | Permission                     | Body | Answer                                           |
| ------ | -------- | ------------------------------ | ---- | ------------------------------------------------ |
| GET    | `/hello` | none (no sign-in, no database) | none | `{ serverId, version, minAppVersion, features }` |

```ts
interface IHello {
  serverId: string;
  version: string; // 1.4.0
  minAppVersion: string; // from the release file (decision 162)
  features: string[]; // like ['customer_points', 'combos'], what this server can do
}
```

## Data

None in the database. `minAppVersion` and `features` are built into each server
release.

## Live events

`system.updated` makes every device reconnect and ask `/hello` again, so a phone
learns at once that the server moved on.

## Permissions

None: `/hello` is open by design (decision 136) and says only the server id, the
version and these two lists.

## Rules and edge cases

- **One version back.** The server's API keeps the fields and routes the
  previous app version uses for one release; they are removed a release later
  (like decision 160 for the database).
- **A newer phone than server** is normal: the Play Store can update a phone in
  the day and the main computer at night. The app reads `features` and hides
  what is missing, rather than failing.
- **Over-the-air updates** only carry JavaScript and pictures. Anything that
  changes native code (a new Expo module, a new permission) goes through the
  Play Store, and its runtime version changes so an over-the-air update never
  reaches a phone that can't run it.
- **Channels:** the phone app's update channel follows the shop's channel (trial
  or stable), told by the server in pairing; the Play Store's testing track is
  used for trial shops' native changes.
- **Never mid-order:** an over-the-air update applies only at the next cold
  start; an offline captain's outbox is kept across the update.
- **The counter app** updates its shell through Tauri's updater (its own signing
  key, decision 163), checked at start and after day close, never with a bill
  open on it; its screens come from the server.
- **No internet on a phone:** no update check; the app keeps working on the shop
  Wi-Fi as long as it is not older than `minAppVersion`.
- **iPhone:** not in V1; the same rules apply when it comes.

## Done when

- [ ] An app older than `minAppVersion` shows only the update screen.
- [ ] An app one version older than the server works fully.
- [ ] An app newer than the server hides features the server lacks.
- [ ] An over-the-air update applies at the next start and keeps the outbox.
- [ ] A broken over-the-air update rolls back on the phone.
- [ ] The counter app updates its shell only with no bill open.

## Open questions

- **Expo updates hosting:** Expo's own service (EAS Update) as planned, or our
  own updates server in the Savora cloud later?
- **Play Store distribution:** public listing, or a private listing for shops
  only?
