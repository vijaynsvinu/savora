# WhatsApp bill

| Key        | Value                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Billing (feature plan, Module 1, item 16)                                                                                       |
| Build plan | 6.3 `feature/bill-whatsapp`                                                                                                     |
| Screens    | Take payment `f-pay` (Print, WhatsApp, or both), Bills today `bill-today`                                                       |
| Depends on | [Payment](billing-payment.md), [Customers](billing-customers-and-points.md), [Bill design](settings-bill-and-payslip-design.md) |
| Status     | Not built                                                                                                                       |

## What it does

After payment, the bill can be printed, sent to the customer on WhatsApp, or
both. In V1 (decision D7, proposed) the app builds a WhatsApp message with the
bill in it and opens WhatsApp on the counter or phone with the customer's
number filled in; the cashier taps Send in WhatsApp. It is free and needs no
WhatsApp Business account.

## User flow

```mermaid
flowchart TD
  s1[["Take payment (f-pay)"]] --> d1{"Customer phone on the bill?"}
  d1 -->|No| a0["App: WhatsApp is greyed out, add a phone first"]
  d1 -->|Yes| a1["Tick WhatsApp, then Done"]
  a1 --> a2["App: Payment saved first"]
  a2 --> a3["App: Builds the bill text from the bill design"]
  a3 --> d2{"WhatsApp on this device?"}
  d2 -->|No| a4["App: Shows the text and a link to copy"]
  d2 -->|Yes| a5["App: Opens WhatsApp with the chat and the text"]
  a5 --> a6["Cashier taps Send in WhatsApp"]
  a6 --> e1(["Bill marked as sent in Bills today"])
  a4 --> e1
  b1[["Bills today (bill-today)"]] --> b2["Send on WhatsApp on a paid bill"]
  b2 --> a3
```

1. A customer phone is on the bill (see
   [Customers](billing-customers-and-points.md)).
2. In payment, tick **WhatsApp** (and **Print** if wanted), then Done.
3. WhatsApp opens with the customer's chat and the bill text ready.
4. The cashier taps Send in WhatsApp. The bill is marked as sent.
5. Later, from **Bills today**, **Send on WhatsApp** does the same for any
   paid bill with a phone.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier
  participant UI as Take payment (f-pay)
  participant API as POST /api/v1/bills/:billId/whatsapp
  participant SVC as whatsapp.service
  participant DB as SQLite (Prisma)
  participant WA as WhatsApp app on the device
  participant RT as Socket.IO
  participant O as Bills today on other devices
  P->>UI: Payment done with WhatsApp ticked
  UI->>API: no body
  API->>SVC: buildWhatsAppBill(staff, billId)
  SVC->>DB: Read Bill, lines, totals, customer phone, Business, bill design language
  alt No customer phone on the bill
    SVC-->>UI: 409 bill.no_phone
  end
  SVC->>SVC: Build the text from the bill design (name, bill number, items, GST, total)
  SVC->>DB: Transaction: Bill.sentOnWhatsAppAt, AuditLog, Event
  SVC-->>UI: 200 waLink (https://wa.me/91xxxxxxxxxx?text=...)
  UI->>WA: Opens the link
  P->>WA: Taps Send
  SVC-)RT: After commit: bill.sent
  RT-)O: Bills today shows the WhatsApp tick
```

## API

| Method | Path                      | Permission     | Body | Answer                             |
| ------ | ------------------------- | -------------- | ---- | ---------------------------------- |
| POST   | `/bills/:billId/whatsapp` | `bill.reprint` | none | `{ waLink: string; text: string }` |

## Data

| Table                       | Reads or writes | What changes                                           |
| --------------------------- | --------------- | ------------------------------------------------------ |
| Bill                        | reads, writes   | `sentOnWhatsAppAt`                                     |
| Customer, Business, Setting | reads           | Phone, business name, bill design (language, sections) |
| AuditLog, Event, SyncOutbox | writes          | One each                                               |

## Live events

| Event             | Sent when                        | Screens that update |
| ----------------- | -------------------------------- | ------------------- |
| `bill.sent` (new) | The WhatsApp link was handed out | Bills today         |

## Permissions

`bill.reprint` (sending the bill again is a kind of reprint).

## Rules and edge cases

- **The message is text:** a `wa.me` link can't attach a PDF. The text follows
  the bill design's sections and language, keeps the GST lines when GST is
  on, and fits WhatsApp's length (the item list is cut to the first 30 lines
  with "and 5 more").
- **"Sent" means the link was opened,** not that the customer got it; the app
  can't see what happens inside WhatsApp.
- **Phone format:** Indian numbers get `91` in front.
- **Offline:** the link can be built on the main computer only; WhatsApp
  itself needs the internet on the device.
- **A failure here never undoes the payment.**

## Done when

- [ ] The link has the right number and the text holds the bill number,
      items, GST lines and total.
- [ ] A bill with no phone gives 409 `bill.no_phone`.
- [ ] `sentOnWhatsAppAt` is set and `bill.sent` is sent.
- [ ] A long bill's text is cut with "and N more".

## Open questions

- **D7 is still a proposal:** `wa.me` link (free, the cashier taps Send) or
  the WhatsApp Business API (paid, automatic). This spec assumes `wa.me`.
- **A PDF of the bill:** should the message carry a link to a PDF served
  through the Cloudflare Tunnel? That would put bills on the internet behind a
  hard-to-guess link; this spec leaves it out.
