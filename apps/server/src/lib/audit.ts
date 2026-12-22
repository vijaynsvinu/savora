import type { TTx } from './transaction';

export interface IAuditInput {
  branchId: string;
  /** What was changed, like `device` or `bill`. */
  entity: string;
  entityId: string;
  /** What was done, like `device.approve`. */
  action: string;
  /** The signed-in person, or nothing when nobody was signed in (a device joining). */
  userId?: string | null;
  /** The reason the person typed, for changes that need one. */
  reason?: string;
  /** The row before the change. Never put a secret, PIN or hash in it. */
  before?: unknown;
  /** The row after the change. Never put a secret, PIN or hash in it. */
  after?: unknown;
}

function toJson(value: unknown): string | null {
  return value === undefined || value === null ? null : JSON.stringify(value);
}

/**
 * Writes one audit row. Call it inside the same transaction as the change, so the change and its
 * record are saved together or not at all.
 */
export async function writeAuditLog(
  tx: TTx,
  input: IAuditInput,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      branchId: input.branchId,
      entity: input.entity,
      entityId: input.entityId,
      action: input.action,
      userId: input.userId ?? null,
      reason: input.reason ?? null,
      before: toJson(input.before),
      after: toJson(input.after),
    },
  });
}
