# Staff and kitchen rules, module switches, theme and colours

| Key        | Value                                                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Settings (feature plan, Module 7, items 8 and 11)                                                                                                             |
| Build plan | 1.7 (storage), W1 and W8 (screens)                                                                                                                            |
| Screens    | Staff, kitchen and look `set-rules`, theme and colours `set-theme`, module switches in `set-numbering` ("Numbering and features"), phone rules `set-ph-rules` |
| Depends on | [Business and tax settings](settings-business-tax-numbering.md) (setting storage), `packages/tokens`                                                          |
| Status     | Not built                                                                                                                                                     |

## What it does

One place for the rules other features read: staff rules (mark late after N
minutes, overtime pay rate, salary for one day, selfie at check-in, overtime
needs a manager's OK), kitchen rules (late after N minutes, ask before marking
ready, sound for a new order), module switches (turn optional modules on or
off), and the look: light, dark or match the device, screen language, food
photos on billing, bigger counter text, and one theme colour from which every
accent shade is worked out.

## User flow

```mermaid
flowchart TD
  s1[["Settings, Staff, kitchen and look (set-rules)"]] --> a1["Change a rule with its stepper, switch or choice"]
  a1 --> a2["Save changes"]
  a2 --> a3["App: Saves each changed key, tells every device"]
  a3 --> e1(["Attendance, payroll, kitchen and screens use the new rule"])
  s2[["Theme and colours (set-theme)"]] --> b1["Pick a preset or type a colour code"]
  b1 --> b2["App: Works out the shades for light and dark, shows contrast checks and a preview"]
  b2 --> d1{"White text readable on this colour? (4.5 to 1)"}
  d1 -->|No| w1["App: Buttons use dark text, suggests a deeper shade"]
  d1 -->|Yes| b3["Save"]
  w1 --> b3
  b3 --> e2(["Every device repaints, unless it has its own look set"])
  s3[["Numbering and features (set-numbering)"]] --> c1["Switch an optional module off"]
  c1 --> d2{"Module has open work? (open bills, a draft payroll)"}
  d2 -->|Yes| w2["App: Warns, and hides it only after the open work is done"]
  d2 -->|No| c2["App: Hides its screens on every device"]
```

1. Settings, **Staff, kitchen and look**: three cards (staff rules, kitchen,
   look and language). **Save changes**.
2. Settings, **Theme and colours**: pick a preset or type a colour; the
   shades for light and dark show with contrast checks and a preview of the
   counter and the phone. **Reset to clean** goes back to the default.
3. **Numbering and features**: switch optional modules on or off.
4. Each device can override the look for itself (light or dark, bigger text).

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Theme and colours (set-theme)
  participant TOK as packages/tokens (shade maker)
  participant API as PUT /api/v1/settings/theme
  participant SVC as settings.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Every device
  P->>UI: Picks a colour
  UI->>TOK: makeThemeShades(colour)
  TOK-->>UI: Light and dark shades, contrast ratios
  P->>UI: Save
  UI->>API: value (mode, colour), version
  API->>SVC: saveSetting(staff, 'theme', body)
  SVC->>DB: Transaction: Setting theme, AuditLog, Event
  SVC-->>UI: 200 ISetting
  SVC-)RT: After commit: setting.changed
  RT-)O: Each device runs makeThemeShades and repaints
```

Staff, kitchen and module settings save the same way under their own keys.

## API

Uses `PUT /settings/:key` with these keys (schemas in `packages/shared`):

```ts
settingSchemas['staff.rules'] = z.object({
  lateAfterMinutes: z.number().int().min(0).max(120), // prototype default 10
  overtimeRate: z.enum(['1', '1.5', '2']), // times the normal hourly pay
  selfieAtCheckIn: z.boolean(),
  overtimeNeedsApproval: z.boolean(),
});
settingSchemas['payroll.dayBasis'] = z.enum(['fixed30', 'calendar']);
settingSchemas['kitchen.rules'] = z.object({
  lateMinutes: z.number().int().min(1).max(120), // default: open question (15 or 20)
  askBeforeReady: z.boolean(),
  soundForNewOrder: z.boolean(),
});
settingSchemas['theme'] = z.object({
  mode: z.enum(['light', 'dark', 'system']),
  colour: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .nullable(), // null = the clean default
  screenLanguage: languageSchema,
  foodPhotosOnBilling: z.boolean(),
  biggerCounterText: z.boolean(),
});
settingSchemas['modules'] = z.object({
  inventory: z.boolean(),
  staff: z.boolean(),
  expenses: z.boolean(),
  customers: z.boolean(), // points and WhatsApp bills
});
```

Per-device look overrides are kept on the device (local storage), not on the
server.

## Data

| Table                       | Reads or writes | What changes   |
| --------------------------- | --------------- | -------------- |
| Setting                     | writes          | The keys above |
| AuditLog, Event, SyncOutbox | writes          | One each       |

## Live events

| Event             | Sent when             | Screens that update               |
| ----------------- | --------------------- | --------------------------------- |
| `setting.changed` | Any of these is saved | Every device (rules, menus, look) |

## Permissions

`settings.manage`.

## Rules and edge cases

- **Shades are worked out by one shared function** in `packages/tokens`, so
  the web and phone apps make the same colours. Meaning colours (veg and
  non-veg marks, late, low stock, paid, errors) never change with the theme.
- **Contrast:** if white text on the theme colour is under 4.5 to 1, buttons
  use dark text (the prototype's rule).
- **Rules apply from the next action:** a new late time applies to the next
  late check; a new overtime rate to the next payroll draft.
- **Module switches hide, never delete.**

## Done when

- [ ] Each key's schema refuses wrong values.
- [ ] `makeThemeShades` gives the same shades on web and phone, and passes the
      4.5 to 1 check or switches to dark text.
- [ ] Turning a module off hides its menu and refuses its routes (403
      `module.off`).
- [ ] `setting.changed` repaints another device.

## Open questions

- **Which modules can be switched off?** The plan says "turn optional modules
  on or off" without a list. This spec's list (inventory, staff, expenses,
  customers) is a proposal.
- **Kitchen late time default:** 15 (prototype) or 20 (plan and BUILD-NOTES).
- **Screen languages:** the prototype offers English and Tamil; the plan says
  9 languages. Which ship in V1?
