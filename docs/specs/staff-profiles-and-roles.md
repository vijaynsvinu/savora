# Staff profiles, roles and permissions

| Key        | Value                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------- |
| Module     | Staff (feature plan, Module 5, items 1, 2 and 3)                                                |
| Build plan | 1.4 `feature/auth-schema-and-pin` (built: tables and sign in), 8.1 `feature/staff-profiles`, W6 |
| Screens    | Team `staff-team`, staff profile `staff-profile`, roles `staff-roles`                           |
| Depends on | [Sign in](everyday-sign-in.md)                                                                  |
| Status     | Tables and sign in built (PR #12); profiles and role editing not built                          |

## What it does

The owner keeps a profile for each staff member: contact details, photo,
role, ID proof (a photo and the last 4 digits of the Aadhaar number),
emergency contact, joining date, branch, PIN and salary history. Roles
(owner, manager, cashier, captain, cook, helper) are each allowed certain
actions by permission keys; the owner role can always do everything.

## User flow

```mermaid
flowchart TD
  s1[["Staff, Team (staff-team)"]] --> d0{"What now?"}
  d0 -->|Add staff or Open| p1[["Staff profile (staff-profile)"]]
  p1 --> p2["Details, role, staff ID, PIN, emergency contact, ID proof (last 4 digits), salary"]
  p2 --> d1{"Valid? (staff ID not taken, 4 Aadhaar digits only)"}
  d1 -->|No| p3["App: Shows the field and why"]
  p3 --> p2
  d1 -->|Yes| p4["Save changes"]
  p4 --> p5(["Team, PIN pad and kiosk lists update"])
  p1 --> x1["Deactivate"]
  x1 --> x2(["Can't sign in or check in, history kept"])
  d0 -->|Roles| r1[["Roles (staff-roles)"]]
  r1 --> r2{"Owner role?"}
  r2 -->|Yes| r3["App: Locked to everything"]
  r2 -->|No| r4["Switch permissions on or off, Save"]
  r4 --> r5(["People in the role get it at their next sign in"])
```

1. Staff, **Team**: four numbers (here today, came late, not in yet, on
   leave), filters (Kitchen, Front, Office; Here, Not in yet, Away) and the
   search icon. Each row shows role, branch, shift today and today's status.
2. **Add staff** or **Open**: details (phone, role, week off), check-in PIN
   (Reset PIN), emergency contact, ID proof, salary (with history and
   **Change salary**, see [Payroll](staff-payroll.md)), leave left this year.
3. **Deactivate** a person who has left (their history stays).
4. Staff, **Roles**: pick a role and switch each permission on or off,
   grouped (billing, kitchen, menu, stock, staff, reports, settings). The
   owner role is locked to everything. **New role** adds one.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Roles (staff-roles)
  participant API as PUT /api/v1/roles/:roleId
  participant SVC as staff.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Staff screens on other devices
  P->>UI: Cashier: switch on bill.discount, Save
  UI->>API: saveRoleBodySchema (name, permissions)
  API->>SVC: saveRole(staff, roleId, body)
  alt The owner role, or a permission key not in PERMISSIONS
    SVC-->>UI: 409 role.locked or 400 validation.failed
  end
  SVC->>DB: Transaction: Role, replace RolePermission rows, AuditLog (before and after), Event
  SVC-->>UI: 200 IRole
  SVC-)RT: After commit: staff.changed
  RT-)O: Roles and team lists update
  Note over SVC,O: People in the role get the new permissions at their next sign in (decisions.md, sign in 5)
```

Saving a profile (`POST` or `PUT /staff`) follows the same path; a new PIN is
hashed with scrypt and never returned.

## API

| Method | Path                         | Permission     | Body                  | Answer              |
| ------ | ---------------------------- | -------------- | --------------------- | ------------------- |
| GET    | `/staff?group=&status=&q=`   | `staff.view`   | none                  | `IStaffRow[]`       |
| GET    | `/staff/:staffId`            | `staff.view`   | none                  | `IStaffProfile`     |
| POST   | `/staff`                     | `staff.manage` | `saveStaffBodySchema` | `201 IStaffProfile` |
| PUT    | `/staff/:staffId`            | `staff.manage` | `saveStaffBodySchema` | `IStaffProfile`     |
| POST   | `/staff/:staffId/pin`        | `staff.manage` | `{ pin }`             | `204`               |
| POST   | `/staff/:staffId/deactivate` | `staff.manage` | none                  | `IStaffProfile`     |
| POST   | `/staff/:staffId/photo`      | `staff.manage` | image (multipart)     | `{ photoUrl }`      |
| POST   | `/staff/:staffId/id-proof`   | `staff.manage` | image (multipart)     | `204`               |
| GET    | `/roles`                     | `staff.view`   | none                  | `IRole[]`           |
| POST   | `/roles`                     | `role.manage`  | `saveRoleBodySchema`  | `201 IRole`         |
| PUT    | `/roles/:roleId`             | `role.manage`  | `saveRoleBodySchema`  | `IRole`             |

```ts
saveStaffBodySchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  phone: z.string().regex(/^[6-9]\d{9}$/),
  roleId: z.uuid(),
  staffCode: z.string().trim().min(1).max(10), // searchable staff ID, unique in the branch
  address: z.string().max(300).optional(),
  emergencyContact: z.string().max(120).optional(),
  aadhaarLast4: z
    .string()
    .regex(/^\d{4}$/)
    .optional(), // never the full number
  joinedOn: z.string(),
  payType: z.literal('monthly'), // daily or hourly later
  username: z.string().min(3).max(40).optional(), // only for people who sign in with a password
});

saveRoleBodySchema = z.object({
  name: z.string().trim().min(1).max(40),
  permissions: z.array(permissionSchema),
});
```

## Data

| Table                       | Reads or writes | What changes                                                      |
| --------------------------- | --------------- | ----------------------------------------------------------------- |
| Staff                       | writes          | Profile, `pinHash`, status, photo and ID proof file names         |
| UserAccount                 | writes          | Username and password for owner and managers                      |
| Role, RolePermission        | writes          | Roles and their keys                                              |
| AuditLog, Event, SyncOutbox | writes          | One each; PIN and password changes are audited without the values |

## Live events

| Event                 | Sent when                              | Screens that update                                      |
| --------------------- | -------------------------------------- | -------------------------------------------------------- |
| `staff.changed` (new) | A profile, PIN, role or status changes | Team, profile, roles, PIN pad names, check-in kiosk list |

## Permissions

`staff.view` to see, `staff.manage` to change profiles and PINs,
`role.manage` to change roles.

## Rules and edge cases

- **Never returned:** PIN hash, password hash, the full Aadhaar number (never
  stored), ID proof photos only to `staff.manage`.
- **The owner role** always has every permission and can't be edited or
  removed; there is always at least one active person in it.
- **Deactivated staff** can't sign in or check in, keep their history and are
  left out of payroll after their exit date.
- **Deactivation cuts at once:** the auth middleware checks, on every request
  and socket message, that the token's staff member is still active (a small
  in-memory cache cleared by `staff.changed`), so a person let go at 10:00 is
  refused at 10:00, not when their 12 hour token runs out. Their open sockets
  are disconnected.
- **Staff codes** are unique in the branch so the kiosk search finds one
  person.
- **Permission changes** take effect at the person's next sign in (up to 12
  hours), as decisions.md says.

## Done when

- [ ] A profile saves and never returns PIN or password hashes.
- [ ] A full Aadhaar number is refused (only 4 digits).
- [ ] Repeated staff codes give 409.
- [ ] The owner role can't be changed (409 `role.locked`).
- [ ] An unknown permission key is refused.
- [ ] A deactivated person's PIN sign in gives 401 like any wrong PIN.
- [ ] A deactivated person's existing token is refused (401) on the next
      request, and their sockets are closed.
- [ ] Every change writes an audit row and sends `staff.changed`.

## Open questions

- **Role changes before the next sign in:** should a role change also cut
  existing tokens at once (a token version per staff member), or wait for
  the next sign in as decisions.md, sign in 5 says?
- **Default permissions for manager, captain and helper** are not written down
  anywhere (the sample data has owner, cashier and cook only). See the
  proposal in [the index](README.md#default-roles-proposal).
- **Waiter role:** the prototype lists Waiter; the plan's roles do not. Is a
  waiter a captain?
- **Week off per person and the salary bank account** show on the prototype's
  profile but are not in the data model.
