# Service style

| Key        | Value                                                                             |
| ---------- | --------------------------------------------------------------------------------- |
| Module     | Settings (feature plan, Module 7, item 2)                                         |
| Build plan | 4.1e `feature/service-style`, W1 (screen)                                         |
| Screens    | Service style `f-service`                                                         |
| Depends on | [Business and tax settings](settings-business-tax-numbering.md) (setting storage) |
| Status     | Server built (4.1e); the screen comes with W1                                     |

## What it does

The same app fits table restaurants, counters, or both. The owner picks table
service (captains take orders on phones), counter and token, or both, plus
the token options. Screens a style does not need are hidden on every device,
never deleted.

## User flow

Starts from BUILD-NOTES "Flow: Service style".

```mermaid
flowchart TD
  n0[["Settings, service style (f-service)"]]
  n1{"Which style?"}
  n0 --> n1
  n2["App: Tables, floor plan and captain phones on. Token screen off."]
  n1 -->|Table service| n2
  n3["App: Tables and captains off. Tokens and token screen on. Pay first."]
  n1 -->|Counter and token| n3
  n4["App: Everything on"]
  n1 -->|Both| n4
  t1["Set token options: first number, restart daily, token screen on, pay first, ask for guests"]
  n3 --> t1
  n4 --> t1
  d1{"Turning tables off while tables have open bills?"}
  n2 --> s1
  t1 --> d1
  d1 -->|Yes| w1["App: Refuses, lists the open table bills to close first"]
  d1 -->|No| s1["Save"]
  w1 --> n0
  n5(["Menus and New bill choices change on every device"])
  s1 --> n5
```

1. Settings, **Service style**: three style cards, then a table comparing what
   each style turns on, then the Tokens and Tables details.
2. Pick a style. For counter and token or both, set the token options.
3. **Save changes**. Menus, the New bill choices, the bottom bar on phones
   and the captain app change on every device at once.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Service style (f-service)
  participant API as PUT /api/v1/settings/service.style
  participant SVC as settings.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Every device (menus, New bill, captain phones, token screen)
  P->>UI: Counter and token, first token 1, restart daily, pay first, Save
  UI->>API: value, version
  API->>SVC: saveSetting(staff, 'service.style', body)
  SVC->>DB: Read open and held table bills when tables would turn off
  alt Open table bills exist
    SVC-->>UI: 409 service_style.open_tables with the list
  end
  opt Restart daily was switched
    SVC->>DB: Set the other token NumberSequence to today's highest token
  end
  SVC->>DB: Transaction: Setting service.style, AuditLog, Event
  SVC-->>UI: 200 ISetting
  SVC-)RT: After commit: setting.changed
  RT-)O: Hide or show Tables, Token screen, Captain, the New bill choices
```

## API

Uses `PUT /settings/service.style` (see
[Business and tax settings](settings-business-tax-numbering.md)); everyone
signed in reads it with `GET /settings`. First-run setup can send it as
`serviceStyle` with the people step. Until it is saved it is Both, first
number 1, restart daily, screen on, pay first, no guest count.

```ts
settingSchemas['service.style'] = z.object({
  style: z.enum(['table', 'counter_token', 'both']),
  tokens: z.object({
    firstNumber: z.number().int().min(1).max(9999),
    restartDaily: z.boolean(),
    screenOn: z.boolean(),
    payFirst: z.boolean(),
    askGuests: z.boolean(),
  }),
});
```

## Data

| Table                       | Reads or writes | What changes                                                |
| --------------------------- | --------------- | ----------------------------------------------------------- |
| Setting                     | writes          | `service.style`                                             |
| NumberSequence              | writes          | Set to today's highest token when restart daily is switched |
| Order                       | reads           | Open table bills                                            |
| AuditLog, Event, SyncOutbox | writes          | One each                                                    |

## Live events

| Event             | Sent when          | Screens that update                                              |
| ----------------- | ------------------ | ---------------------------------------------------------------- |
| `setting.changed` | The style is saved | Side menu, phone bottom bar, New bill, captain app, token screen |

## Permissions

`settings.manage` (owner).

## Rules and edge cases

- **What each style shows:**

  | Screen or choice        | Table | Counter and token | Both              |
  | ----------------------- | ----- | ----------------- | ----------------- |
  | Tables, floor plan      | on    | off               | on                |
  | Captain phones          | on    | off               | on                |
  | New bill: Table         | on    | off               | on                |
  | New bill: Token, Parcel | off   | on                | on                |
  | Token screen            | off   | on (if screen on) | on (if screen on) |
  | New bill: Delivery      | on    | on                | on                |

- **Hidden, not deleted:** tables, areas and old token bills stay in the
  database and come back when the style changes.
- **The server also checks the style:** creating a table order when tables are
  off gives 409 `service_style.not_allowed`, so an out-of-date screen can't
  get round it.
- **Held bills are open:** a held table bill also stops tables being turned
  off. Tokens can be turned off while token bills are open.
- **The style is checked only when a bill is opened,** so bills already open
  can still be changed and a resent one is answered.
- **Token options** change the next token; the numbers already given stay. The
  next token is one after the last, or the first number if that is higher.
  Switching restart daily continues from the highest token given today, or
  from the first number when none has been given yet.
- **Ask for guests:** a token bill then asks how many guests and saves them
  (optional; a parcel never asks). The server accepts the count either way.
- **Pay first and token screen** are saved now; payment, the kitchen and the
  token screen act on them.

## Done when

- [ ] Each style shows and hides exactly the screens in the table.
- [x] Turning tables off with open table bills gives 409 with the list.
- [x] A table order with tables off is refused by the server.
- [ ] `setting.changed` changes the menus on another device.

## Open questions

None. Delivery is in every style, and "Ask for guests" saves a guest count on
token bills (decision 190).
