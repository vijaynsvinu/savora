# Printers, stations and printing

| Key        | Value                                                                                                                                               |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Everyday screens (feature plan, item 4); Kitchen items 2 and 3; Settings item 6; Billing item 10                                                    |
| Build plan | 3.2 `feature/stations-and-printers`, 6.1 `feature/print-escpos`, 6.2 `feature/print-backup-fallback`, W4                                            |
| Screens    | Printers `set-printers`, phone printers `set-ph-printers`, printed bill and KOT `common-prints`                                                     |
| Depends on | [Bill design](settings-bill-and-payslip-design.md), [KOT creation](kitchen-kot-creation-and-routing.md), [Notifications](everyday-notifications.md) |
| Status     | Not built (the Station table exists from 1.1)                                                                                                       |

## What it does

The server prints bills and KOTs on USB or network thermal printers (ESC/POS),
58 or 80 mm, with browser printing as the fallback. Each kitchen station (main
kitchen, tandoor, juice counter) is linked to its printer and a backup
printer. If a station's printer is offline, its KOT goes to the backup and the
counter gets an alert. Reprints are marked "Duplicate".

## User flow

```mermaid
flowchart TD
  s1[["Settings, Printers (set-printers)"]] --> a1["Add printer: USB or network, address, paper 58 or 80 mm"]
  a1 --> a2["Test print"]
  a2 --> d1{"Printed?"}
  d1 -->|No| a3["App: Says what failed (not found, no paper), try again"]
  d1 -->|Yes| a4["Link printers to stations and the counter, pick a backup printer"]
  a4 --> e0(["Saved"])
  p0["App: A bill or KOT needs printing"] --> p1{"Station printer answers?"}
  p1 -->|Yes| p2(["Printed"])
  p1 -->|No| p3{"Backup printer answers?"}
  p3 -->|Yes| p4["App: Prints there, alerts the counter: Juice counter printer offline"]
  p3 -->|No| p5["App: Alerts the counter, the ticket stays on the kitchen screen"]
  p5 --> p6["Counter can print it from the browser"]
  p4 --> p2
  p6 --> p2
```

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant SVC as kot.service or bills.service (after commit)
  participant PQ as lib/printing queue
  participant P1 as Station printer
  participant P2 as Backup printer
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant C as Counter
  SVC-)PQ: print(job: kind, id, printerId, copyLabel)
  PQ->>DB: Read the bill or KOT, the design, the printer
  PQ->>PQ: renderBill or renderKot, then ESC/POS bytes
  PQ->>P1: Send (USB or TCP 9100), wait up to 5 seconds
  alt No answer
    PQ->>P2: Send to the station's backup printer
    PQ->>DB: Transaction: Notification (system, printer offline), Event
    PQ-)RT: printer.alert
    RT-)C: Alert: Juice counter printer is offline, tickets go to the kitchen printer
  end
  alt Backup also fails
    PQ-)RT: printer.alert (print from the browser)
    RT-)C: Print button for the job in the browser
  end
  PQ->>DB: printedAt on the KOT, printCount on the bill
```

## API

| Method | Path                        | Permission        | Body                     | Answer                            |
| ------ | --------------------------- | ----------------- | ------------------------ | --------------------------------- |
| GET    | `/printers`                 | `settings.manage` | none                     | `IPrinter[]` (with online status) |
| POST   | `/printers`                 | `settings.manage` | `savePrinterBodySchema`  | `201 IPrinter`                    |
| PUT    | `/printers/:printerId`      | `settings.manage` | `savePrinterBodySchema`  | `IPrinter`                        |
| DELETE | `/printers/:printerId`      | `settings.manage` | none                     | `204`                             |
| POST   | `/printers/:printerId/test` | `settings.manage` | none                     | `{ ok, message }`                 |
| GET    | `/stations`                 | `kot.view`        | none                     | `IStation[]`                      |
| PUT    | `/stations`                 | `settings.manage` | `saveStationsBodySchema` | `IStation[]`                      |
| GET    | `/print-jobs/:jobId/html`   | `bill.create`     | none                     | HTML for browser printing         |

```ts
savePrinterBodySchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(40),
  connection: z.enum(['usb', 'network']),
  address: z.string().max(100), // USB device path, or IP:port
  paperWidth: z.union([z.literal(58), z.literal(80)]),
  role: z.enum(['counter', 'station']),
});
saveStationsBodySchema = z.object({
  stations: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().min(1).max(40),
      printerId: z.uuid().nullable(),
      backupPrinterId: z.uuid().nullable(),
    }),
  ),
});
```

## Data

| Table                       | Reads or writes | What changes                         |
| --------------------------- | --------------- | ------------------------------------ |
| Printer                     | writes          | Printers (the table is added in 3.2) |
| Station                     | writes          | Printer and backup printer links     |
| Kot, Bill                   | writes          | `printedAt`, `printCount`            |
| Notification                | writes          | Printer offline                      |
| AuditLog, Event, SyncOutbox | writes          | Printer and station changes          |

## Live events

| Event                 | Sent when                      | Screens that update                           |
| --------------------- | ------------------------------ | --------------------------------------------- |
| `printer.alert` (new) | A printer fails, or comes back | Counter alert, printers list, owner Needs you |
| `setting.changed`     | Printers or stations are saved | Settings on other devices                     |

## Permissions

`settings.manage` to set up printers; printing itself follows the action that
asked for it.

## Rules and edge cases

- **Printing never blocks saving:** a bill or KOT is saved first; printing runs
  after commit, and a failure only alerts.
- **KOT layout:** big type for the table and quantities, no prices (the
  prototype); bill layout from the bill design.
- **"Duplicate"** on every bill print after the first.
- **USB in Docker:** the printer device is passed into the container (risk
  noted in the build plan; test with a real printer before 6.1).
- **A test print** is the only way to know a printer works; status shows the
  last result.

## Done when

- [ ] ESC/POS output for 58 and 80 mm matches the renderer's lines.
- [ ] A station printer that does not answer in 5 seconds sends the job to the
      backup and raises `printer.alert`.
- [ ] Both failing gives a browser print option on the counter.
- [ ] Reprints say "Duplicate" and raise `printCount`.
- [ ] Saving a bill succeeds even when every printer is off.

## Open questions

- **The ESC/POS library** is decision D8.
- **Printer model for testing** (build plan risk): which printer does the
  restaurant have?
