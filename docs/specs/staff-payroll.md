# Salary, advances, payroll and payslips

| Key        | Value                                                                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Module     | Staff (feature plan, Module 5, items 7, 8, 9 and 11 phone payslips)                                                                                          |
| Build plan | 8.5 `feature/payroll`, W6 and M4 (screens)                                                                                                                   |
| Screens    | Payroll `staff-payroll`, payslip `staff-payslip`, advances in `staff-leave`, salary card in `staff-profile`, phone payslips `staff-ph-slips`                 |
| Depends on | [Attendance](staff-attendance.md), [Leave](staff-leave.md), [Payslip design](settings-bill-and-payslip-design.md), [Expenses](expenses-add-and-recurring.md) |
| Status     | Not built                                                                                                                                                    |

## What it does

Monthly pay for each person: their salary (from salary revisions), minus
unpaid days, plus overtime, minus the advance taken back this month. The
manager prepares a payroll run for a month (draft), checks it, finalises it
(which records the salary as an expense), and marks it paid. Each person gets
a payslip in the saved payslip design, printed or shared on WhatsApp.
Advances given are recorded and taken back from the next salaries.

## User flow

```mermaid
flowchart TD
  s1[["Payroll (staff-payroll)"]] --> a1["Pick the month"]
  a1 --> d0{"Open attendance days (no check-out)?"}
  d0 -->|Yes| w0["App: Lists them, fix them in Attendance first or go on"]
  d0 -->|No| a2["App: Draft: salary, unpaid days, overtime, advance, net for each person"]
  w0 --> a2
  a2 --> a3["Pick pay per day: a fixed 30 days or days in the month"]
  a3 --> d1{"Numbers right?"}
  d1 -->|No| f1["Fix attendance or an advance, then Refresh draft"]
  f1 --> a2
  d1 -->|Yes| a4["Finalise"]
  a4 --> a5["App: Payslips made, salary recorded as an expense, run is locked"]
  a5 --> a6["Pay staff, then Mark as paid"]
  a6 --> a7["Print or WhatsApp each payslip"]
  a7 --> e1(["Staff see their payslip on the phone"])
  s2[["Give an advance (staff-leave)"]] --> b1["Staff, amount, monthly take-back, start month, paid by"]
  b1 --> b2["App: Saves the advance and an expense for the cash paid"]
  b2 --> a2
```

1. Staff, **Payroll**, pick the month. The draft lists everyone with monthly
   salary, unpaid days, overtime, gross, advance taken back and net, plus
   totals (gross pay, advances, to pay out, unpaid days).
2. Choose "pay per day is worked out from" a fixed 30 days or days in the
   month (from the branch setting, changeable here for this run).
3. **Finalise**: payslips are made and the salary goes into expenses. The run
   can't change after this.
4. **Mark as paid** once the money is handed over.
5. Open a payslip to print or **Share on WhatsApp**; staff see theirs on the
   phone.
6. **Give an advance** (Leave and advances): staff, amount, take back each
   month, start month, paid by. "That's 4 months."

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Manager
  participant UI as Payroll (staff-payroll)
  participant API as /api/v1/payroll-runs
  participant SVC as payroll.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Expenses, cash book, staff phones, owner phone
  P->>UI: December 2026
  UI->>API: POST /payroll-runs (month, dayBasis)
  API->>SVC: prepareRun(staff, body)
  SVC->>DB: Active staff, SalaryRevision, Attendance, approved LeaveRequest, Advance balances
  SVC->>SVC: Per person: pay per day, unpaid days, overtime pay, advance recovery, net (all paise)
  SVC->>DB: Transaction: PayrollRun draft, Payslip and PayslipLine rows, AuditLog, Event
  SVC-->>UI: 201 IPayrollRun
  P->>UI: Finalise
  UI->>API: POST /payroll-runs/:runId/finalise
  API->>SVC: finaliseRun(staff, runId)
  alt Not draft
    SVC-->>UI: 409 payroll.not_draft
  end
  SVC->>DB: Transaction: run final, dayBasis saved, Expense (category Salary, source payroll), advance recoveries recorded, AuditLog, Event
  SVC-->>UI: 200 IPayrollRun
  SVC-)RT: After commit: payroll.changed, expense.added
  RT-)O: Expenses and P and L show salaries, staff phones show payslips
```

## API

| Method | Path                             | Permission              | Body                       | Answer                |
| ------ | -------------------------------- | ----------------------- | -------------------------- | --------------------- |
| GET    | `/staff/:staffId/salary`         | `payroll.manage`        | none                       | `ISalaryRevision[]`   |
| POST   | `/staff/:staffId/salary`         | `payroll.manage`        | `salaryRevisionBodySchema` | `201 ISalaryRevision` |
| GET    | `/advances`                      | `payroll.manage`        | none                       | `IAdvanceRow[]`       |
| POST   | `/advances`                      | `payroll.manage`        | `giveAdvanceBodySchema`    | `201 IAdvanceRow`     |
| GET    | `/payroll-runs?month=`           | `payroll.manage`        | none                       | `IPayrollRun \| null` |
| POST   | `/payroll-runs`                  | `payroll.manage`        | `preparePayrollBodySchema` | `201 IPayrollRun`     |
| POST   | `/payroll-runs/:runId/refresh`   | `payroll.manage`        | `preparePayrollBodySchema` | `IPayrollRun`         |
| POST   | `/payroll-runs/:runId/finalise`  | `payroll.manage`        | none                       | `IPayrollRun`         |
| POST   | `/payroll-runs/:runId/mark-paid` | `payroll.manage`        | `{ paidOn }`               | `IPayrollRun`         |
| GET    | `/payslips/:payslipId`           | `payroll.manage` or own | none                       | `IPayslip`            |
| POST   | `/payslips/:payslipId/whatsapp`  | `payroll.manage`        | none                       | `{ waLink, text }`    |
| GET    | `/me/payslips`                   | own                     | none                       | `IPayslipRow[]`       |

```ts
salaryRevisionBodySchema = z.object({
  id: z.uuid(),
  effectiveFrom: z.string(),
  monthlyPaise: z.number().int().positive().max(MAX_AMOUNT_PAISE),
  note: z.string().max(100).optional(),
});
giveAdvanceBodySchema = z.object({
  id: z.uuid(),
  staffId: z.uuid(),
  amountPaise: z.number().int().positive().max(MAX_AMOUNT_PAISE),
  monthlyRecoveryPaise: z.number().int().positive().max(MAX_AMOUNT_PAISE),
  startMonth: z.string(), // 2027-01
  paidBy: z.enum(['cash', 'upi', 'bank']),
});
preparePayrollBodySchema = z.object({
  month: z.string(),
  dayBasis: z.enum(['fixed30', 'calendar']),
});
```

## Data

| Table                               | Reads or writes | What changes                                               |
| ----------------------------------- | --------------- | ---------------------------------------------------------- |
| SalaryRevision                      | writes          | Salary changes with the date they start                    |
| Advance                             | writes          | Advances and monthly recovery                              |
| PayrollRun                          | writes          | Draft, final, paid; the `dayBasis` used                    |
| Payslip, PayslipLine                | writes          | Day and pay totals; earning and deduction lines            |
| Attendance, LeaveRequest, LeaveType | reads           | Days present, half, absent, paid leave, overtime           |
| Expense                             | writes          | Salary as an expense on finalise; cash advances when given |
| Setting                             | reads           | `payroll.dayBasis`, overtime pay rate                      |
| AuditLog, Event, SyncOutbox         | writes          | One each                                                   |

## Live events

| Event                   | Sent when                                                           | Screens that update                             |
| ----------------------- | ------------------------------------------------------------------- | ----------------------------------------------- |
| `payroll.changed` (new) | A run is prepared, finalised or paid; an advance or salary is saved | Payroll, staff profile, staff phones (payslips) |
| `expense.added`         | Finalise records the salary, or a cash advance is paid              | Expenses, cash book, owner today, P and L       |

## Permissions

`payroll.manage` for everything except a person's own payslips.

## Rules and edge cases

- **Payslip PDFs are made in a worker thread** (decision 130,
  [Heavy jobs](everyday-heavy-jobs.md)), one at a time or a whole run, so
  billing never waits. From 8.5 until the worker pool (9.2b) they are made on
  the main thread.
- **Money in paise.** Pay per day = monthly salary ÷ day basis (30, or the
  days in that month), rounded by the shared helper; unpaid days × pay per
  day. Half days count as 0.5.
- **Salary in the month** uses the revision in force; a revision mid-month
  splits the month by days (this spec's proposal).
- **Paid leave** is not unpaid; unpaid leave and absences are.
- **Overtime pay** = overtime hours × hourly rate × the overtime rate setting
  (1, 1.5 or 2 times), only approved overtime.
- **Advance recovery** = the monthly amount, or what is left if less, never
  more than the net pay (the rest carries to next month).
- **A final run is locked;** a mistake is fixed next month with an adjustment
  line.
- **Joiners and leavers** are paid for their days in the month.
- **The dayBasis used** is saved on the run, so changing the setting later
  does not change old runs.

## Done when

- [ ] The draft matches hand-worked examples for fixed 30 and calendar days.
- [ ] Unpaid days, half days, paid leave and approved overtime are counted
      right.
- [ ] Advance recovery stops when repaid and never makes net pay negative.
- [ ] Finalise locks the run, records one salary expense and the recoveries.
- [ ] Finalising twice gives 409.
- [ ] A person sees only their own payslips.

## Open questions

- **Statutory deductions** (PF, ESI, professional tax) are not in the plan.
  Not in V1?
- **Mid-month salary changes:** split by days (this spec) or use the new
  salary from the next month?
- **Overtime hourly rate:** monthly salary ÷ (day basis × shift hours)?
- **Salary as an expense:** one expense for the run's net total (this spec) or
  one per person?
