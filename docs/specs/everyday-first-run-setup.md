# First-run setup

| Key        | Value                                                                                                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Everyday screens (feature plan, item 2)                                                                                                                                                                                            |
| Build plan | 1.7 `feature/settings-and-setup` (endpoints), W1 (screens)                                                                                                                                                                         |
| Screens    | First-run setup `common-setup`                                                                                                                                                                                                     |
| Depends on | [Business and tax settings](settings-business-tax-numbering.md), [Printing](everyday-printing.md), [Service style](settings-service-style.md), [Staff profiles](staff-profiles-and-roles.md), [Menu import](menu-import-export.md) |
| Status     | Not built                                                                                                                                                                                                                          |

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
  UI->>API: GET /setup/status
  API-->>UI: done false, steps saved so far
  P->>UI: Fills step 1, Next
  UI->>API: PUT /setup/steps/restaurant (body)
  API->>SVC: saveSetupStep(step, body)
  alt Setup already finished
    SVC-->>UI: 409 setup.done
  end
  SVC->>DB: Transaction: Business, Branch (and Setting, TaxRate, Printer, Staff, Role, menu rows by step), AuditLog
  SVC-->>UI: 200 ISetupStatus
  P->>UI: Ready
  UI->>API: POST /setup/finish
  API->>SVC: finishSetup()
  SVC->>DB: Check business, owner and tax exist, mark setup done (Setting setup.done)
  SVC-->>UI: 200, then the sign in screen
```

## API

| Method | Path                   | Permission                               | Body              | Answer            |
| ------ | ---------------------- | ---------------------------------------- | ----------------- | ----------------- |
| GET    | `/setup/status`        | none (only before setup is done)         | none              | `ISetupStatus`    |
| PUT    | `/setup/steps/:step`   | none before the owner exists, then owner | the step's schema | `ISetupStatus`    |
| GET    | `/setup/printers/scan` | same                                     | none              | `IFoundPrinter[]` |
| POST   | `/setup/finish`        | same                                     | none              | `ISetupStatus`    |

Steps: `restaurant`, `tax`, `printers`, `people` (owner, staff, service
style), `menu`. Each step's schema reuses the matching settings schema.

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

Open only while setup is not done and only from the main computer (or the
local network); once the owner account exists, the remaining steps need the
owner's sign in. After `setup.done`, every setup route answers 409.

## Rules and edge cases

- **Saves as you go:** closing the browser keeps finished steps.
- **The setup routes close for good** once finished, so nobody on the Wi-Fi
  can run setup again over a working restaurant.
- **Default roles** (owner, manager, cashier, captain, cook, helper) are made
  in step 4 with their default permissions.
- **Composition scheme** bills show no GST (bill of supply).

## Done when

- [ ] Setup routes work only before setup is done, and 409 after.
- [ ] Each step saves and can be revisited.
- [ ] Finish refuses until business, tax and owner exist.
- [ ] The printer scan lists USB and network printers it can reach.
- [ ] The sample menu loads a working menu.

## Open questions

- **Composition scheme** is in the prototype but not in the plan's tax setup.
  Add it as a tax mode?
- **Who may run setup before the owner exists:** anyone on the main computer's
  screen, or also from the Wi-Fi?
