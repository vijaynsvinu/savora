# Attendance and the check-in kiosk

| Key        | Value                                                                                                                                         |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Staff (feature plan, Module 5, items 5 and 11 phone check-in)                                                                                 |
| Build plan | 8.3 `feature/attendance`, W6 and M4 (screens)                                                                                                 |
| Screens    | Check-in kiosk `f-checkin` and `staff-kiosk`, attendance `staff-attendance`, phone check-in `staff-ph-checkin`, my attendance `staff-ph-mine` |
| Depends on | [Staff profiles](staff-profiles-and-roles.md), [Roster](staff-shifts-and-roster.md), [Device pairing](everyday-device-pairing.md)             |
| Status     | Not built                                                                                                                                     |

## What it does

Staff check in and out at a kiosk (a tablet at the counter): find your name by
search or staff ID, type your PIN (or take a selfie when that is on), and the
time is saved. Late marks, half-days and overtime are worked out from the
roster and the staff rules. A manager can fix a day with a reason, and every
change is recorded. Payroll uses these times.

## User flow

Starts from BUILD-NOTES "Flow: Staff check-in", with the branches it leaves out.

```mermaid
flowchart TD
  n0[["Staff check-in kiosk (f-checkin)"]]
  n1["Search name or staff ID, tap your name"]
  n0 --> n1
  n2["Type your PIN"]
  n1 --> n2
  sf{"Selfie on?"}
  n2 --> sf
  sf1["App: Takes a selfie"]
  sf -->|Yes| sf1
  pc{"PIN right?"}
  sf -->|No| pc
  sf1 --> pc
  pw["App: Wrong PIN, tries left"]
  pc -->|Wrong| pw
  pw --> n2
  pl["App: Locked for 5 minutes"]
  pc -->|Third wrong| pl
  n3{"Already checked in?"}
  pc -->|Yes| n3
  n4["App: Check in time saved, late if past the shift start plus the late minutes"]
  n3 -->|No| n4
  n5["App: Check out time saved, hours and overtime worked out"]
  n3 -->|Yes| n5
  n6[["Staff, attendance (staff-attendance)"]]
  n4 --> n6
  n5 --> n6
  fx["Manager fixes a day with a reason"]
  n6 --> fx
  n7(["Payroll uses the hours"])
  n6 --> n7
  fx --> n7
```

1. Kiosk: "Find your name". Search by name or staff ID, tap your name.
2. Type your 4-digit PIN. If you are not in yet, it checks you in; if you are,
   it checks you out. A selfie is taken first when the selfie setting is on.
3. "Checked in at 6:58 AM. Have a good shift, Ravi." The kiosk goes back to
   the list.
4. Three wrong PINs lock the name for 5 minutes.
5. Staff, **Attendance**: the day's table (in, out, worked, status, how), a
   month calendar per person (present, half day, absent, leave, week off,
   late, overtime) and **Fix** for a day, with a reason ("Edited by Anand T:
   phone was not working").
6. Phone: **Check in** with a selfie; **My attendance** shows my month.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Staff member
  participant UI as Check-in kiosk (f-checkin)
  participant API as POST /api/v1/attendance/punch
  participant SVC as attendance.service
  participant AUTH as lib/auth (PIN check and lock)
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Team, attendance, owner phone, side menu count
  UI->>API: GET /attendance/kiosk (names, staff codes, in or not, on an approved kiosk device)
  P->>UI: Taps Ravi Kumar, types PIN
  UI->>API: punchBodySchema (staffId, pin, selfiePhotoId?)
  API->>SVC: punch(device, body)
  SVC->>AUTH: verifyStaffPin(staffId, pin)
  alt Wrong PIN, or locked
    SVC-->>UI: 401 auth.invalid_pin, or 429 auth.pin_locked
  end
  SVC->>DB: Read today's Attendance, RosterEntry, staff rules
  alt No check-in today
    SVC->>DB: Transaction: Attendance (checkIn, lateMinutes from the shift start, source pin or selfie), AuditLog, Event
    SVC-)RT: After commit: staff.checkin
  else Checked in, not out
    SVC->>DB: Transaction: Attendance (checkOut, worked, overtimeMinutes, status), AuditLog, Event
    SVC-)RT: After commit: staff.checkout
  end
  SVC-->>UI: 200 IPunchResult (in or out, time, name)
  RT-)O: Here today goes up or down, the row shows In since 6:58 AM
```

A manager's fix (`PUT /attendance/:attendanceId`) saves the new times with
`editedById` and the reason, and sends `attendance.changed`.

## API

| Method | Path                                         | Permission                | Body                      | Answer               |
| ------ | -------------------------------------------- | ------------------------- | ------------------------- | -------------------- |
| GET    | `/attendance/kiosk`                          | kiosk device              | none                      | `IKioskPerson[]`     |
| POST   | `/attendance/punch`                          | kiosk device or own phone | `punchBodySchema`         | `IPunchResult`       |
| GET    | `/attendance?date=`                          | `staff.view`              | none                      | `IAttendanceDay`     |
| GET    | `/attendance/staff/:staffId?month=`          | `staff.view` or own       | none                      | `IAttendanceMonth`   |
| PUT    | `/attendance/:attendanceId`                  | `attendance.manage`       | `fixAttendanceBodySchema` | `IAttendanceRow`     |
| POST   | `/attendance`                                | `attendance.manage`       | `fixAttendanceBodySchema` | `201 IAttendanceRow` |
| POST   | `/attendance/:attendanceId/approve-overtime` | `attendance.manage`       | none                      | `IAttendanceRow`     |

```ts
punchBodySchema = z.object({
  staffId: z.uuid(),
  pin: z.string().regex(PIN_PATTERN),
  selfiePhotoId: z.string().optional(), // required when the selfie setting is on
});

fixAttendanceBodySchema = z.object({
  staffId: z.uuid(),
  date: z.string(),
  checkIn: z.string().nullable(), // UTC
  checkOut: z.string().nullable(),
  status: z.enum(['present', 'half', 'absent', 'leave', 'weekoff']),
  reason: z.string().trim().min(1).max(200),
});

interface IPunchResult {
  action: 'in' | 'out';
  at: string;
  staffName: string;
  lateMinutes: number;
}
```

## Data

| Table                       | Reads or writes | What changes                                                                 |
| --------------------------- | --------------- | ---------------------------------------------------------------------------- |
| Attendance                  | writes          | Check-in, check-out, status, late and overtime minutes, source, `editedById` |
| Staff                       | reads, writes   | PIN check, wrong-PIN count and lock                                          |
| RosterEntry, ShiftTemplate  | reads           | The shift start for late marks                                               |
| Setting                     | reads           | `staff.rules` (late after N minutes, selfie, overtime needs OK)              |
| AuditLog, Event, SyncOutbox | writes          | One each                                                                     |

## Live events

| Event                      | Sent when                   | Screens that update                                        |
| -------------------------- | --------------------------- | ---------------------------------------------------------- |
| `staff.checkin`            | Someone checks in           | Team, attendance, owner today, side menu count, kiosk list |
| `staff.checkout`           | Someone checks out          | Same                                                       |
| `attendance.changed` (new) | A manager fixes or approves | Attendance, payroll draft, the person's phone              |

## Permissions

The kiosk is an approved device of kind `kiosk`: it can list names and punch,
nothing else. A person checks in on their own phone after signing in.
`attendance.manage` fixes days and approves overtime.

## Rules and edge cases

- **Late:** check-in after the shift start plus the "mark late after"
  minutes (prototype default 10). `lateMinutes` counts from the shift start.
- **Half day and overtime:** worked hours under half the shift is a half day;
  hours past the shift's end are overtime, counted only after a manager's OK
  when that setting is on.
- **One record per person per day.** A second check-out updates the time.
- **Forgot to check out:** the day stays open; a manager fixes it. Payroll
  warns about open days.
- **Lock:** the same three-wrong-PINs lock as sign in.
- **Selfies** are saved on the main computer with the attendance row, shown
  to managers only.
- **Kiosk offline:** shows "Not connected"; punches are refused (the PIN check
  and the times live on the main computer).

## Done when

- [ ] The first punch of the day checks in, the next checks out.
- [ ] Wrong PIN gives 401, three wrong lock for 5 minutes (429).
- [ ] Late minutes follow the roster shift and the late setting.
- [ ] Overtime counts only after approval when the setting is on.
- [ ] A fix needs a reason and records who edited.
- [ ] A kiosk device can't call any other route.
- [ ] `staff.checkin` and `staff.checkout` update the team screen live.

## Open questions

- **Half-day rule:** this spec's "under half the shift" is a guess. What makes
  a half day?
- **Fix requests from staff phones** ("Fix 18 Dec: forgot to check out" in the
  prototype's approvals) need a request table the data model does not have.
  Add `AttendanceFixRequest`?
- **Phone check-in from anywhere:** should a phone selfie check-in only work on
  the restaurant Wi-Fi?
- **4-digit PIN at the kiosk** (BUILD-NOTES) vs 4 to 6 digits (decisions.md,
  sign in 1). The kiosk should take 4 to 6?
