# First-run setup

| Key        | Value                                                                                                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Everyday screens (feature plan, item 2)                                                                                                                                                                                            |
| Build plan | 1.7 `feature/settings-and-setup` (endpoints), W1 (screens)                                                                                                                                                                         |
| Screens    | First-run setup `common-setup`                                                                                                                                                                                                     |
| Depends on | [Business and tax settings](settings-business-tax-numbering.md), [Printing](everyday-printing.md), [Service style](settings-service-style.md), [Staff profiles](staff-profiles-and-roles.md), [Menu import](menu-import-export.md) |
| Status     | Built so far: setup code, status, the restaurant, tax and people steps, and finish (1.7c). Not built: the printers and menu steps and the screens (they wait for printing, the menu and W1)                                        |

## What it does

The first time the main computer starts, a step-by-step setup gets the
restaurant ready to bill: its details, tax and bills, the printers found on
the computer and Wi-Fi, the service style, the owner and the staff who use
the counter, and a menu from a template, an Excel sheet or a sample menu.
Answers save as you go, so it can be closed and finished later.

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
  d3 -->|Template| m1["Pick a template"]
  d3 -->|Excel| m2["Upload, check, import"]
  d3 -->|Sample| m3["Sample menu to try things"]
  m1 --> st6
  m2 --> st6
  m3 --> st6[["Step 6: Ready"]]
  st6 --> e1(["Sign in as the owner, approve phones, start billing"])
```

1. **Your restaurant:** name, phone, address, PIN code, GSTIN (optional),
   FSSAI number.
2. **Tax and bills:** registered for GST (5% on food), composition scheme, or
   not registered; bill paper 80 mm or 58 mm.
3. **Printers:** the printers found, each with **Test print**; **Search
   again**; or skip.
4. **Owner and staff:** the owner's sign in, the service style, and the staff
   who use the counter with their PINs.
5. **Your menu:** template, Excel sheet or sample menu.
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
  Note over P,UI: The server printed a setup code on the main computer, the owner types it once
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
  SVC->>DB: Transaction: Business, Branch (and Setting, TaxRate, Printer, Staff, Role, menu rows by step), AuditLog
  SVC-->>UI: 200 ISetupStatus
  P->>UI: Ready
  UI->>API: POST /setup/finish
  API->>SVC: finishSetup()
  SVC->>DB: Check business, owner and tax exist, mark setup done (Business.setupDoneAt)
  SVC-->>UI: 200, then the sign in screen
```

## API

| Method | Path                   | Permission                          | Body              | Answer            |
| ------ | ---------------------- | ----------------------------------- | ----------------- | ----------------- |
| GET    | `/setup/status`        | none (only before setup is done)    | none              | `ISetupStatus`    |
| PUT    | `/setup/steps/:step`   | setup code (header `x-setup-code`)  | the step's schema | `ISetupStatus`    |
| GET    | `/setup/printers/scan` | not built yet (comes with printing) | none              | `IFoundPrinter[]` |
| POST   | `/setup/finish`        | setup code                          | none              | `ISetupStatus`    |

Steps: `restaurant`, `tax`, `people` (owner and staff; the service style comes
with its own feature) are built. `printers` and `menu` come with printing and
the menu. Each step's schema reuses the matching settings schema.

## Data

| Table                                    | Reads or writes | What changes                               |
| ---------------------------------------- | --------------- | ------------------------------------------ |
| Business, Branch, TaxRate, Setting       | writes          | Steps 1 and 2, service style               |
| Printer, Station                         | writes          | Step 3 (a Main kitchen station by default) |
| Staff, UserAccount, Role, RolePermission | writes          | Step 4 (default roles)                     |
| Category, MenuItem, ItemVariant          | writes          | Step 5                                     |
| AuditLog                                 | writes          | Each step                                  |

## Live events

None: no other device is paired yet.

## Permissions

Open only while setup is not done, and only with the **setup code** the server
prints on the main computer each time it starts (decision 56). After
`setup.done`, every setup route answers 409, even with the right code. The
status route is open to everyone and says only whether setup is finished and
which steps are saved.

## Rules and edge cases

- **Saves as you go:** closing the browser keeps finished steps.
- **The setup routes close for good** once finished, so nobody on the Wi-Fi
  can run setup again over a working restaurant.
- **Default roles** (owner, manager, cashier, captain, cook, helper) are made
  in step 4 with their default permissions.
- **Composition scheme** bills show no GST (bill of supply).

## Done when

- [x] Setup routes work only before setup is done, and 409 after.
- [x] Each step saves and can be revisited (restaurant, tax and people; the other two wait).
- [x] Finish refuses until business, tax and owner exist.
- [ ] The printer scan lists USB and network printers it can reach (waits for printing).
- [ ] The sample menu loads a working menu (waits for the menu).

## Open questions

- **Composition scheme:** answered. `tax.setup.gstScheme` has `regular`, `composition` and `none` (decision 33).
- **Who may run setup before the owner exists:** answered. Only a person with the setup code printed on the main computer (decision 56).
