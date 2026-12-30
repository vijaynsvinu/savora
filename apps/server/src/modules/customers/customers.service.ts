import type {
  ICustomerCard,
  IOrder,
  IStaffContext,
  TSetOrderCustomerBody,
} from '@savora/shared';

import { AppError } from '../../lib/AppError';
import type { TDb } from '../../lib/db';
import { runInTransaction, type TTx } from '../../lib/transaction';
import {
  assertOrderOpen,
  readBranchOrder,
  recordOrderChange,
} from '../orders/billChange';
import { presentOrder } from '../orders/orderReader';

const USUAL_DISH_BILLS = 10;
const NO_POINTS = { pointsAvailable: null, pointValuePaise: null };

/** The dish on most of the last paid bills. Of two as common, the one eaten most recently. */
async function findUsualDish(
  db: TDb,
  customerId: string,
): Promise<string | null> {
  const orders = await db.order.findMany({
    // A cancelled bill's order stays billed, so the bill says whether it counts
    where: {
      customerId,
      status: 'billed',
      deletedAt: null,
      NOT: { bill: { is: { status: 'cancelled' } } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: USUAL_DISH_BILLS,
    select: {
      lines: {
        where: { deletedAt: null, status: 'active' },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        // By dish, so its sizes count as one; the line's own name carries the size
        select: {
          variant: { select: { item: { select: { id: true, name: true } } } },
        },
      },
    },
  });
  // Newest bills first, so a tie stays with the dish seen first
  const bills = new Map<string, { name: string; count: number }>();

  for (const order of orders) {
    const dishes = new Map(
      order.lines.map(({ variant }) => [variant.item.id, variant.item.name]),
    );

    for (const [id, name] of dishes) {
      bills.set(id, { name, count: (bills.get(id)?.count ?? 0) + 1 });
    }
  }

  let usual: string | null = null;
  let most = 0;

  for (const { name, count } of bills.values()) {
    if (count > most) {
      usual = name;
      most = count;
    }
  }

  return usual;
}

export async function lookupCustomer(
  db: TDb,
  phone: string,
): Promise<ICustomerCard | null> {
  const customer = await db.customer.findFirst({
    where: { phone, deletedAt: null },
  });

  if (!customer) return null;

  return {
    id: customer.id,
    phone: customer.phone,
    name: customer.name,
    visitCount: customer.visitCount,
    pointsBalance: customer.pointsBalance,
    usualDish: await findUsualDish(db, customer.id),
    lastVisitAt: customer.lastVisitAt?.toISOString() ?? null,
  };
}

/**
 * The one customer with this phone, made if new. A name typed now fills an empty one and never
 * replaces a saved one. `nameIfNew` names only a customer made now.
 */
export async function findOrCreateCustomer(
  tx: TTx,
  phone: string,
  name: string | null,
  nameIfNew: string | null = name,
): Promise<{ id: string; name: string | null }> {
  const known = await tx.customer.findUnique({ where: { phone } });
  const select = { id: true, name: true } as const;

  if (!known) {
    return tx.customer.create({
      data: { phone, phoneLast4: phone.slice(-4), name: nameIfNew },
      select,
    });
  }

  if (!known.deletedAt && (known.name || !name)) return known;

  return tx.customer.update({
    where: { id: known.id },
    data: { deletedAt: null, name: known.name ?? name },
    select,
  });
}

export async function setOrderCustomer(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
  { phone, name }: TSetOrderCustomerBody,
): Promise<IOrder> {
  return runInTransaction(db, async (tx) => {
    const row = await readBranchOrder(tx, orderId, actor.branchId);

    assertOrderOpen(row);

    const typed = name || null;
    // What this bill already says stays for the same phone, and on a delivery, which is for the
    // person named when it was opened
    const keptName =
      row.orderType === 'delivery' || row.customerPhone === phone
        ? row.customerName
        : null;
    const customer = await findOrCreateCustomer(
      tx,
      phone,
      typed,
      typed ?? (row.orderType === 'delivery' ? row.customerName : null),
    );
    const billName = typed ?? keptName ?? customer.name;

    if (
      row.customerId === customer.id &&
      row.customerName === billName &&
      row.customerPhone === phone
    ) {
      return presentOrder(row);
    }

    await tx.order.update({
      where: { id: orderId },
      data: {
        customerId: customer.id,
        customerName: billName,
        customerPhone: phone,
        // One customer's points never pay for another's bill
        ...(row.customerId !== customer.id && NO_POINTS),
      },
    });

    return recordOrderChange(tx, actor, {
      orderId,
      action: 'order.customer.set',
      event: 'bill.updated',
      // Ids only: the phone and name stay out of the audit log
      before: { customerId: row.customerId },
      after: { customerId: customer.id },
    });
  });
}

export async function removeOrderCustomer(
  db: TDb,
  actor: IStaffContext,
  orderId: string,
): Promise<IOrder> {
  return runInTransaction(db, async (tx) => {
    const row = await readBranchOrder(tx, orderId, actor.branchId);

    assertOrderOpen(row);

    if (row.orderType === 'delivery') {
      throw new AppError(
        409,
        'order.delivery_needs_phone',
        'A delivery bill keeps its phone number. Change it instead.',
      );
    }

    if (!row.customerPhone) return presentOrder(row);

    await tx.order.update({
      where: { id: orderId },
      data: {
        customerId: null,
        customerName: null,
        customerPhone: null,
        ...NO_POINTS,
      },
    });

    return recordOrderChange(tx, actor, {
      orderId,
      action: 'order.customer.remove',
      event: 'bill.updated',
      before: { customerId: row.customerId },
      after: { customerId: null },
    });
  });
}
