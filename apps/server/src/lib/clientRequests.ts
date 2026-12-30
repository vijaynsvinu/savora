import { createHash } from 'node:crypto';

import { Prisma } from '../generated/prisma/client';
import { AppError } from './AppError';
import type { TDb } from './db';
import { runInTransaction, type TTx } from './transaction';

export interface IClientRequest {
  /** The id the device made for this change (UUID). The same id sent again is a resend. */
  id: string;
  branchId: string;
  /** What the change is, like `kot.send`. Keeps one id from being used for two different changes. */
  kind: string;
  /**
   * The request as the route parsed it. A resend must carry the same body (key order does not
   * matter); the same id with a different body is refused.
   */
  body: unknown;
}

export interface IRunOnceResult<T> {
  /** The answer as JSON sends it: new, or the one saved the first time. The same shape either way. */
  result: T;
  /** True for a resend. Routes answer 200 then, instead of the 201 of the first time. */
  isRepeat: boolean;
}

// Keys sorted at every level, so the same body hashes the same however a route built the object
function toCanonicalJson(value: unknown): string {
  return JSON.stringify(value ?? null, (_key, inner: unknown) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(
          Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : inner,
  );
}

function hashBody(body: unknown): string {
  return createHash('sha256').update(toCanonicalJson(body)).digest('hex');
}

async function findSavedAnswer<T>(
  db: TDb | TTx,
  request: IClientRequest,
): Promise<IRunOnceResult<T> | null> {
  const saved = await db.clientRequest.findUnique({
    where: { id: request.id },
    select: { branchId: true, kind: true, requestHash: true, response: true },
  });

  if (!saved) return null;

  // Another branch's id, the same id for another change, or the same id with another body:
  // never hand back an answer that is not for this exact request, and never drop a different change
  if (
    saved.branchId !== request.branchId ||
    saved.kind !== request.kind ||
    saved.requestHash !== hashBody(request.body)
  ) {
    throw new AppError(
      409,
      'request.id_reused',
      'This request id was already used for something else.',
    );
  }

  return { result: JSON.parse(saved.response) as T, isRepeat: true };
}

// Only a clash on ClientRequest itself: a unique clash inside the work is a real error and must show
function isDuplicateIdError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002' &&
    error.meta?.modelName === 'ClientRequest'
  );
}

/**
 * Runs a change at most once for an id the device made (decision D6, rule 3 in
 * docs/rules/clashes-and-failures.md). The first time, `work` runs in one transaction and its answer
 * is saved with the id, in that same transaction. A resend of the same id gets the saved answer and
 * writes nothing, so a phone that lost the reply can safely send again.
 *
 * Use it for a change that makes no row of its own with the device's id, like a send to the kitchen
 * a cancel or a payment (which may make two rows, or none). Where the device's id is the new row's
 * id (an order), the service looks that row up first instead.
 *
 * The answer is saved as JSON text and BOTH calls return it read back from that text, so the first
 * call and a resend get the same shape (dates as ISO strings, as on the wire). Type `T` as the shared
 * answer type the route sends, not as Prisma rows with `Date`s. A change with no answer saves `null`.
 */
export async function runOnce<T>(
  db: TDb,
  request: IClientRequest,
  work: (tx: TTx) => Promise<T>,
): Promise<IRunOnceResult<T>> {
  try {
    return await runInTransaction(db, async (tx) => {
      const saved = await findSavedAnswer<T>(tx, request);

      if (saved) return saved;

      const response = JSON.stringify((await work(tx)) ?? null);

      await tx.clientRequest.create({
        data: {
          id: request.id,
          branchId: request.branchId,
          kind: request.kind,
          requestHash: hashBody(request.body),
          response,
        },
      });

      return { result: JSON.parse(response) as T, isRepeat: false };
    });
  } catch (error) {
    // Two copies of one request in flight together: the other one saved first, so answer with its result
    if (!isDuplicateIdError(error)) throw error;

    const saved = await findSavedAnswer<T>(db, request);

    if (!saved) throw error;

    return saved;
  }
}
