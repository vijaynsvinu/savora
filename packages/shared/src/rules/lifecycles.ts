import { z } from 'zod';

import {
  DEVICE_STATUSES,
  KOT_LANES,
  ORDER_STATUSES,
  STAFF_STATUSES,
  type TDeviceStatus,
  type TKotLane,
  type TKotType,
  type TOrderStatus,
  type TStaffStatus,
  type TTableStatus,
} from '../status';

// Which status may follow which, for every record that has a status.
// docs/rules/lifecycles.md draws each one as a state diagram. The server's
// services check a change with `canMove` before saving it, and answer 409 when
// the move is not allowed, so two screens can never push a record backwards.

/** A map from each status to the statuses it may move to. */
export type TTransitions<TStatus extends string> = Readonly<
  Record<TStatus, readonly TStatus[]>
>;

export interface ILifecycle<TStatus extends string> {
  statuses: readonly TStatus[];
  /** True when a record in `from` may move to `to`. Staying put is not a move. */
  canMove: (from: TStatus, to: TStatus) => boolean;
  /** The statuses a record in `from` may move to. Empty means it is final. */
  nextStatuses: (from: TStatus) => readonly TStatus[];
  isFinal: (status: TStatus) => boolean;
}

export const createLifecycle = <TStatus extends string>(
  statuses: readonly TStatus[],
  transitions: TTransitions<TStatus>,
): ILifecycle<TStatus> => ({
  statuses,
  // hasOwn, so a value like "toString" is an unknown status, not a function
  canMove: (from, to) =>
    Object.hasOwn(transitions, from) && transitions[from].includes(to),
  nextStatuses: (from) =>
    Object.hasOwn(transitions, from) ? transitions[from] : [],
  isFinal: (status) =>
    Object.hasOwn(transitions, status) && transitions[status].length === 0,
});

// ---- Order (the working cart) ----

/**
 * A held order can still get dishes from a captain, but it can't be sent to
 * the kitchen or paid until it is resumed (docs/specs/billing-open-bills-and-hold.md).
 * A billed or cancelled order is final: changes after payment go to the Bill.
 */
export const orderLifecycle = createLifecycle<TOrderStatus>(ORDER_STATUSES, {
  open: ['held', 'billed', 'cancelled'],
  held: ['open', 'cancelled'],
  billed: [],
  cancelled: [],
});

// ---- Order line ----

export const ORDER_LINE_STATUSES = ['active', 'cancelled'] as const;
export type TOrderLineStatus = (typeof ORDER_LINE_STATUSES)[number];
export const orderLineStatusSchema = z.enum(ORDER_LINE_STATUSES);

/** A line is cancelled whole when every dish on it is cancelled. Part cancels lower its quantity. */
export const orderLineLifecycle = createLifecycle<TOrderLineStatus>(
  ORDER_LINE_STATUSES,
  { active: ['cancelled'], cancelled: [] },
);

// ---- KOT lanes ----

/**
 * Lanes only go forward. New straight to Ready is allowed (a quick dish).
 * Picked up back to Ready is "Recall last". The extra skip New to Picked up is
 * only for a Cancelled KOT, so `canMoveKotLane` takes the KOT type.
 */
export const kotLaneLifecycle = createLifecycle<TKotLane>(KOT_LANES, {
  new: ['cooking', 'ready'],
  cooking: ['ready'],
  ready: ['picked_up'],
  picked_up: ['ready'],
});

export const canMoveKotLane = (
  kotType: TKotType,
  from: TKotLane,
  to: TKotLane,
): boolean => {
  if (kotType === 'cancel') {
    // A Cancelled KOT is only read and dismissed
    return from === 'new' && to === 'picked_up';
  }

  return kotLaneLifecycle.canMove(from, to);
};

// ---- Bill (the numbered invoice) ----

export const BILL_STATUSES = ['paid', 'cancelled'] as const;
export type TBillStatus = (typeof BILL_STATUSES)[number];
export const billStatusSchema = z.enum(BILL_STATUSES);

/**
 * A bill is made already paid, in the payment transaction. It is never edited
 * or deleted; a mistake is cancelled (keeping its number) and a new bill made.
 */
export const billLifecycle = createLifecycle<TBillStatus>(BILL_STATUSES, {
  paid: ['cancelled'],
  cancelled: [],
});

// ---- Shift (cash drawer) ----

export const SHIFT_STATUSES = ['open', 'closed'] as const;
export type TShiftStatus = (typeof SHIFT_STATUSES)[number];
export const shiftStatusSchema = z.enum(SHIFT_STATUSES);

export const shiftLifecycle = createLifecycle<TShiftStatus>(SHIFT_STATUSES, {
  open: ['closed'],
  closed: [],
});

// ---- Device ----

/** A blocked device can be approved again by the owner (a phone that was found). */
export const deviceLifecycle = createLifecycle<TDeviceStatus>(DEVICE_STATUSES, {
  pending: ['approved', 'blocked'],
  approved: ['blocked'],
  blocked: ['approved'],
});

// ---- Staff ----

export const staffLifecycle = createLifecycle<TStaffStatus>(STAFF_STATUSES, {
  active: ['inactive'],
  inactive: ['active'],
});

// ---- Leave request ----

export const LEAVE_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'withdrawn',
  'cancelled',
] as const;
export type TLeaveStatus = (typeof LEAVE_STATUSES)[number];
export const leaveStatusSchema = z.enum(LEAVE_STATUSES);

/**
 * The person withdraws a pending request. Approved leave can be cancelled
 * (by the person or a manager) only before it starts, which gives the days back.
 */
export const leaveLifecycle = createLifecycle<TLeaveStatus>(LEAVE_STATUSES, {
  pending: ['approved', 'rejected', 'withdrawn'],
  approved: ['cancelled'],
  rejected: [],
  withdrawn: [],
  cancelled: [],
});

// ---- Payroll run ----

export const PAYROLL_RUN_STATUSES = ['draft', 'final', 'paid'] as const;
export type TPayrollRunStatus = (typeof PAYROLL_RUN_STATUSES)[number];
export const payrollRunStatusSchema = z.enum(PAYROLL_RUN_STATUSES);

/** Finalising records the salary as an expense, so a final run is never edited. */
export const payrollRunLifecycle = createLifecycle<TPayrollRunStatus>(
  PAYROLL_RUN_STATUSES,
  { draft: ['final'], final: ['paid'], paid: [] },
);

// ---- Stock count ----

export const STOCK_COUNT_STATUSES = ['draft', 'applied'] as const;
export type TStockCountStatus = (typeof STOCK_COUNT_STATUSES)[number];
export const stockCountStatusSchema = z.enum(STOCK_COUNT_STATUSES);

/** Applying a count writes the differences as adjustment movements, once. */
export const stockCountLifecycle = createLifecycle<TStockCountStatus>(
  STOCK_COUNT_STATUSES,
  { draft: ['applied'], applied: [] },
);

// ---- Statuses that are worked out, not stored by a tap ----

export interface ITableStatusInput {
  /** The table has an open or held order. */
  hasOrder: boolean;
  /** At least one KOT of that order was sent (any type but cancel). */
  hasSentKot: boolean;
  /** A KOT of that order is in the Ready lane (not picked up yet). */
  hasReadyKot: boolean;
  /** A KOT of that order is past the late time and not ready or picked up. */
  hasLateKot: boolean;
  /** A pre-bill was printed and no dishes were sent after it. */
  preBillPrinted: boolean;
}

/**
 * The table's colour, worked out by the server in the same transaction as the
 * change that caused it (docs/specs/tables-floor-plan-and-status.md).
 * Order of strength: late, wants bill, food ready, eating, ordering, free.
 */
export const deriveTableStatus = (input: ITableStatusInput): TTableStatus => {
  if (!input.hasOrder) return 'free';
  if (input.hasLateKot) return 'late';
  if (input.preBillPrinted) return 'wants_bill';
  if (input.hasReadyKot) return 'food_ready';
  if (input.hasSentKot) return 'eating';

  return 'ordering';
};

export const TOKEN_BOARD_STATUSES = [
  'preparing',
  'ready',
  'collected',
] as const;
export type TTokenBoardStatus = (typeof TOKEN_BOARD_STATUSES)[number];

/** How long a ready token stays on the customer screen if nobody picks it up. */
export const TOKEN_READY_SHOWN_MINUTES = 10;

/**
 * Where a token sits on the customer token screen, from the lanes of its
 * order's KOTs (cancel KOTs left out). A token is ready only when every KOT is
 * ready, and collected when every KOT is picked up.
 */
export const deriveTokenBoardStatus = (
  lanes: readonly TKotLane[],
): TTokenBoardStatus => {
  if (lanes.length === 0) return 'preparing';
  if (lanes.every((lane) => lane === 'picked_up')) return 'collected';
  if (lanes.every((lane) => lane === 'ready' || lane === 'picked_up')) {
    return 'ready';
  }

  return 'preparing';
};

export const PAYMENT_STATUSES = ['unpaid', 'part_paid', 'paid'] as const;
export type TPaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** For supplier purchases and advances: worked out from the amounts, never stored on its own. */
export const derivePaymentStatus = (
  totalPaise: number,
  paidPaise: number,
): TPaymentStatus => {
  if (paidPaise >= totalPaise) return 'paid';
  if (paidPaise <= 0) return 'unpaid';

  return 'part_paid';
};
