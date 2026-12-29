import {
  DEVICE_TOKEN_HEADER,
  type ISignInResponse,
  type TPermission,
} from '@savora/shared';

import type { TDb } from '../../src/lib/db';
import { STAFF_SCREEN_KINDS } from '../../src/lib/deviceAuth';
import type { createDevice } from './seed';
import { createStaff } from './seed';

type TTestDevice = Awaited<ReturnType<typeof createDevice>>;

/**
 * What a screen sends when its live connection opens. A counter, captain or owner phone also sends
 * the sign-in token of someone who signed in on it with their PIN (a cashier by default); a kitchen
 * screen sends its device secret alone.
 */
export async function liveAuthFor(
  baseUrl: string,
  db: TDb,
  device: TTestDevice,
  permissions: TPermission[] = ['bill.create'],
): Promise<Record<string, string>> {
  if (!STAFF_SCREEN_KINDS.includes(device.request.kind)) {
    return { deviceToken: device.secret };
  }

  const staff = await createStaff(db, {
    branchId: device.request.branchId,
    permissions,
  });
  const response = await fetch(`${baseUrl}/api/v1/auth/pin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      [DEVICE_TOKEN_HEADER]: device.secret,
    },
    body: JSON.stringify({ staffId: staff.id, pin: '1234' }),
  });
  const session = (await response.json()) as ISignInResponse;

  return { deviceToken: device.secret, token: session.token };
}
