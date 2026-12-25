# Profit and loss, and the owner's day

| Key        | Value                                                                                                                                                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Expenses and reports (feature plan, Module 6, items 8 and 9)                                                                                                                                                           |
| Build plan | 9.5 `feature/reports-profit`, W7 and M3 (screens)                                                                                                                                                                      |
| Screens    | Owner today `f-owner` and `rep-ph-today` (phone), dashboard `rep-dash`, profit and loss `rep-pnl`                                                                                                                      |
| Depends on | Billing, [Report totals](reports-summary-totals.md), [Expenses](expenses-add-and-recurring.md), [Payroll](staff-payroll.md), [Recipes](inventory-recipes-and-deduction.md), [Notifications](everyday-notifications.md) |
| Status     | Not built                                                                                                                                                                                                              |

## What it does

The owner's phone shows today, from anywhere: sales so far (compared with the
same day last week) with sales by hour, how people paid, best sellers, low
stock, cash in hand, and a **Needs you** list of things waiting for the owner
(a discount to approve, low stock to order, a printer offline). Profit and
loss for any dates is sales minus food cost, expenses and salary.

## User flow

```mermaid
flowchart TD
  s1[["Owner today, phone (f-owner)"]] --> a1["App: Sales today, bills, hour chart, how people paid, best sellers, cash in hand"]
  a1 --> d1{"Anything in Needs you?"}
  d1 -->|No| e0["App: Nothing needs you right now"]
  d1 -->|Yes| a2["Tap an item"]
  a2 --> d2{"Kind of item"}
  d2 -->|Discount to approve| b1["Approve or Say no"]
  d2 -->|Low stock| b2["Order, opens Reorder for that supplier"]
  d2 -->|Printer offline| b3["See printers"]
  d2 -->|Leave or advance| b4["Approve or Decline"]
  b1 --> a3["App: The item leaves the list on every owner device"]
  b2 --> a3
  b3 --> a3
  b4 --> a3
  a1 --> o1{"Phone away from the restaurant?"}
  o1 -->|Yes| o2["App: Uses the Cloudflare Tunnel address"]
  o2 --> o3{"Main computer online?"}
  o3 -->|No| o4(["App: Shows the last numbers with the time, and says the restaurant is offline"])
  s2[["Profit and loss (rep-pnl)"]] --> p1["Pick dates"]
  p1 --> p2["App: Sales, food cost, gross profit, expenses by category, salary, net profit"]
  p2 --> x1(["Export"])
```

1. Owner phone, **Today**: sales so far and bills, up or down on last week,
   sales by hour, how people paid, best sellers, cash in hand.
2. **Needs you**: each item with its action (Approve, Say no, Order, See
   printers). An item done on one device leaves every device.
3. Reports, **Profit and loss**: pick dates; sales, food cost, gross profit,
   expenses by category, salary, net profit.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Owner today (f-owner)
  participant API as GET /api/v1/reports/today
  participant SVC as dashboard.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO (through the tunnel when away)
  UI->>API: On open
  API->>SVC: today(staff)
  SVC->>DB: Today's paid bills, payments, top items, StockBalance under minimum, open Shift cash, open Notifications needing the owner
  SVC-->>UI: IOwnerToday
  RT-)UI: payment.taken, bill.cancelled, expense.added, stock.changed, notification.created, staff.checkin
  UI->>UI: Numbers tick up in place, Needs you items appear
  P->>UI: Approve the 250 discount
  UI->>API: The action of that item (here POST /approvals/:approvalId/decide)
  API-->>UI: 200, the item leaves
```

## API

| Method | Path                             | Permission    | Body | Answer        |
| ------ | -------------------------------- | ------------- | ---- | ------------- |
| GET    | `/reports/today`                 | `report.view` | none | `IOwnerToday` |
| GET    | `/reports/dashboard?from=&to=`   | `report.view` | none | `IDashboard`  |
| GET    | `/reports/profit-loss?from=&to=` | `report.view` | none | `IProfitLoss` |

```ts
interface IOwnerToday {
  salesPaise: number;
  billCount: number;
  sameDayLastWeek: { salesPaise: number; billCount: number };
  byHour: { hour: number; salesPaise: number }[];
  byMethod: {
    method: TPaymentMethod;
    amountPaise: number;
    percentBp: number;
  }[];
  bestSellers: { name: string; quantity: number }[];
  lowStock: { materialId: string; name: string; quantityMilli: number }[];
  cashInHandPaise: number; // the open shift's expected cash
  needsYou: {
    notificationId: string;
    kind: string;
    title: string;
    body: string;
    actions: { label: string; action: string }[];
  }[];
  updatedAt: string;
}

interface IProfitLoss {
  salesPaise: number; // taxable value, without GST
  foodCostPaise: number; // sale movements at their saved cost
  grossProfitPaise: number;
  expensesByCategory: { name: string; amountPaise: number }[]; // salary apart
  salaryPaise: number;
  netProfitPaise: number;
}
```

## Data

All read only: Bill, Payment, OrderLine, StockMovement, StockBalance, Shift,
Expense, PayrollRun, Payslip, Notification.

## Live events

Listens to `payment.taken`, `bill.cancelled`, `expense.added`,
`stock.changed`, `staff.checkin`, `shift.opened`, `shift.closed` and
`notification.created`. Sends none of its own.

## Permissions

`report.view` (owner). Each Needs you action checks its own permission (for
example `bill.discount` to approve a discount).

## Rules and edge cases

- **Focus mode** (decision 142): owner today can take the whole display, for a
  TV or an office tablet; Exit or Esc brings the menu back. See [Focus
  mode](everyday-focus-mode.md).
- **Sales in P and L are without GST** (GST is not the restaurant's income).
- **Food cost** uses the cost saved on each `sale` movement, so it does not
  change when prices change later.
- **Salary** comes from final payroll runs in the range; a run's expense is
  counted once (not again as an expense).
- **Away from the restaurant** the phone uses the tunnel address; if the main
  computer is offline it shows the last numbers with their time.
- **Sales by hour today** stays: it is a chart of today's live bills, not a
  filter (decision 120).
- **Same day last week** compares up to the same time of day. This is a
  time-of-day read allowed by decision 120 (no filters by the hour): it
  reads that one day's bills up to the same time, through the
  `branchId, businessDay` index.
- **Today is always live** from the bills; the dashboard's other ranges (week,
  month, year, any dates) and profit and loss read the
  [report totals](reports-summary-totals.md), with a quiet "Totals as of 24
  Dec" line under them, and reload on `totals.updated`.

## Done when

- [ ] Today's numbers equal the bills and payments of the business day.
- [ ] A payment on the counter moves the owner's numbers within a second.
- [ ] P and L = sales − food cost − expenses − salary, with salary not counted
      twice.
- [ ] A Needs you item done on one device leaves the others.

## Open questions

- **Approving a discount from the owner's phone:** the prototype's Needs you
  has "Approve a ₹250 discount, asked by Divya N". That is a remote approval,
  different from the manager PIN in [Discounts](billing-discounts.md), and
  needs an approval request table. In V1?
- **"Order 10 kg" from Needs you** says "Paneer order sent to Sri Balaji
  Dairy" in the prototype. Does the app send the order to the supplier (by
  WhatsApp?) or only open the reorder screen?
