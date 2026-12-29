import { z } from 'zod';

import { pinSignInBodySchema } from './auth';
import { clientKindSchema, type TClientKind } from './events';
import type { TDeviceStatus } from './status';

/** A new device sends its secret in this header on every request (lower case, as Node reads it). */
export const DEVICE_TOKEN_HEADER = 'x-device-token';
/** A pairing code works once and only this long. */
export const PAIRING_CODE_MINUTES = 10;

/** `desktop` is the counter app on a PC. */
export const devicePlatformSchema = z.enum([
  'web',
  'android',
  'ios',
  'desktop',
]);

/**
 * What a new device sends to ask to join. The code comes from the QR on the main computer. `kind` is
 * only what the device asks to be: it has no effect while the device waits, and the person who
 * approves it sets the kind (security review, 29 Dec 2026).
 */
export const joinDeviceBodySchema = z.object({
  code: z.string().trim().min(6).max(64),
  name: z.string().trim().min(1).max(40),
  platform: devicePlatformSchema,
  kind: clientKindSchema,
});

/**
 * Approving a device. The approver sets its kind, which decides what it may hear live and how its
 * screen opens. The Devices screen fills in the kind the device asked for, to be confirmed or changed.
 */
export const approveDeviceBodySchema = z.object({
  kind: clientKindSchema,
});

export type TApproveDeviceBody = z.infer<typeof approveDeviceBodySchema>;

export const updateDeviceBodySchema = z.object({
  name: z.string().trim().min(1).max(40),
  kind: clientKindSchema,
  /** Left out: kept, or the new kind's default when the kind changes. */
  startsInFocus: z.boolean().optional(),
});

/** Kitchen and token screens open straight into focus mode unless someone says otherwise. */
export function startsInFocusByDefault(kind: TClientKind): boolean {
  return kind === 'kitchen' || kind === 'token_screen';
}

/** A manager's name and PIN, to let a locked screen leave focus mode. */
export const focusExitBodySchema = z.object({
  approverStaffId: pinSignInBodySchema.shape.staffId,
  approverPin: pinSignInBodySchema.shape.pin,
});

export type TFocusExitBody = z.infer<typeof focusExitBodySchema>;

export type TJoinDeviceBody = z.infer<typeof joinDeviceBodySchema>;
export type TUpdateDeviceBody = z.infer<typeof updateDeviceBodySchema>;

/** A device as the Devices screen and the device itself see it. The secret never appears here. */
export interface IDevice {
  id: string;
  name: string;
  platform: string;
  kind: TClientKind;
  status: TDeviceStatus;
  /** Whether it opens straight into focus mode. */
  startsInFocus: boolean;
  lastSeenAt: string | null;
  createdAt: string;
}

/** `qr` is the JSON text of `IPairingQrPayload`, shown as a QR on the main computer. */
export interface IPairingCode {
  qr: string;
  code: string;
  expiresAt: string;
}

/**
 * The answer of `GET /devices/me`. `localUrl` is null until the device is approved, and when the
 * server doesn't know it: keep the saved address then.
 */
export interface IDeviceSelf extends IDevice {
  localUrl: string | null;
}

/** The answer to a join. The secret is shown once, so the device must keep it. */
export interface IJoinDeviceResponse {
  deviceId: string;
  secret: string;
}

/** The JSON inside the QR. A null address means that way in is not set up. */
export interface IPairingQrPayload {
  localUrl: string | null;
  tunnelUrl: string | null;
  serverId: string;
  /** SHA-256 of the certificate's public key (SPKI DER), 64 lower-case hex characters. */
  certFingerprint: string;
  code: string;
}
