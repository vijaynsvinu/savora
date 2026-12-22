import { z } from 'zod';

import type { TPermission } from './permissions';

/** A PIN is 4 to 6 digits. */
export const PIN_PATTERN = /^\d{4,6}$/;
/** Wrong tries in a row before the name is locked. */
export const MAX_WRONG_PINS = 3;
export const PIN_LOCK_MINUTES = 5;
/**
 * Wrong PINs on one device within `DEVICE_PIN_WINDOW_MINUTES` of the first PIN tried there, right or wrong (a
 * fixed window, not a sliding one), whichever names were picked, before its PIN pad is locked. It stops someone trying one name after another to get past the lock on each
 * name. A right PIN does not clear it, so a person cannot reset it with their own PIN between guesses.
 */
export const MAX_WRONG_PINS_PER_DEVICE = 10;
export const DEVICE_PIN_WINDOW_MINUTES = 15;
export const DEVICE_PIN_LOCK_MINUTES = 15;
/** A sign-in lasts one shift. There is no refresh token: after that, sign in again. */
export const TOKEN_LIFETIME_HOURS = 12;

export const pinSignInBodySchema = z.object({
  staffId: z.uuid(),
  pin: z.string().regex(PIN_PATTERN, 'The PIN must be 4 to 6 digits.'),
});

export const passwordSignInBodySchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(200),
});

export type TPinSignInBody = z.infer<typeof pinSignInBodySchema>;
export type TPasswordSignInBody = z.infer<typeof passwordSignInBodySchema>;

export interface ISignedInStaff {
  id: string;
  name: string;
  branchId: string;
  roleId: string;
  roleName: string;
}

/** The answer to a PIN or password sign-in. The token goes in `Authorization: Bearer <token>`. */
export interface ISignInResponse {
  token: string;
  expiresAt: string;
  staff: ISignedInStaff;
  permissions: TPermission[];
}

/** What a request knows about the signed-in person, read from the token. */
export interface IStaffContext {
  staffId: string;
  branchId: string;
  roleId: string;
  permissions: TPermission[];
  /** The approved device this person signed in on. Missing for the owner's password sign-in from the internet. */
  deviceId?: string;
}

/** One name on the PIN pad. Only an approved device may ask for the list. */
export interface IPinPadPerson {
  id: string;
  name: string;
  roleName: string;
  /** Checked in today: shown first. Always false until attendance is built. */
  onShift: boolean;
}
