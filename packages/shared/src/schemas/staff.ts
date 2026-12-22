import { z } from 'zod';

import { uuidSchema } from '../ids';
import { leaveStatusSchema } from '../rules/lifecycles';
import { staffStatusSchema } from '../status';
import { phoneSchema } from './limits';

// Staff records as the apps see them. The PIN and password hashes and the
// full Aadhaar number are never part of these shapes.

export const staffPublicSchema = z.object({
  id: uuidSchema,
  branchId: uuidSchema,
  roleId: uuidSchema,
  name: z.string().trim().min(1).max(80),
  /** The searchable staff ID shown at the check-in kiosk, unique in the branch. */
  staffCode: z.string().regex(/^[A-Z0-9-]{2,10}$/),
  phone: phoneSchema.nullable(),
  status: staffStatusSchema,
  joinedOn: z.iso.date(),
});

/** Days are counted in halves, so a half day is 1 and a full day is 2. */
export const leaveRequestSchema = z
  .object({
    id: uuidSchema,
    staffId: uuidSchema,
    leaveTypeId: uuidSchema,
    fromDate: z.iso.date(),
    toDate: z.iso.date(),
    halfDays: z.number().int().min(1).max(730),
    status: leaveStatusSchema,
    approvedById: uuidSchema.nullable(),
    reason: z.string().trim().max(200).nullable(),
  })
  .refine((leave) => leave.fromDate <= leave.toDate, {
    message: 'The leave must end on or after its first day.',
  });

export type TStaffPublic = z.infer<typeof staffPublicSchema>;
export type TLeaveRequest = z.infer<typeof leaveRequestSchema>;
