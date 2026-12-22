# Activity log

| Key        | Value                                                                            |
| ---------- | -------------------------------------------------------------------------------- |
| Module     | Staff (feature plan, Module 5, item 10)                                          |
| Build plan | 1.6 `feature/audit-and-numbering` (writing), 8.6 `feature/activity-log` (screen) |
| Screens    | Activity log (a Staff page in the prototype's staff screens)                     |
| Depends on | Every feature that writes `AuditLog`                                             |
| Status     | Not built                                                                        |

## What it does

Shows who did what: who billed, gave a discount, cancelled a bill, changed a
price, fixed attendance or changed a setting, with the time, the reason and
what changed. It is read from the audit log that every change already writes.

## User flow

```mermaid
flowchart TD
  s1[["Staff, Activity log"]] --> a1["Pick dates, a person and a kind (bills, discounts, cancels, menu, stock, staff, settings)"]
  a1 --> a2["App: Newest first, each line in plain words"]
  a2 --> d1{"Want detail?"}
  d1 -->|Yes| a3["Open a line: reason, approver, before and after"]
  d1 -->|No| e1(["Done"])
  a3 --> d2{"Linked record?"}
  d2 -->|Yes| a4["Open the bill, item or person"]
  d2 -->|No| e1
  a4 --> e1
```

1. Staff, **Activity log**. Filter by dates, person and kind; search with the
   icon on the heading row.
2. Each line reads like "Anand T cancelled bill MN/26-27/1037, reason Wrong
   dish, 12:10 PM".
3. Open a line to see the reason, who approved and what changed (before and
   after).

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant ANY as Any service (inside its transaction)
  participant AUD as lib/audit writeAuditLog
  participant DB as SQLite (Prisma)
  participant UI as Activity log
  participant API as GET /api/v1/activity
  participant SVC as activity.service
  ANY->>AUD: writeAuditLog(tx, staff, action, entity, entityId, reason, before, after)
  AUD->>DB: AuditLog row
  UI->>API: from, to, staffId, kind, cursor
  API->>SVC: listActivity(staff, query)
  SVC->>DB: AuditLog of the branch, newest first, 50 a page
  SVC->>SVC: Turn each action into a plain sentence key and values
  SVC-->>UI: IActivityPage
```

## API

| Method | Path                                         | Permission   | Body | Answer            |
| ------ | -------------------------------------------- | ------------ | ---- | ----------------- |
| GET    | `/activity?from=&to=&staffId=&kind=&cursor=` | `staff.view` | none | `IActivityPage`   |
| GET    | `/activity/:auditId`                         | `staff.view` | none | `IActivityDetail` |

```ts
interface IActivityRow {
  id: string;
  at: string;
  staff: { id: string; name: string };
  action: string; // like bill.cancelled, the i18n key for the sentence
  entity: string;
  entityId: string;
  summary: Record<string, string>; // values for the sentence (bill number, amount)
  reason: string | null;
  approvedBy: { id: string; name: string } | null;
}
```

## Data

| Table    | Reads or writes | What changes                   |
| -------- | --------------- | ------------------------------ |
| AuditLog | reads           | Written by every other feature |
| Staff    | reads           | Names                          |

## Live events

None of its own. The open log can listen to every event and prepend lines, or
reload when asked (this spec: reload on a 30 second idle).

## Permissions

`staff.view`. Settings and money lines (cancels, discounts) need `report.view`
too.

## Rules and edge cases

- **Append only:** audit rows are never changed or deleted by the app.
- **Secrets never appear** in before and after (PINs, passwords, device
  tokens are removed before saving).
- **Branch:** only the caller's branch.

## Done when

- [ ] Every action listed in the specs writes one audit row with the person,
      time and reason.
- [ ] The log filters by dates, person and kind, newest first.
- [ ] Before and after never hold a PIN, password or token.

## Open questions

- **Where the screen lives:** the build notes menu has no Activity log page
  under Staff. Is it a page there, or part of Reports, Staff?
- **How long audit rows are kept:** for ever (this spec), or trimmed?
