# Notifications

| Key        | Value                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------- |
| Module     | Everyday screens (feature plan, item 5)                                                           |
| Build plan | Table from 1.1; list and routes in W1 (with the server part in 1.7 or 5.3, whichever comes first) |
| Screens    | Notifications `common-notif`, phone notifications `common-ph-notif`, bell in the header           |
| Depends on | [Live updates](everyday-live-updates.md)                                                          |
| Status     | Not built (the Notification table exists from 1.1)                                                |

## What it does

One list on computers and the owner's phone of things worth knowing: kitchen
(late order, food ready), stock (running low), system (printer offline, backup
failed, update ready) and staff (leave asked, opening cash different). Filter
by kind, unread marks, mark all read. Some notifications carry an action and
make up the owner's **Needs you** list.

## User flow

```mermaid
flowchart TD
  ev["App: Something happens (late KOT, low stock, printer offline, leave asked)"] --> n1["App: Saves a notification for a person or for everyone with the right role"]
  n1 --> n2["App: Bell count goes up on the right devices, a pop-up if on"]
  n2 --> s1[["Notifications (common-notif)"]]
  s1 --> f1["Filter: All, Unread, Kitchen, Stock, System, Staff"]
  f1 --> d1{"Tap a notification"}
  d1 --> a1["App: Marks it read on every device of that person"]
  a1 --> d2{"Has a link or action?"}
  d2 -->|Yes| a2["Opens the screen, or does the action (Approve)"]
  d2 -->|No| e1(["Done"])
  a2 --> e1
  s1 --> m1["Mark all read"]
  m1 --> e1
```

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant SVC as Any service (inside its transaction)
  participant NOT as lib/notify
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant UI as Notifications and bell (common-notif)
  participant API as /api/v1/notifications
  SVC->>NOT: notify(tx, branchId, staffId or role permission, kind, title, body, link)
  NOT->>DB: Notification row
  NOT->>DB: Event notification.created
  NOT-)RT: After commit: notification.created
  RT-)UI: Bell count and list update (only for the right people)
  UI->>API: POST /notifications/:id/read
  API->>DB: readAt
  API-)RT: notification.read
  RT-)UI: The mark clears on the person's other devices
```

## API

| Method | Path                                   | Permission | Body | Answer              |
| ------ | -------------------------------------- | ---------- | ---- | ------------------- |
| GET    | `/notifications?kind=&unread=&cursor=` | signed in  | none | `INotificationPage` |
| POST   | `/notifications/:id/read`              | signed in  | none | `204`               |
| POST   | `/notifications/read-all`              | signed in  | none | `204`               |

```ts
interface INotification {
  id: string;
  kind: TNotificationKind; // kitchen, stock, system, staff
  title: string;
  body: string;
  link: string | null; // a screen id and record, like f-tables?table=T4
  actions: { label: string; action: string }[]; // for Needs you
  readAt: string | null;
  createdAt: string;
}
```

## Data

| Table        | Reads or writes | What changes                                |
| ------------ | --------------- | ------------------------------------------- |
| Notification | writes          | Created by services, `readAt`               |
| Event        | writes          | `notification.created`, `notification.read` |

## Live events

| Event                        | Sent when               | Screens that update             |
| ---------------------------- | ----------------------- | ------------------------------- |
| `notification.created` (new) | A notification is saved | Bell, list, owner Needs you     |
| `notification.read` (new)    | It is read              | The same person's other devices |

## Permissions

Each person sees notifications for them, plus those for everyone whose role
has the permission the notification names (for example `inventory.view` for
low stock).

## Rules and edge cases

- **Who sees it:** `staffId` set means that person; empty means everyone with
  the named permission in the branch (the data model's "everyone with the
  right role").
- **Read is per person:** for a notification to everyone, the data model's
  single `readAt` can't hold who read it (see the open question).
- **Choose what you get told about:** a per-person setting turns kinds off.
- **Old notifications** older than 30 days are hidden from the list.

## Done when

- [ ] A notification reaches only the right people.
- [ ] Reading on one device clears it on that person's other devices.
- [ ] Filters and unread counts are right.
- [ ] Mark all read clears the person's unread.

## Open questions

- **Read marks for "everyone" notifications:** `Notification.readAt` is one
  value. Add a `NotificationRead` table (notification, staff, readAt), or treat
  one person reading it as read for all?
- **The permission a role notification is for** needs a column
  (`permission`), which the data model does not have.
