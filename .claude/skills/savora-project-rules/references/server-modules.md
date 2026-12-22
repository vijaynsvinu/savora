# Server modules (apps/server)

The server is a bare starting point today (`src/index.ts`, `src/env.ts`, empty Prisma schema). The first real module sets the pattern, and every other module copies it. Below is the pattern to use for that first module. If the repo already has one by the time you read this, **copy it instead**.

## Layout

```text
apps/server/src/
├── index.ts                 # create app, mount routers, Socket.IO, listen
├── env.ts                   # loadEnv() (Zod), add new settings here + .env.example
├── lib/
│   ├── db.ts                # the single PrismaClient (better-sqlite3 adapter, WAL)
│   ├── AppError.ts
│   ├── errorHandler.ts
│   ├── auth.ts              # authenticateDevice, authenticateStaff, requirePermission
│   ├── audit.ts             # writeAuditLog(tx, ...)
│   ├── events.ts            # saveAndEmitEvent(tx, ...)  (see realtime-events.md)
│   └── numbering.ts         # nextBillNumber(tx, branchId), nextKotNumber, nextTokenNumber
└── modules/
    └── billing/
        ├── billing.routes.ts
        ├── billing.service.ts
        └── billing.schemas.ts   # only re-exports / small server-only pieces; real schemas are in @savora/shared
```

## Routes: parse, call, respond

```ts
import { Router } from 'express';
import { addBillItemBodySchema, billIdParamsSchema } from '@savora/shared';

import { authenticateStaff, requirePermission } from '../../lib/auth';
import { addBillItem } from './billing.service';

export const billingRouter = Router();

billingRouter.use(authenticateStaff);

billingRouter.post(
  '/bills/:billId/items',
  requirePermission('billing.create'),
  async (req, res) => {
    const { billId } = billIdParamsSchema.parse(req.params);
    const body = addBillItemBodySchema.parse(req.body);

    const bill = await addBillItem(req.staff, billId, body);

    res.status(201).json(bill);
  },
);
```

- No try/catch. A `ZodError` becomes `400`, an `AppError` its own status, anything else `500` (logged once).
- The caller's identity (`req.staff` with `staffId`, `branchId`, `permissions`) comes from the token, **never** from the body or URL.

## Service: rules + Prisma, one transaction per change

```ts
export async function addBillItem(
  staff: IStaffContext,
  billId: string,
  body: AddBillItemBody,
): Promise<IBill> {
  return db.$transaction(async (tx) => {
    const bill = await tx.bill.findFirst({
      where: { id: billId, branchId: staff.branchId, deletedAt: null },
    });

    if (!bill) throw new AppError(404, 'bill.not_found', 'Bill not found.');
    if (bill.status !== 'open')
      throw new AppError(409, 'bill.already_closed', 'This bill is closed.');

    const dish = await tx.menuItem.findFirst({
      where: { id: body.menuItemId, branchId: staff.branchId, deletedAt: null },
    });

    if (!dish)
      throw new AppError(404, 'menu_item.not_found', 'Dish not found.');

    // Price is copied onto the line, so later menu price changes don't alter old bills
    const line = await tx.billItem.create({
      data: {
        billId,
        menuItemId: dish.id,
        quantityThousandths: body.quantityThousandths,
        unitPricePaise: dish.pricePaise,
        taxRateBasisPoints: dish.taxRateBasisPoints,
      },
    });

    await writeAuditLog(tx, staff, 'bill.item_added', {
      billId,
      lineId: line.id,
    });

    const updatedBill = await getBillWithTotals(tx, billId);

    await saveAndEmitEvent(tx, staff.branchId, 'bill.item_added', updatedBill);

    return updatedBill;
  });
}
```

Notes:

- **Totals are calculated by the shared helper** (`calculateBillTotals` in `packages/shared`), the same function the clients use for the preview, so the numbers always match.
- Throw early with the plain `if` guards, one per rule. Same readability style as the style skills.
- Expected failures only: not found `404`, wrong state `409`, not allowed `403`, bad input `400` (Zod does it).
- `db.$transaction` for any change that touches two or more tables, and always when it also writes an event.
- Don't `emit` inside the transaction before it commits. `saveAndEmitEvent` writes the event row inside the transaction and emits after commit (see realtime-events.md).

## AppError and the error response

```ts
export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string, // stable key the clients translate, e.g. 'bill.already_closed'
    message: string, // English, for logs and developers
  ) {
    super(message);
  }
}
```

Response body for errors (confirm with Vijay in the first module's PR, then keep it):

```json
{
  "error": { "code": "bill.already_closed", "message": "This bill is closed." }
}
```

Success responses return the resource as JSON (`res.json(bill)`, lists as `{ items, nextCursor }`). The typed client in `packages/api-client` turns an error body into an `ApiError` with `code`.

## Auth and permissions

- **Device layer:** an approved device sends its device token; unknown devices are refused before any login screen.
- **Staff layer:** PIN or password → short-lived JWT carrying `staffId`, `branchId` and the role's permission keys.
- `requirePermission('billing.discount')` checks the key from the JWT. Permission keys are constants in `packages/shared`, so the UI hides what the server would refuse.
- Hash PINs and passwords (bcrypt or argon2). Rate-limit the sign-in route. Never log them.

## Prisma and SQLite

- One client in `lib/db.ts`. Only services (or query files) import it.
- Always `select` or build a typed result, never return a whole row that has secrets.
- Money, quantity, rate columns are `Int` (or `BigInt` if a total can pass 2^31 paise, about ₹2 crore). Decide once, in the schema PR.
- Migrations: `pnpm db:migrate` creates a folder under `prisma/migrations/`. Commit it. Name migrations for what changed.
- List endpoints are paginated or bounded (by day, by status). A restaurant can have years of bills.

## Settings

New environment variable → add to the Zod schema in `src/env.ts`, add to `.env.example` with a comment, never commit `.env`.
