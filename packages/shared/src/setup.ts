import { z } from 'zod';

import { PIN_PATTERN } from './auth';
import { saveBranchBodySchema, saveBusinessBodySchema } from './business';
import { DEFAULT_ROLE_KEYS } from './rules/roles';
import { phoneSchema, shortCodeSchema } from './schemas/limits';
import { taxSetupSchema } from './settings';

// First-run setup (docs/specs/everyday-first-run-setup.md). The server prints a setup code on the
// main computer when it starts, and every setup save carries it in this header, so nobody on the
// Wi-Fi or the internet can set up a restaurant that is not theirs.

export const SETUP_CODE_HEADER = 'x-setup-code';

/** The steps this version can save. Printers and the menu come with their own features. */
export const SETUP_STEPS = ['restaurant', 'tax', 'people'] as const;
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
});

export type TRestaurantStepBody = z.infer<typeof restaurantStepBodySchema>;
export type TTaxStepBody = z.infer<typeof taxStepBodySchema>;
export type TPeopleStepBody = z.infer<typeof peopleStepBodySchema>;

/** `done` is true for good once setup is finished. A step is true when it has been saved. */
export interface ISetupStatus {
  done: boolean;
  steps: Record<TSetupStep, boolean>;
}
