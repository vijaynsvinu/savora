import { z } from 'zod';

import { amountPaiseSchema } from './schemas/limits';

// Start of shift (docs/specs/billing-shift-and-day-close.md). Day close comes with 4.9.

export const openShiftBodySchema = z.object({
  /** The cash in the drawer before the first bill. */
  openingCashPaise: amountPaiseSchema,
  note: z.string().trim().max(300).optional(),
});

export type TOpenShiftBody = z.infer<typeof openShiftBodySchema>;

export interface IShift {
  id: string;
  openedAt: string;
  openedBy: { id: string; name: string };
  openingCashPaise: number;
  note: string | null;
}

export interface ICurrentShift {
  /** Null when no shift is open, so the screen asks for one. */
  shift: IShift | null;
}

/**
 * The payload of `shift.opened`. It goes to every device of the branch, so it carries no money and
 * no note: a screen that may see them asks `GET /shifts/current`.
 */
export interface IShiftOpened {
  shiftId: string;
  openedByName: string;
}
