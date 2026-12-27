import { z } from 'zod';

import { PIN_PATTERN } from './auth';
import { saveBranchBodySchema, saveBusinessBodySchema } from './business';
import { joinDeviceBodySchema } from './devices';
import { DEFAULT_ROLE_KEYS } from './rules/roles';
import { phoneSchema, shortCodeSchema } from './schemas/limits';
import { serviceStyleSchema, taxSetupSchema } from './settings';

// First-run setup (docs/specs/everyday-first-run-setup.md). The server prints a setup code on the
// main computer when it starts, and every setup save carries it in this header, so nobody on the
// Wi-Fi or the internet can set up a restaurant that is not theirs.

export const SETUP_CODE_HEADER = 'x-setup-code';

/** The steps this version can save. Printers come with their own feature. */
export const SETUP_STEPS = ['restaurant', 'tax', 'people', 'menu'] as const;
export type TSetupStep = (typeof SETUP_STEPS)[number];

export const MAX_SETUP_STAFF = 50;

export const restaurantStepBodySchema = z.object({
  business: saveBusinessBodySchema,
  branch: saveBranchBodySchema,
  /** The short code of the branch (like `MAIN`). The bill numbers start with it. */
  branchCode: shortCodeSchema,
});

export const taxStepBodySchema = z.object({ tax: taxSetupSchema });

const personPinSchema = z
  .string()
  .regex(PIN_PATTERN, 'The PIN must be 4 to 6 digits.');

export const peopleStepBodySchema = z.object({
  owner: z.object({
    name: z.string().trim().min(1).max(100),
    phone: phoneSchema.nullable(),
    /** Lower-case letters, digits, dot, dash and underscore. */
    username: z
      .string()
      .regex(
        /^[a-z0-9._-]{3,40}$/,
        'Use 3 to 40 lower-case letters or digits.',
      ),
    password: z.string().min(8, 'Use at least 8 characters.').max(200),
    pin: personPinSchema,
  }),
  staff: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(100),
        roleKey: z.enum(DEFAULT_ROLE_KEYS.filter((key) => key !== 'owner')),
        pin: personPinSchema,
      }),
    )
    .max(MAX_SETUP_STAFF),
  /** Left out, the shop keeps the style it has (both, until someone changes it). */
  serviceStyle: serviceStyleSchema.optional(),
});

export type TRestaurantStepBody = z.infer<typeof restaurantStepBodySchema>;
export type TTaxStepBody = z.infer<typeof taxStepBodySchema>;
export type TPeopleStepBody = z.infer<typeof peopleStepBodySchema>;

/** `done` is true for good once setup is finished. A step is true when it has been saved. */
export interface ISetupStatus {
  done: boolean;
  steps: Record<TSetupStep, boolean>;
}

/**
 * `POST /setup/finish`. A device sent here is approved as the owner's own: the person holding the
 * setup code is the owner. The counter app is a `counter`, a phone is an `owner`.
 */
// Strict: finishing can't be undone, so a misspelt key is refused and not dropped
export const finishSetupBodySchema = z.strictObject({
  device: joinDeviceBodySchema
    .pick({ name: true, platform: true })
    .extend({ kind: z.enum(['owner', 'counter']) })
    .optional(),
});

export type TFinishSetupBody = z.infer<typeof finishSetupBodySchema>;

/** `deviceToken` is the new device's secret, shown once. */
export interface ISetupFinishResponse extends ISetupStatus {
  deviceToken?: string;
}

/** `GET /setup/local-code`, on the internal port only. */
export interface ISetupLocalCode {
  code: string;
}

/** `GET /setup/qr`, on the internal port only: what a box's screen shows as a QR. */
export interface ISetupQr {
  /** Null when this computer has no Wi-Fi address. */
  localUrl: string | null;
  serverId: string;
  /** SHA-256 of the certificate's public key (SPKI DER), 64 lower-case hex characters. */
  certFingerprint: string;
  setupCode: string;
}
