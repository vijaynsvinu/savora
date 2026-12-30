# Server guides

Mirrors `apps/server/`. Each guide sits where its code sits, so to read about a file, look in the same place here.

| Code                                                                 | Guide                                                    | What it covers                                             |
| -------------------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------- |
| `prisma/`, `src/lib/db.ts`, `src/scripts/`                           | [prisma/database.md](prisma/database.md)                 | The tables, the sample data, how to look inside            |
| `src/lib/` (`AppError`, `errorHandler`, `requestLogger`, `shutdown`) | [lib/errors-and-logging.md](lib/errors-and-logging.md)   | The one error shape, the request log, safe shutdown        |
| `src/lib/` (`events`, `presence`, `realtime`, `transaction`)         | [lib/live-events.md](lib/live-events.md)                 | Events and who is connected                                |
| `src/lib/` (`audit`, `numbering`)                                    | [lib/audit-and-numbering.md](lib/audit-and-numbering.md) | The audit log, and bill, KOT and token numbers with no gap |
| `src/lib/rateLimit.ts`                                               | [lib/rate-limits.md](lib/rate-limits.md)                 | Limits on wrong passwords, pairing codes and setup codes   |
| `src/lib/clientRequests.ts`                                          | [lib/safe-resends.md](lib/safe-resends.md)               | A change sent twice is done once                           |
| `src/modules/settings/`                                              | [modules/settings.md](modules/settings.md)               | Saving settings with versions, defaults, 409 on a clash    |
| `src/modules/business/`                                              | [modules/business.md](modules/business.md)               | Business, branch, GST rates and the numbering preview      |
| `src/modules/customers/`                                             | [modules/customers.md](modules/customers.md)             | Customers on a bill, found by phone                        |
| `src/modules/menu/`                                                  | [modules/menu.md](modules/menu.md)                       | Categories, dishes with sizes, translations, the catalogue |
| `src/modules/floor/`                                                 | [modules/floor-plan.md](modules/floor-plan.md)           | Dining areas, tables and where they sit                    |
| `src/modules/printing/`                                              | [modules/printing.md](modules/printing.md)               | Printers and kitchen stations                              |
| `src/modules/orders/`                                                | [modules/orders.md](modules/orders.md)                   | Bills: opening one, adding and changing its dishes         |
| `src/modules/tables/`                                                | [modules/tables.md](modules/tables.md)                   | The table plan, seating and moving a party                 |
| `src/modules/shifts/`                                                | [modules/shifts.md](modules/shifts.md)                   | Start of shift with the cash in the drawer                 |
| `src/modules/setup/`                                                 | [modules/setup.md](modules/setup.md)                     | First-run setup with the setup code, steps and finish      |
| `src/modules/health/`                                                | [modules/health.md](modules/health.md)                   | The health check                                           |
| `src/modules/auth/`, `src/lib/auth.ts`, `jwt.ts`, `passwords.ts`     | [modules/auth.md](modules/auth.md)                       | PIN and password sign-in, the 5 minute lock, permissions   |
| `src/modules/devices/`, `src/lib/deviceAuth.ts`, `permissions.ts`    | [modules/devices.md](modules/devices.md)                 | Pairing, approving and blocking devices, the PIN pad       |
| `src/modules/bills/`                                                 | [modules/bills.md](modules/bills.md)                     | The numbered GST bill, its reprints                        |
| `src/modules/payments/`                                              | [modules/payments.md](modules/payments.md)               | Paying a bill                                              |
| `src/modules/discounts/`                                             | [modules/discounts.md](modules/discounts.md)             | Money off a dish or a bill, with limits and a manager PIN  |

Request files for trying calls by hand are in [docs/api/](../../api/), one per module (`auth.http`, `devices.http`, `health.http`).

New server features add a guide in the matching folder: a new module `src/modules/menu/` gets `modules/menu.md`.
