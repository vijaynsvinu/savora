# Expenses and recurring expenses

| Key        | Value                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| Module     | Expenses and reports (feature plan, Module 6, items 1 and 2)                                           |
| Build plan | 9.1 `feature/expenses`, W7 and M3 (screens)                                                            |
| Screens    | Add expense `f-expense` (phone), phone add `rep-ph-add`, expenses `rep-exp`, recurring `rep-recurring` |
| Depends on | [Start of shift and day close](billing-shift-and-day-close.md) (cash spent)                            |
| Status     | Not built                                                                                              |

## What it does

Money paid out goes in quickly, so the day close matches: what for
(category), amount, paid by (cash, UPI, card), an optional bill photo, and
the branch. The usual ones from the last 30 days fill in with one tap.
Monthly ones like rent appear as reminders to confirm.

## User flow

Starts from BUILD-NOTES "Flow: Add expense", with the branches it leaves out.

```mermaid
flowchart TD
  n0[["Add expense, phone (f-expense)"]]
  n1{"Is it a usual one?"}
  n0 --> n1
  n2["Tap it, the amount fills in"]
  n1 -->|Yes| n2
  n3["Type the amount, pick what for"]
  n1 -->|No| n3
  n4["Pick cash, UPI or card. Photo of the bill is optional."]
  n2 --> n4
  n3 --> n4
  n5["Save"]
  n4 --> n5
  d1{"Phone online?"}
  n5 --> d1
  o1["App: Keeps it on the phone, shows 1 waiting"]
  d1 -->|No| o1
  o1 -->|Back online| s1
  s1["App: Saves on the main computer"]
  d1 -->|Yes| s1
  d2{"Cash, and a shift is open?"}
  s1 --> d2
  c1["App: Cash there should be goes down in day close"]
  d2 -->|Yes| c1
  n6(["Shows in cash book, day close and owner's today"])
  c1 --> n6
  d2 -->|No| n6
  r0[["Recurring (rep-recurring)"]] --> r1["App: On the day of the month, rent shows as a reminder"]
  r1 --> r2{"Paid?"}
  r2 -->|Yes| n4
  r2 -->|Not yet| r3(["Stays in the reminders"])
```

1. Phone, **Add expense**. The usual ones (milk ₹840 every day, gas cylinder
   ₹2,300 every week) are at the top; tap one and the amount fills in.
2. Or type the amount and pick what for.
3. Pick cash, UPI or card; take a photo of the bill if wanted. **Save**.
4. It shows in the cash book, the day close and the owner's today at once.
5. **Recurring**: rent on the 5th, ₹40,000. On that day it appears as a
   reminder; **Mark paid** turns it into an expense.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner or cashier
  participant UI as Add expense (f-expense)
  participant API as POST /api/v1/expenses
  participant SVC as expenses.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Cash book, day close, owner today, expenses
  UI->>API: GET /expenses/usual (last 30 days, most repeated)
  P->>UI: Taps Milk 840, cash, Save
  UI->>API: addExpenseBodySchema (id, categoryId, amountPaise, method, billPhotoId?, recurringId?)
  API->>SVC: addExpense(staff, body)
  alt Same id already saved (a resend)
    SVC-->>UI: 200 the saved expense
  end
  SVC->>DB: Read the open Shift
  SVC->>DB: Transaction: Expense (shiftId when cash), Shift.expectedCash down for cash, AuditLog, Event
  SVC-->>UI: 201 IExpense
  SVC-)RT: After commit: expense.added
  RT-)O: Totals change in place
```

## API

| Method | Path                                      | Permission       | Body                       | Answer                |
| ------ | ----------------------------------------- | ---------------- | -------------------------- | --------------------- |
| GET    | `/expense-categories`                     | `expense.add`    | none                       | `IExpenseCategory[]`  |
| PUT    | `/expense-categories`                     | `expense.manage` | `saveCategoriesBodySchema` | `IExpenseCategory[]`  |
| GET    | `/expenses/usual`                         | `expense.add`    | none                       | `IUsualExpense[]`     |
| GET    | `/expenses?from=&to=&categoryId=&method=` | `expense.manage` | none                       | `IExpensePage`        |
| POST   | `/expenses`                               | `expense.add`    | `addExpenseBodySchema`     | `201 IExpense`        |
| PUT    | `/expenses/:expenseId`                    | `expense.manage` | `addExpenseBodySchema`     | `IExpense`            |
| DELETE | `/expenses/:expenseId`                    | `expense.manage` | `{ reason }`               | `204`                 |
| GET    | `/recurring-expenses`                     | `expense.manage` | none                       | `IRecurringExpense[]` |
| PUT    | `/recurring-expenses/:id`                 | `expense.manage` | `saveRecurringBodySchema`  | `IRecurringExpense`   |
| GET    | `/recurring-expenses/due`                 | `expense.add`    | none                       | `IRecurringDue[]`     |

```ts
addExpenseBodySchema = z.object({
  id: z.uuid(), // made on the device, safe to resend
  categoryId: z.uuid(),
  amountPaise: z.number().int().positive().max(MAX_AMOUNT_PAISE),
  method: z.enum(['cash', 'upi', 'card']),
  date: z.string().optional(), // defaults to today's business date
  billPhotoId: z.string().optional(),
  notes: z.string().max(200).optional(),
  recurringId: z.uuid().optional(),
});
saveRecurringBodySchema = z.object({
  categoryId: z.uuid(),
  amountPaise: z.number().int().positive().max(MAX_AMOUNT_PAISE),
  dayOfMonth: z.number().int().min(1).max(31),
  isActive: z.boolean(),
});

interface IUsualExpense {
  categoryId: string;
  name: string;
  amountPaise: number;
  often: 'daily' | 'weekly' | 'monthly';
}
```

## Data

| Table                       | Reads or writes | What changes                                        |
| --------------------------- | --------------- | --------------------------------------------------- |
| ExpenseCategory, Expense    | writes          | Categories and expenses (soft delete with a reason) |
| RecurringExpense            | writes          | Monthly reminders                                   |
| Shift                       | writes          | Expected cash down for cash expenses                |
| AuditLog, Event, SyncOutbox | writes          | One each                                            |

## Live events

| Event                   | Sent when                       | Screens that update                         |
| ----------------------- | ------------------------------- | ------------------------------------------- |
| `expense.added`         | An expense is saved             | Expenses, cash book, owner today, day close |
| `expense.changed` (new) | An expense is edited or removed | Same                                        |

## Permissions

`expense.add` to add (cashier, owner); `expense.manage` to edit, remove,
manage categories and recurring ones.

## Rules and edge cases

- **Usual ones** are the categories and amounts repeated at least 3 times in
  the last 30 days, with how often (this spec's rule for "made from the last
  30 days of repeats").
- **Cash expenses** lower the open shift's expected cash; UPI and card do not.
- **Salary and supplier payments** arrive as expenses from payroll and
  purchases (`sourceType`), and can't be edited here.
- **Recurring on the 31st** falls on the last day of shorter months.
- **Offline phone:** saved on the phone with its id and sent when back.
- **Editing an expense from a closed day** is allowed with an audit row, but
  does not change that day's closed shift.

## Done when

- [ ] An expense saves and lowers expected cash only when paid in cash.
- [ ] A repeated id saves once.
- [ ] Usual ones come from the last 30 days.
- [ ] A recurring expense shows as due on its day and turns into an expense on
      Mark paid.
- [ ] Payroll and supplier expenses can't be edited here.
- [ ] `expense.added` updates the owner's phone.

## Open questions

- **"Usual ones" rule:** three repeats in 30 days is this spec's guess.
- **Expense GST** (input tax on a bill photo) is not tracked; confirm.
