import type { IStaffContext, TPermission } from '@savora/shared';

import { AppError } from '../../lib/AppError';
import type { TDb } from '../../lib/db';
import { verifyStaffPin } from './auth.service';

export interface IApproval {
  approverStaffId?: string;
  approverPin?: string;
}

/**
 * The manager whose PIN was typed on the person's own device, or null when none was typed. Never
 * inside a transaction.
 */
export async function verifyApprover(
  db: TDb,
  actor: IStaffContext,
  { approverStaffId, approverPin }: IApproval,
  permission: TPermission,
): Promise<string | null> {
  // The owner's password sign-in from the internet has no device to count wrong PINs on
  if (!approverStaffId || !approverPin || !actor.deviceId) return null;

  const approver = await verifyStaffPin(
    db,
    { id: actor.deviceId, branchId: actor.branchId },
    { staffId: approverStaffId, pin: approverPin },
  );

  if (!approver.role.permissions.some((row) => row.permission === permission)) {
    throw new AppError(
      403,
      'auth.forbidden',
      'You are not allowed to do this.',
    );
  }

  return approver.id;
}
