# Bill design and payslip design

| Key        | Value                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------ |
| Module     | Settings (feature plan, Module 7, items 4 and 5)                                                                   |
| Build plan | 6.4 `feature/bill-design`, W8 (editors)                                                                            |
| Screens    | Bill design `f-billdesign`, payslip design `f-payslipdesign`, bill layout `set-bill`, printed bill `common-prints` |
| Depends on | [Business and tax settings](settings-business-tax-numbering.md), [Printing](everyday-printing.md)                  |
| Status     | Not built                                                                                                          |

## What it does

The owner makes the printed bill and the payslip look the way they want, in
one three-pane editor: the sections on the left (each on or off, moved up or
down), a live preview in the middle that can be tapped, and the picked
section's options on the right, with ready layouts, paper and text size. Every
bill and payslip uses the saved design.

## User flow

Starts from BUILD-NOTES "Flow: Bill and payslip design".

```mermaid
flowchart TD
  n0[["Settings, bill design (f-billdesign)"]]
  n1["Pick a ready layout"]
  n0 --> n1
  n2["Turn sections on or off, move them up or down"]
  n1 --> n2
  n3["Change paper size and text size, edit the thank you note"]
  n2 --> n3
  n4["App: The preview changes as you go"]
  n3 --> n4
  d1{"GST is on and the tax section is off?"}
  n4 --> d1
  w1["App: Keeps the GST section on: the bill must show it"]
  d1 -->|Yes| w1
  w1 --> n5
  d1 -->|No| n5["Print a test, then Save"]
  d2{"Test print worked?"}
  n5 --> d2
  w2["App: Shows the printer problem, design still saves"]
  d2 -->|No| w2
  n6[["Settings, payslip design, works the same way (f-payslipdesign)"]]
  d2 -->|Yes| n6
  w2 --> n6
  n7(["Every bill and payslip uses the saved design"])
  n6 --> n7
```

1. Settings, **Bill design**. Pick a ready layout.
2. Tap a section in the list or in the preview; the right pane shows its
   switch, Move up and Move down, and its options (rate, HSN code, item notes
   for Items; one line or CGST and SGST for Tax).
3. Pick paper (58 mm, 80 mm, A4), text size and the bill's language.
4. **Print a test**, then **Save**.
5. **Payslip design** works the same way, with A4, A5 or Phone (for WhatsApp).
6. On phones the editor is one column with Edit and Preview tabs.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Bill design (f-billdesign)
  participant REN as packages/shared renderBill (layout to lines)
  participant API as PUT /api/v1/settings/bill.design
  participant SVC as settings.service
  participant PR as lib/printing
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Counters and printers
  P->>UI: Moves Customer above Items, 58 mm
  UI->>REN: renderBill(sampleBill, design)
  REN-->>UI: Preview lines
  P->>UI: Print a test
  UI->>API: POST /printers/:printerId/test-design (design)
  API->>PR: Print the sample bill with this design
  P->>UI: Save
  UI->>API: PUT /settings/bill.design (value, version)
  API->>SVC: saveSetting(staff, 'bill.design', body)
  alt GST on and the tax section off
    SVC-->>UI: 400 design.gst_required
  end
  SVC->>DB: Transaction: Setting bill.design, AuditLog, Event
  SVC-->>UI: 200 ISetting
  SVC-)RT: After commit: design.saved
  RT-)O: The next bill uses it
```

## API

| Method | Path                               | Permission        | Body                 | Answer     |
| ------ | ---------------------------------- | ----------------- | -------------------- | ---------- |
| PUT    | `/settings/bill.design`            | `settings.manage` | `{ value, version }` | `ISetting` |
| PUT    | `/settings/payslip.design`         | `settings.manage` | `{ value, version }` | `ISetting` |
| POST   | `/printers/:printerId/test-design` | `settings.manage` | `{ kind, design }`   | `204`      |

```ts
const billSections = z.enum([
  'logo',
  'name_address',
  'gstin_fssai',
  'bill_info',
  'customer',
  'items',
  'tax',
  'total',
  'amount_in_words',
  'paid_by',
  'upi_qr',
  'thank_you',
]);
settingSchemas['bill.design'] = z.object({
  layout: z.string(), // the ready layout it started from
  paper: z.enum(['58mm', '80mm', 'a4']),
  textSize: z.enum(['small', 'normal', 'large']),
  language: languageSchema,
  sections: z.array(
    z.object({
      id: billSections,
      on: z.boolean(),
      options: z.record(z.string(), z.unknown()),
    }),
  ),
  thankYouNote: z.string().max(120),
});
settingSchemas['payslip.design'] = z.object({
  layout: z.string(),
  paper: z.enum(['a4', 'a5', 'phone']),
  textSize: z.enum(['small', 'normal', 'large']),
  sections: z.array(
    z.object({
      id: z.string(),
      on: z.boolean(),
      options: z.record(z.string(), z.unknown()),
    }),
  ),
  footerNote: z.string().max(200),
});
```

## Data

| Table                       | Reads or writes | What changes                    |
| --------------------------- | --------------- | ------------------------------- |
| Setting                     | writes          | `bill.design`, `payslip.design` |
| AuditLog, Event, SyncOutbox | writes          | One each                        |

## Live events

| Event          | Sent when         | Screens that update                       |
| -------------- | ----------------- | ----------------------------------------- |
| `design.saved` | A design is saved | Counters (print preview), payslip screens |

## Permissions

`settings.manage`.

## Rules and edge cases

- **One renderer:** `renderBill` and `renderPayslip` in `packages/shared` turn
  a bill and a design into lines. The preview, the ESC/POS printer, browser
  printing and the WhatsApp text all use it, so they always match.
- **GST details stay on** when the business has a GSTIN (BUILD-NOTES rule).
- **UPI QR** prints only on unpaid bills (pre-bills).
- **Reprints** of old bills use the current design (only the values are
  frozen, not the look).
- **58 mm** has about 32 characters a line, 80 mm about 48 (prototype note);
  long item names wrap.

## Done when

- [ ] Saving a design with GST on and the tax section off gives 400.
- [ ] The preview, printed bill and WhatsApp text come from one renderer and
      match.
- [ ] 58 mm and 80 mm wrap within their line widths.
- [ ] The UPI QR shows on pre-bills only.
- [ ] `design.saved` reaches the counters.

## Open questions

- **Bill language vs screen language:** a bill in Tamil needs item names in
  Tamil (translations) and a printer font that has Tamil letters. ESC/POS
  printers often can't; print Tamil as a picture?
- **HSN codes** on bills need an HSN field on items (also asked in
  [Sales and GST reports](reports-sales-and-gst.md)).
