# Business details, tax setup and numbering

| Key        | Value                                                                                                                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Settings (feature plan, Module 7, items 1, 7 and 9)                                                                                                                                         |
| Build plan | 1.7 `feature/settings-and-setup`, 1.6 (numbering helper), W1 (screens)                                                                                                                      |
| Screens    | Business and tax `set-business`, numbering and features `set-numbering`, phone settings `set-ph-list`                                                                                       |
| Depends on | [Sign in](everyday-sign-in.md); used by billing, printing and reports                                                                                                                       |
| Status     | Built so far: the numbering helper (1.6), the settings store (1.7a), and business, branch and GST rate routes with the numbering preview (1.7b). Not built: the logo upload and the screens |

## What it does

The owner sets what prints on every bill and GST report (restaurant name,
logo, address, state, phone, email for reports, GSTIN, FSSAI number), the GST
rates and whether prices include tax and round off, and how bill and KOT
numbers look and when they start again.

This spec also sets out how every setting is stored and saved, which the
other settings specs reuse.

## User flow

```mermaid
flowchart TD
  s1[["Settings, Business and tax (set-business)"]] --> a1["Change name, logo, address, GSTIN, FSSAI, tax rates, price mode, round-off"]
  a1 --> d1{"Valid? (GSTIN 15 characters, FSSAI 14 digits)"}
  d1 -->|No| e1["App: Shows the field and why"]
  e1 --> a1
  d1 -->|Yes| a2["Save changes (bar at the bottom)"]
  a2 --> d2{"Someone else saved since you opened it?"}
  d2 -->|Yes| e2["App: Shows their change, asks to reload"]
  d2 -->|No| a3["App: Saves and tells every device"]
  a3 --> a4(["New bills use it; old bills keep their own values"])
  s2[["Numbering (set-numbering)"]] --> b1["Prefix, year in the number, length, restart rule for bills and KOTs"]
  b1 --> b2["App: Shows the next bill number, like MN/26-27/18343"]
  b2 --> d3{"Bills restart daily?"}
  d3 -->|Asked| e3["App: Not offered: GST bill numbers can't repeat in a financial year"]
  d3 -->|No| a2
```

1. Settings, **Business and tax**: business details card, tax setup card
   (rates with their names, prices include or exclude tax, round-off).
2. Settings, **Numbering and features**: bills (starts with, year in the
   number, length, start again each 1 April or never) and KOTs (starts with,
   start again every day, each shift or never), with the next number shown.
3. **Save changes** in the bar at the bottom; **Discard** throws changes away.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Business and tax (set-business)
  participant API as PUT /api/v1/settings/:key
  participant SVC as settings.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Every device
  UI->>API: GET /settings (all keys with their versions)
  P->>UI: Round-off to nearest rupee, Save changes
  UI->>API: PUT /settings/tax.setup (value, version)
  API->>SVC: saveSetting(staff, key, body)
  SVC->>SVC: Parse value with settingSchemas[key] from packages/shared
  alt Value does not fit the schema
    SVC-->>UI: 400 validation.failed
  else Version is old (someone saved since)
    SVC-->>UI: 409 setting.changed_elsewhere with the new value
  end
  SVC->>DB: Transaction: one Setting row per key and branch (business default when branchId is empty), AuditLog (before and after), Event
  SVC-->>UI: 200 ISetting
  SVC-)RT: After commit: setting.changed (key, value)
  RT-)O: Each device applies it at once
```

Business details save to the `Business` and `Branch` tables through
`PUT /business` and `PUT /branches/:branchId` the same way.

## API

| Method | Path                  | Permission        | Body                                                                                                   | Answer                                                                                     |
| ------ | --------------------- | ----------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| GET    | `/settings`           | signed in         | none                                                                                                   | `ISettings`, as the person may see them (see Permissions)                                  |
| PUT    | `/settings/:key`      | `settings.manage` | `{ value, version }` (the version the screen showed; 0 for the first save). Saves the branch's own row | `ISetting`, or 409 `setting.changed_elsewhere` with the current setting in `error.details` |
| GET    | `/business`           | signed in         | none                                                                                                   | `IBusiness`                                                                                |
| PUT    | `/business`           | `settings.manage` | `saveBusinessBodySchema`                                                                               | `IBusiness`                                                                                |
| PUT    | `/branches/:branchId` | `settings.manage` | `saveBranchBodySchema`                                                                                 | `IBranch`                                                                                  |
| POST   | `/business/logo`      | `settings.manage` | image (multipart), not built yet (decision 47)                                                         | `{ logoUrl }`                                                                              |
| GET    | `/tax-rates`          | signed in         | none                                                                                                   | `ITaxRate[]`                                                                               |
| PUT    | `/tax-rates`          | `settings.manage` | `saveTaxRatesBodySchema`                                                                               | `ITaxRate[]`                                                                               |
| GET    | `/numbering/preview`  | `settings.manage` | none                                                                                                   | `{ nextBillNo, nextKotNo }`                                                                |

```ts
// packages/shared: one Zod schema per setting key, so server and screens agree
settingSchemas = {
  'tax.setup': z.object({
    gstScheme: z.enum(['regular', 'composition', 'none']),
    priceMode: z.enum(['inclusive', 'exclusive']),
    roundOff: z.enum(['none', 'nearest_rupee']),
  }),
  // bill.prefix, yearPart and digits must pass isBillNumberFormatAllowed (packages/shared):
  // the widest number must stay within 16 characters (GST Rule 46)
  numbering: z.object({
    bill: z.object({
      prefix: z.string().max(4),
      yearPart: z.enum(['financial_year', 'date', 'none']),
      digits: z.number().int().min(4).max(6),
      restart: z.enum(['financial_year', 'never']),
    }),
    kot: z.object({
      prefix: z.string().max(4),
      restart: z.enum(['day', 'shift', 'never']),
    }),
  }),
  // other keys are in their own specs: service.style, staff.rules, kitchen.rules,
  // theme, modules, bill.design, payslip.design, discount.limits, customer.points,
  // payroll.dayBasis, backups
};

saveBusinessBodySchema = z.object({
  name: z.string().trim().min(1).max(80),
  nameOnBills: z.string().max(80).optional(),
  gstin: z
    .string()
    .regex(/^[0-9A-Z]{15}$/)
    .optional(),
});
saveBranchBodySchema = z.object({
  address: z.string().max(300),
  city: z.string().max(60),
  state: z.string().max(40),
  pinCode: z.string().regex(/^\d{6}$/),
  phone: z.string(),
  email: z.email().optional(),
  fssaiNo: z
    .string()
    .regex(/^\d{14}$/)
    .optional(),
  upiId: z.string().max(60).optional(),
});
saveTaxRatesBodySchema = z.object({
  rates: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().min(1).max(40),
      rateBp: z.number().int().min(0).max(2800),
    }),
  ),
});
```

## Data

| Table                       | Reads or writes | What changes                                                  |
| --------------------------- | --------------- | ------------------------------------------------------------- |
| Business, Branch            | writes          | Details that print on bills                                   |
| TaxRate                     | writes          | GST rates (a rate used by items can't be removed)             |
| Setting                     | writes          | One row per key (business default, or per branch)             |
| NumberSequence              | reads           | Next numbers for the preview (only `lib/numbering` writes it) |
| AuditLog, Event, SyncOutbox | writes          | One each                                                      |

## Live events

| Event             | Sent when            | Screens that update   |
| ----------------- | -------------------- | --------------------- |
| `setting.changed` | Any setting is saved | Every device, at once |

## Permissions

`settings.manage` (owner, manager). Everyone signed in can read settings
their screens need, and only those parts (security review, 29 Dec 2026):

- `discount.limits`: in full only with `role.manage` (the owner). Anyone else
  gets only their own role's limit (`{ <their roleId>: limit }`, or `{}`).
- `network.localUrl`, `network.tunnelUrl`: only with `settings.manage` or
  `device.manage`. Anyone else gets the default (`''`) with `hidden: true`.
- The `setting.changed` event for these keys (`LIMITED_SETTING_KEYS`) carries
  the key and version but no value, so a screen reads `GET /settings` again;
  the saved event row holds no value either. The audit row keeps the value.

## Rules and edge cases

- **One setting row per key** for the business default: SQLite lets two empty
  `branchId` rows through the unique rule, so the service checks it
  (decisions.md, database 5).
- **Branch value wins** over the business default for the same key.
- **Old bills never change:** bills saved their totals and the business
  details are read at print time from the bill's own snapshot fields where it
  matters (GSTIN on the bill).
- **Bill numbers never restart daily** (GST); KOT numbers may.
- **Changing the numbering format** applies to the next number; the counter is
  not reset unless the restart rule says so.

## Done when

- [x] Every setting key has a shared schema; a wrong value gives 400.
- [x] A person without `role.manage` sees only their own role's discount
      limit; without `settings.manage` or `device.manage`, the network
      addresses are hidden; their `setting.changed` carries no value.
- [ ] Two business-default rows for one key can't be created (no route writes one until branches exist, decision 30).
- [x] An old version gives 409 with the current value.
- [ ] A tax rate used by an item can't be removed (waits for the menu, decisions 37 and 47).
- [x] The numbering preview shows the next bill and KOT numbers.
- [x] `setting.changed` reaches other devices.

## Open questions

- **GSTIN snapshot on the bill:** if the GSTIN changes, reprints of old bills
  should show the old GSTIN. Add `gstin` to the Bill row?
- **UPI id** for the QR code is not in the data model; this spec puts it on
  Branch.
