import { newId } from '@savora/shared';
import { z } from 'zod';

import type { TDb } from './db';
import { safeJson } from './safeJson';
import { runInTransaction } from './transaction';

/** A business-wide setting row. It is not in SETTING_DEFINITIONS, so no screen can change it. */
const SERVER_ID_KEY = 'server.id';

/**
 * This server's own id, made at its first start and kept with the data, so a restore on a new
 * computer keeps it and paired phones still know their shop.
 */
export async function ensureServerId(db: TDb): Promise<string> {
  return runInTransaction(db, async (tx) => {
    const found = await tx.setting.findFirst({
      where: { key: SERVER_ID_KEY, branchId: null, deletedAt: null },
      select: { value: true },
      orderBy: { id: 'asc' },
    });

    if (found) {
      const id = z.uuid().safeParse(safeJson(found.value));

      // A new id here would unpair every phone, so the server stops and says what is wrong
      if (!id.success) {
        throw new Error(
          'The server.id setting is damaged. Restore the latest backup.',
        );
      }

      return id.data;
    }

    const serverId = newId();

    await tx.setting.create({
      data: { key: SERVER_ID_KEY, value: JSON.stringify(serverId) },
    });

    return serverId;
  });
}
