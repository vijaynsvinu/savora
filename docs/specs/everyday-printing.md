# Printers, stations and printing

| Key        | Value                                                                                                                                               |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Everyday screens (feature plan, item 4); Kitchen items 2 and 3; Settings item 6; Billing item 10                                                    |
| Build plan | 3.2 `feature/stations-and-printers`, 6.1 `feature/print-escpos`, 6.2 `feature/print-backup-fallback`, W4                                            |
| Screens    | Printers `set-printers`, phone printers `set-ph-printers`, printed bill and KOT `common-prints`                                                     |
| Depends on | [Bill design](settings-bill-and-payslip-design.md), [KOT creation](kitchen-kot-creation-and-routing.md), [Notifications](everyday-notifications.md) |
| Status     | Printers, stations and their links are built (3.2). Printing itself (6.1), the backup and alerts (6.2) and the screens (W4) are not                 |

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
  d1 -->|"No, or printing not built yet"| a3["App: Says what failed; the printer is still saved"]
  d1 -->|Yes| a4
  a3 --> a4["Link printers to stations and the counter, pick a backup printer"]
  a4 --> d2{"Someone else saved the stations since?"}
  d2 -->|Yes| r1["App: Asks to read them again"]
  d2 -->|No| d3{"A station with dishes left out?"}
  d3 -->|Yes| r2["App: Move its dishes first"]
  d3 -->|No| e0(["Saved"])
  s1 --> x1["Delete a printer"]
  x1 --> d4{"A station uses it?"}
  d4 -->|Yes| r3["App: Change the station first"]
  d4 -->|No| e1(["Deleted"])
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

### Set up printers and stations (built in 3.2)

```mermaid
sequenceDiagram
  autonumber
  actor P as Owner
  participant UI as Printers (set-printers)
  participant API as /api/v1/printers and /stations
  participant SVC as printers.service, stations.service
  participant DB as SQLite (Prisma)
  participant RT as Socket.IO
  participant O as Settings on other devices
  P->>UI: Adds a printer, links it to a station
  UI->>API: POST /printers, then PUT /stations
  API->>SVC: createPrinter, saveStations
  alt Old station list, a station with dishes left out, or a printer in use deleted
    SVC-->>UI: 409 request.conflict, station.in_use or printer.in_use
  else Saved
    SVC->>DB: Transaction: Printer or Station rows, AuditLog, Event
    SVC-->>UI: 201 IPrinter, 200 IStationList
    SVC-)RT: After commit: printer.changed
    RT-)O: Reload printers or stations
  end
  P->>UI: Test print
  UI->>API: POST /printers/:printerId/test
  API-->>UI: ok false, printing is not built yet (6.1)
```

### Print a job (6.1 and 6.2)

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

| Method | Path                        | Permission                                     | Body                     | Answer                     |
| ------ | --------------------------- | ---------------------------------------------- | ------------------------ | -------------------------- |
| GET    | `/printers`                 | `settings.manage`                              | none                     | `IPrinter[]`               |
| POST   | `/printers`                 | `settings.manage`                              | `savePrinterBodySchema`  | `201 IPrinter`             |
| PUT    | `/printers/:printerId`      | `settings.manage`                              | `savePrinterBodySchema`  | `IPrinter`                 |
| DELETE | `/printers/:printerId`      | `settings.manage`                              | none                     | `204`                      |
| POST   | `/printers/:printerId/test` | `settings.manage`                              | none                     | `{ ok, message }`          |
| GET    | `/stations`                 | `kot.view`, `settings.manage` or `menu.manage` | none                     | `IStationList`             |
| PUT    | `/stations`                 | `settings.manage`                              | `saveStationsBodySchema` | `IStationList`             |
| GET    | `/print-jobs/:jobId/html`   | `bill.create`                                  | none                     | HTML for the browser (6.1) |

```ts
savePrinterBodySchema = z.object({
  id: z.uuid(), // made on the device; the same as the path on PUT
  name: z.string().trim().min(1).max(40),
  connection: z.enum(['usb', 'network']),
  // network: a private IPv4, with a port or 9100. usb: the device path
  address: z.string().trim().min(1).max(100), // usb: also /dev/usb/lp0 or a name
  paperWidth: z.union([z.literal(58), z.literal(80)]),
  role: z.enum(['counter', 'station']),
});
saveStationsBodySchema = z.object({
  version: z.number().int().min(0), // as GET /stations answered it
  // The whole list, 1 to 20: a station left out is removed
  stations: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().trim().min(1).max(40),
      printerId: z.uuid().nullable(),
      backupPrinterId: z.uuid().nullable(),
    }),
  ),
});
```

## Data

| Table           | Reads or writes | What changes                         |
| --------------- | --------------- | ------------------------------------ |
| Printer         | writes          | Printers (the table is added in 3.2) |
| Station         | writes          | Printer and backup printer links     |
| Branch          | writes          | `stationVersion`                     |
| Kot, Bill       | writes          | `printedAt`, `printCount`            |
| Notification    | writes          | Printer offline                      |
| AuditLog, Event | writes          | Printer and station changes          |

## Live events

| Event                 | Sent when                      | Screens that update                           |
| --------------------- | ------------------------------ | --------------------------------------------- |
| `printer.alert` (new) | A printer fails, or comes back | Counter alert, printers list, owner Needs you |
| `printer.changed`     | Printers or stations are saved | Printer and station settings on other devices |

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
  last result (6.1). Until then it always answers `ok: false`.
- **A network address** must be on the shop's own network (10.x, 172.16 to
  31.x or 192.168.x), so the server is never told to connect elsewhere.
- **Sending a new printer twice** answers the same; the id with other details
  is 409 `request.id_reused`. A removed printer sent again comes back.
- **A printer in use** by a station, as main or backup, can't be deleted (409
  `printer.in_use`). Any printer can be linked, whatever its role.
- **A USB address** is a Linux printer device or a Windows printer's name,
  never a path to another file or share. Printing (6.1) must pass a name to the
  system's printer list and never open it as a file.
- **Two screens:** the station list has a version; saving an old one is 409
  `request.conflict`.
- **Stations:** at least one stays; names are unique ignoring letter case; a
  station with dishes can't be left out (409 `station.in_use`); the backup
  needs a printer and must be a different one.
- **Limits:** 20 printers and 20 stations in a branch.

## Done when

- [x] Printers are added, changed and removed, and one a station uses stays.
- [x] Stations are saved with a printer and a backup, and one with dishes stays.
- [x] The test print never reports success while printing isn't built.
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
