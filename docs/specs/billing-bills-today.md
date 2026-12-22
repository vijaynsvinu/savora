# Bills today

| Key        | Value                                                                             |
| ---------- | --------------------------------------------------------------------------------- |
| Module     | Billing (feature plan, Module 1, item 17)                                         |
| Build plan | Part of 4.6 `feature/bills-and-tax` (list) and 4.8 (cancel actions)               |
| Screens    | Bills today `bill-today`                                                          |
| Depends on | [Bill, GST and numbering](billing-bill-and-tax.md), [Payment](billing-payment.md) |
| Status     | Not built                                                                         |

## What it does

A list of today's bills with four numbers on top (bills today, sales today,
average bill, cancelled). The cashier can search, reprint, send on WhatsApp,
open a bill to see it, or cancel it (with a manager PIN).

## User flow

```mermaid
flowchart TD
  s1[["Bills today (bill-today)"]] --> a1["App: Bills today, sales today, average bill, cancelled; the list newest first"]
  a1 --> d1{"What now?"}
  d1 -->|Find a bill| f1["Tap the search icon on the heading row, type number, table, token or phone"]
  f1 --> f2{"Matches?"}
  f2 -->|None| f3["App: No bill matches, clear the search"]
  f2 -->|Yes| o1
  d1 -->|Open a bill| o1["See the whole bill"]
  o1 --> d2{"Action?"}
  d2 -->|Reprint| r1["App: Prints with Duplicate on top"]
  d2 -->|WhatsApp| w1[["WhatsApp bill"]]
  d2 -->|Cancel| c1[["Cancel or change a bill"]]
  a1 --> l1["App: A payment on another counter adds a row at the top"]
```

1. Billing, **Bills today**. The numbers show at the top, compared with the
   same weekday last week.
2. The table lists bill number, time, for (table, token and parcel), paid by,
   amount and status (Paid or Cancelled), newest first.
3. Tap the search icon on the list's heading row to search by bill number,
   table, token, customer phone or amount. The list filters as you type.
4. **Reprint** on a row prints it again, marked "Duplicate".
5. Open a row to see the whole bill, then **Send on WhatsApp**, **Cancel** or
   **Cancel and copy** (see [Bill changes](billing-bill-changes.md)).

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  participant UI as Bills today (bill-today)
  participant API as GET /api/v1/bills?date=
  participant SVC as bills.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  P->>UI: Opens Bills today
  UI->>API: date = today's business date, page 1
  API->>SVC: listBills(staff, query)
  SVC->>DB: Bills of the branch issued on that business date, with payments
  SVC-->>UI: IBillListPage (rows, kpis, nextCursor)
  P->>UI: Reprint on A-1041
  UI->>API: POST /bills/:billId/reprint
  API-->>UI: IBill with printCount + 1
  RT-)UI: payment.taken adds a row at the top, bill.cancelled marks a row Cancelled, bill.sent adds the tick
```

## API

| Method | Path                                | Permission     | Body | Answer          |
| ------ | ----------------------------------- | -------------- | ---- | --------------- |
| GET    | `/bills?date=2026-12-22&q=&cursor=` | `bill.create`  | none | `IBillListPage` |
| GET    | `/bills/:billId`                    | `bill.create`  | none | `IBill`         |
| POST   | `/bills/:billId/reprint`            | `bill.reprint` | none | `IBill`         |

```ts
interface IBillListPage {
  kpis: {
    billCount: number;
    salesPaise: number;
    averageBillPaise: number;
    cancelledCount: number;
    cancelledPaise: number;
    sameDayLastWeek: {
      billCount: number;
      salesPaise: number;
      averageBillPaise: number;
    };
  };
  rows: {
    id: string;
    billNo: string;
    issuedAt: string;
    label: string; // "Table T2", "Token 24, Parcel"
    paidBy: 'cash' | 'upi' | 'card' | 'split';
    totalPaise: number;
    status: 'paid' | 'cancelled';
    sentOnWhatsApp: boolean;
  }[];
  nextCursor: string | null; // 50 rows a page
}
```

## Data

| Table                | Reads or writes | What changes            |
| -------------------- | --------------- | ----------------------- |
| Bill, Payment, Order | reads           | The list and numbers    |
| Bill                 | writes          | `printCount` on reprint |
| AuditLog, Event      | writes          | Reprint is audited      |

## Live events

Listens to `payment.taken`, `bill.cancelled` and `bill.sent`. Sends nothing of
its own (a reprint is audited, not broadcast).

## Permissions

`bill.create` to see the list, `bill.reprint` to reprint or resend,
`bill.cancel` (or a manager PIN) to cancel.

## Rules and edge cases

- **"Today"** is the branch's business date, not the UTC date.
- **Search** works on the server for the whole day, not only the loaded page,
  and shows how many match.
- **Kpis leave cancelled bills out** of sales and average, and count them
  apart.
- **Phone numbers** in search results show the last 4 digits only.

## Done when

- [ ] The list holds only the branch's bills for that business date.
- [ ] Kpis match the rows (cancelled left out of sales).
- [ ] Search by bill number, table, token and phone finds the right rows.
- [ ] Reprint raises `printCount` and the print says "Duplicate".
- [ ] A new payment on another counter adds the row without a refresh.

## Open questions

- **Earlier days:** Bills today shows only today. Is finding an older bill
  (for a reprint or cancel) done from [Sales reports](reports-sales-and-gst.md),
  or should this screen get a date picker?
