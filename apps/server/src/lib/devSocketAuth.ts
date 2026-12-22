import { clientKindSchema } from '@savora/shared';

import type { TDb } from './db';
import type { ISocketIdentity, TSocketAuthenticator } from './realtime';

/**
 * TEMPORARY, until device and staff sign-in exist (1.4 and 1.5).
 * It trusts the branch id a client sends, so it is refused in production.
 * Replace it with the real authenticator, and delete this file.
 */
export function createDevSocketAuthenticator(
  db: TDb,
  nodeEnv: string,
): TSocketAuthenticator {
  return async (handshakeAuth): Promise<ISocketIdentity> => {
    if (nodeEnv === 'production') {
      throw new Error('Sign-in for live connections is not built yet.');
    }

    const branchId = String(handshakeAuth.branchId ?? '');
    const branch = await db.branch.findFirst({
      where: { id: branchId, deletedAt: null },
    });

    if (!branch) throw new Error('Unknown branch.');

    return {
      branchId,
      name: String(handshakeAuth.name ?? 'Device'),
      // A kind that is not in the list refuses the connection
      kind: clientKindSchema.parse(handshakeAuth.kind ?? 'counter'),
    };
  };
}
