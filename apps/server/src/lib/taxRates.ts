import type { TTx } from './transaction';

/** The id of a live GST rate of this size, made when the shop does not have one yet. */
export async function ensureTaxRate(tx: TTx, rateBp: 0 | 500): Promise<string> {
  const found = await tx.taxRate.findFirst({
    where: { rateBp, deletedAt: null },
    select: { id: true },
    orderBy: { id: 'asc' },
  });

  if (found) return found.id;

  const made = await tx.taxRate.create({
    data: { name: rateBp ? 'GST 5%' : 'No GST', rateBp },
    select: { id: true },
  });

  return made.id;
}
