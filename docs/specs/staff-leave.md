# Leave

| Key        | Value                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------- |
| Module     | Staff (feature plan, Module 5, items 6 and 11 phone leave and approvals)                             |
| Build plan | 8.4 `feature/leave`, W6 and M4 (screens)                                                             |
| Screens    | Leave and advances `staff-leave`, phone leave `staff-ph-leave`, phone approvals `staff-ph-approvals` |
| Depends on | [Staff profiles](staff-profiles-and-roles.md), [Attendance](staff-attendance.md)                     |
| Status     | Not built                                                                                            |

## What it does

Each leave type (casual, sick, earned) has a yearly quota and is paid or
unpaid. Staff ask for leave on their phone; managers approve or decline on
the counter or their phone; balances count down; approved days show as leave
in attendance and payroll.

## User flow

```mermaid
flowchart TD
  s1[["Phone, Leave (staff-ph-leave)"]] --> a1["Pick the type and dates, write why"]
  a1 --> a2["App: Shows days asked and the balance left"]
  a2 --> d1{"Enough balance?"}
  d1 -->|No, unpaid type or over| w1["App: Warns the extra days will be unpaid"]
  d1 -->|Yes| a3["Send request"]
  w1 --> a3
  a3 --> n1["App: The manager is told (Needs you, approvals)"]
  n1 --> s2[["Approvals (staff-ph-approvals) or Leave (staff-leave)"]]
  s2 --> d2{"Manager decides"}
  d2 -->|Decline| e1(["App: Staff is told it was declined"])
  d2 -->|Approve| d3{"Clashes with the roster? (only cook for that station)"}
  d3 -->|Manager goes ahead| a4["App: Balance goes down, days show as leave"]
  d3 -->|No clash| a4
  a4 --> e2(["Staff is told; attendance and payroll use the days"])
```

1. Phone, **Leave**: pick the type and dates and write why. The app shows the
   days and the balance left.
2. **Send**. The manager sees it under Approvals, with a note when it clashes
   (the prototype: "He is the only tandoor cook that week").
3. **Approve** or **Decline**. The staff member gets a message.
4. Approved days show as leave in attendance and count in payroll (paid or
   unpaid by type). A manager can also cancel approved leave that has not
   started.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor M as Manager
  participant UI as Approvals (staff-ph-approvals)
  participant API as POST /api/v1/leave-requests/:requestId/decide
  participant SVC as leave.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as The staff member's phone, team, attendance
  M->>UI: Approve Imran K, casual leave Thu 24 Dec
  UI->>API: decideLeaveBodySchema (approve true)
  API->>SVC: decideLeave(staff, requestId, body)
  SVC->>DB: Read the request, other approved leave, balance
  alt Not pending any more
    SVC-->>UI: 409 leave.already_decided
  end
  SVC->>DB: Transaction: LeaveRequest approved (approvedById), Attendance rows status leave for the days, Notification to the staff member, AuditLog, Event
  SVC-->>UI: 200 ILeaveRequest
  SVC-)RT: After commit: leave.changed, notification.created
  RT-)O: The phone shows Approved, attendance shows leave
```

## API

| Method | Path                                | Permission                           | Body                       | Answer                             |
| ------ | ----------------------------------- | ------------------------------------ | -------------------------- | ---------------------------------- |
| GET    | `/leave-types`                      | `staff.view`                         | none                       | `ILeaveType[]`                     |
| PUT    | `/leave-types`                      | `staff.manage`                       | `saveLeaveTypesBodySchema` | `ILeaveType[]`                     |
| GET    | `/leave-requests?status=`           | `attendance.manage`                  | none                       | `ILeaveRequest[]`                  |
| POST   | `/me/leave-requests`                | own                                  | `askLeaveBodySchema`       | `201 ILeaveRequest`                |
| GET    | `/me/leave`                         | own                                  | none                       | `IMyLeave` (balances and requests) |
| POST   | `/leave-requests/:requestId/decide` | `attendance.manage`                  | `decideLeaveBodySchema`    | `ILeaveRequest`                    |
| POST   | `/leave-requests/:requestId/cancel` | `attendance.manage` or own (pending) | none                       | `ILeaveRequest`                    |

```ts
askLeaveBodySchema = z.object({
  id: z.uuid(),
  leaveTypeId: z.uuid(),
  fromDate: z.string(),
  toDate: z.string(),
  halfDay: z.boolean(),
  reason: z.string().trim().min(1).max(300),
});
decideLeaveBodySchema = z.object({
  approve: z.boolean(),
  note: z.string().max(200).optional(),
});
```

## Data

| Table                       | Reads or writes | What changes                                            |
| --------------------------- | --------------- | ------------------------------------------------------- |
| LeaveType                   | writes          | Types, yearly quota, paid or unpaid                     |
| LeaveRequest                | writes          | Requests, status, approver                              |
| Attendance                  | writes          | Status leave for approved days                          |
| Notification                | writes          | To the manager on a request, to the staff on a decision |
| AuditLog, Event, SyncOutbox | writes          | One each                                                |

## Live events

| Event                        | Sent when                               | Screens that update                         |
| ---------------------------- | --------------------------------------- | ------------------------------------------- |
| `leave.changed` (new)        | A request is made, decided or cancelled | Leave screen, approvals, team, attendance   |
| `notification.created` (new) | Someone needs to know                   | Phones, notifications list, owner Needs you |

## Permissions

Everyone asks for their own leave; `attendance.manage` approves.

## Rules and edge cases

- **Balance** = yearly quota − approved days of that type this year (the year
  is the calendar year in this spec).
- **Days** count calendar days between the dates minus week offs in the
  roster; a half day is 0.5 (stored as 500 thousandths, or as halves).
- **Overlapping requests** for the same person are refused.
- **Leave over the balance** is allowed with a warning and counts as unpaid.
- **Cancelling approved leave** gives the days back and clears the attendance
  marks, only before the leave starts.

## Done when

- [ ] A request shows days and balance; overlap is refused.
- [ ] Approve sets attendance to leave and lowers the balance; decline does
      neither.
- [ ] Deciding twice gives 409.
- [ ] Unpaid and over-balance days reach payroll as unpaid.
- [ ] `leave.changed` reaches the staff phone and the manager's list.

## Open questions

- **Leave year:** calendar year (this spec) or April to March?
- **Carry forward** of unused earned leave: not in the plan.
- **Half-day leave:** `LeaveRequest.days` is a whole number in the data
  model. Allow halves?
