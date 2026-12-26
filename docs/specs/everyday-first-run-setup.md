# First-run setup

| Key        | Value                                                                                                                                                                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Everyday screens (feature plan, item 2)                                                                                                                                                                                                                                      |
| Build plan | 1.7 `feature/settings-and-setup` (endpoints), 1.11 `feature/setup-from-install`, W1 (screens)                                                                                                                                                                                |
| Screens    | First-run setup `common-setup`                                                                                                                                                                                                                                               |
| Depends on | [Business and tax settings](settings-business-tax-numbering.md), [Printing](everyday-printing.md), [Service style](settings-service-style.md), [Staff profiles](staff-profiles-and-roles.md), [Menu import](menu-import-export.md), [Installation](everyday-installation.md) |
| Status     | Built so far: setup code, status, the restaurant, tax and people steps, finish (1.7c), the menu step with the sample (2.6c), and the server side of setup from the install (1.11). Not built: the printers step and the screens (they wait for printing and W1)              |

## What it does

The first time the main computer starts, a step-by-step setup gets the
restaurant ready to bill: its details, tax and bills, the printers found on
the computer and Wi-Fi, the service style, the owner and the staff who use
the counter, and a menu from a template, an Excel sheet or a sample menu.
Answers save as you go, so it can be closed and finished later.

Setup starts where the install ends ([Installation](everyday-installation.md),
decisions 143 to 148): on a Windows PC the counter app opens on step 1 with the
setup code already filled in; on a box we supply, a screen attached to it shows
a QR, or the owner opens the setup link from the welcome email on the phone.
Nobody types an address or a code by hand unless they choose to.

## User flow

```mermaid
flowchart TD
  s0{"Business exists?"} -->|Yes| done0(["Normal sign in"])
  s0 -->|No| st1[["Setup step 1: Your restaurant"]]
  st1 --> st2[["Step 2: Tax and bills"]]
  st2 --> d1{"GST?"}
  d1 -->|Registered, 5% on food| t1["App: GST on every bill"]
  d1 -->|Composition scheme| t2["App: No GST on bills, bill of supply"]
  d1 -->|Not registered| t3["App: No GST at all"]
  t1 --> st3
  t2 --> st3
  t3 --> st3[["Step 3: Printers"]]
  st3 --> p1["App: Looks for USB and network printers"]
  p1 --> d2{"Found any?"}
  d2 -->|Yes| p2["Test print each one"]
  d2 -->|No or skip| p3["App: Add later; bills can go on WhatsApp"]
  p2 --> st4
  p3 --> st4[["Step 4: Owner and staff (and service style)"]]
  st4 --> o1["Owner username and password, staff names and PINs"]
  o1 --> st5[["Step 5: Your menu"]]
  st5 --> d3{"How?"}
  d3 -->|Start empty| m1["Add dishes later"]
  d3 -->|Excel| m2["Import after signing in"]
  d3 -->|Sample| m3["Sample menu to try things"]
  m1 --> st6
  m2 --> st6
  m3 --> st6[["Step 6: Ready"]]
  st6 --> d4{"A device sent with Finish?"}
  d4 -->|Yes, counter app or phone| a1["App: That device is paired and approved as the owner's"]
  d4 -->|No| e1
  a1 --> e1(["Sign in as the owner, approve phones, start billing"])
```

1. **Your restaurant:** name, phone, address, PIN code, GSTIN (optional),
   FSSAI number.
2. **Tax and bills:** registered for GST (5% on food), composition scheme, or
   not registered; bill paper 80 mm or 58 mm.
3. **Printers:** the printers found, each with **Test print**; **Search
   again**; or skip.
4. **Owner and staff:** the owner's sign in, the service style, and the staff
   who use the counter with their PINs.
5. **Your menu:** the sample menu, an Excel sheet, or start empty. Setup can
   finish without it. An Excel sheet is imported after signing in.
6. **Ready:** sign in and start.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as First-run setup (common-setup)
  participant API as /api/v1/setup
  participant SVC as setup.service
  participant DB as SQLite (Prisma)
  Note over P,UI: The counter app or box screen reads the code on the internal port, else the owner types the printed one
  opt On the server's own computer
    UI->>API: GET 127.0.0.1:3002 /setup/local-code, or /setup/qr
    API-->>UI: the setup code (and address, server id, fingerprint), 409 setup.done after setup
  end
  UI->>API: GET /setup/status
  API-->>UI: done false, steps saved so far
  P->>UI: Fills step 1, Next
  UI->>API: PUT /setup/steps/restaurant (body, header x-setup-code)
  API->>SVC: saveSetupStep(step, body)
  alt Setup already finished
    SVC-->>UI: 409 setup.done
  else Wrong or missing setup code
    API-->>UI: 403 setup.code_invalid
  end
  SVC->>DB: Transaction: Business, Branch and Main kitchen station (and Setting, TaxRate, Printer, Staff, Role, sample menu rows by step), AuditLog
  SVC-->>UI: 200 ISetupStatus
  P->>UI: Ready
  UI->>API: POST /setup/finish (optional device)
  API->>SVC: finishSetup(body)
  SVC->>DB: Transaction: check business, owner and tax exist, mark setup done (Business.setupDoneAt), add the approved Device, AuditLog, Event device.changed
  SVC-->>UI: 200 (with deviceToken for a device), then the sign in screen
```

## API

| Method | Path                   | Permission                          | Body                                            | Answer                                                                                   |
| ------ | ---------------------- | ----------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| GET    | `/setup/status`        | none (only before setup is done)    | none                                            | `ISetupStatus`                                                                           |
| GET    | `/setup/local-code`    | internal port only                  | none                                            | `ISetupLocalCode`                                                                        |
| GET    | `/setup/qr`            | internal port only                  | none                                            | `ISetupQr`                                                                               |
| PUT    | `/setup/steps/:step`   | setup code (header `x-setup-code`)  | the step's schema                               | `ISetupStatus`                                                                           |
| GET    | `/setup/printers/scan` | not built yet (comes with printing) | none                                            | `IFoundPrinter[]`                                                                        |
| POST   | `/setup/finish`        | setup code                          | optional `{ device: { name, platform, kind } }` | `ISetupStatus`, plus `deviceToken` when a device was sent: it is approved as the owner's |

Steps: `restaurant`, `tax`, `people` (owner and staff; the service style comes
with its own feature) and `menu` (`{ "template": "south_indian" }`, decision 174) are built. `printers` comes with printing. Finish needs the first three.
Saving `restaurant` also makes the branch's Main kitchen station (decision 175). Each step's schema reuses the matching settings schema.

## Data

| Table                                    | Reads or writes | What changes                               |
| ---------------------------------------- | --------------- | ------------------------------------------ |
| Business, Branch, TaxRate, Setting       | writes          | Steps 1 and 2, service style               |
| Printer, Station                         | writes          | Step 3 (a Main kitchen station by default) |
| Staff, UserAccount, Role, RolePermission | writes          | Step 4 (default roles)                     |
| Category, MenuItem, ItemVariant          | writes          | Step 5                                     |
| AuditLog                                 | writes          | Each step, finish and the paired device    |
| Device, Event                            | writes          | Finish, when a device is sent              |

## Live events

`device.changed` when Finish pairs a device. The steps send none.

## Permissions

Open only while setup is not done, and only with the **setup code** the server
prints on the main computer each time it starts (decision 56). After
`setup.done`, every setup route answers 409, even with the right code. The
status route is open to everyone and says only whether setup is finished and
which steps are saved.

## Rules and edge cases

- **Three ways in, one setup** (decisions 143 and 148). The counter app on the
  server's own PC reads the setup code from `GET /setup/local-code` on the
  internal port, which the tunnel and the shop network never reach (decision
  147). A box's screen shows `GET /setup/qr` as a QR (local address, server id,
  certificate fingerprint, setup code) for the Savora phone app to scan; it too
  is served on the internal port only, as it carries the code. With no
  screen, the email's setup link gives the phone the same details through the
  Savora cloud, with a one-time setup token the box registered there; the box
  accepts that token like the setup code, once, for 24 hours.
- **The device that finishes setup is paired.** Finishing setup from the phone
  app or the counter app pairs and approves that device as the owner's (kind
  `owner`, or `counter` for the counter app), because the person holding the
  setup code is the owner. Every other device pairs as usual ([Device
  pairing](everyday-device-pairing.md)). Its token is in that one answer only:
  if the answer is lost, the owner signs in with the password and pairs the
  device as usual (decision 181).
- **A finish request that isn't understood is refused** (400): an unknown key,
  or a body that isn't sent as JSON. Setup stays open.
- **The internal setup routes answer only to `127.0.0.1` or `localhost`** as
  the `Host`, so a web page open on that computer can't read the code by
  pointing its own name there (decision 181).
- **The setup QR disappears from the box's screen** as soon as setup is
  finished, and the screen then shows only the Savora logo and the local
  address.
- **Restoring instead of a fresh setup:** an install that restored a cloud
  backup (decision 166) has a business already, so setup is skipped and the
  owner signs in.
- **The sample menu** goes only into an empty menu. Saving the step again
  changes nothing. Changing the GST scheme afterwards moves its dishes between
  5% and 0%.
- **Saves as you go:** closing the browser keeps finished steps.
- **The setup routes close for good** once finished, so nobody on the Wi-Fi
  can run setup again over a working restaurant.
- **Default roles** (owner, manager, cashier, captain, cook, helper) are made
  in step 4 with their default permissions.
- **Composition scheme** bills show no GST (bill of supply).

## Done when

- [x] `/setup/local-code` and `/setup/qr` give the code on the internal port
      only, not to the shop network or the tunnel, and answer 409 after setup.
- [ ] The counter app on the server's PC opens setup with the code filled in
      (10.9).
- [ ] A phone scanning the box's QR, or opening the email's setup link,
      reaches step 1 without typing an address or code.
- [x] The device that finishes setup is paired and approved as the owner's.
- [x] Setup routes work only before setup is done, and 409 after.
- [x] Each step saves and can be revisited (restaurant, tax and people; the other two wait).
- [x] Finish refuses until business, tax and owner exist.
- [ ] The printer scan lists USB and network printers it can reach (waits for printing).
- [x] The sample menu loads a working menu.

## Open questions

- **Composition scheme:** answered. `tax.setup.gstScheme` has `regular`, `composition` and `none` (decision 33).
- **Who may run setup before the owner exists:** answered. Only a person with the setup code printed on the main computer (decision 56).
