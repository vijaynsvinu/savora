import { describe, expect, it } from 'vitest';

import {
  billLifecycle,
  canMoveKotLane,
  deriveTableStatus,
  derivePaymentStatus,
  deriveTokenBoardStatus,
  deviceLifecycle,
  kotLaneLifecycle,
  leaveLifecycle,
  orderLifecycle,
  payrollRunLifecycle,
  shiftLifecycle,
  type ITableStatusInput,
} from '../../src/rules/lifecycles';

describe('order lifecycle', () => {
  it('holds and resumes, and is final once billed or cancelled', () => {
    expect(orderLifecycle.canMove('open', 'held')).toBe(true);
    expect(orderLifecycle.canMove('held', 'open')).toBe(true);
    expect(orderLifecycle.canMove('open', 'billed')).toBe(true);
    expect(orderLifecycle.isFinal('billed')).toBe(true);
    expect(orderLifecycle.isFinal('cancelled')).toBe(true);
  });

  it('refuses paying a held order (resume it first)', () => {
    expect(orderLifecycle.canMove('held', 'billed')).toBe(false);
  });

  it('never moves a billed order back', () => {
    expect(orderLifecycle.canMove('billed', 'open')).toBe(false);
  });
});

describe('KOT lanes', () => {
  it('only go forward, with New straight to Ready allowed', () => {
    expect(canMoveKotLane('new', 'new', 'cooking')).toBe(true);
    expect(canMoveKotLane('new', 'new', 'ready')).toBe(true);
    expect(canMoveKotLane('additional', 'cooking', 'ready')).toBe(true);
    expect(canMoveKotLane('new', 'cooking', 'new')).toBe(false);
    expect(canMoveKotLane('new', 'new', 'picked_up')).toBe(false);
  });

  it('allows Recall last from Picked up back to Ready only', () => {
    expect(kotLaneLifecycle.nextStatuses('picked_up')).toEqual(['ready']);
  });

  it('lets a Cancelled KOT only be dismissed', () => {
    expect(canMoveKotLane('cancel', 'new', 'picked_up')).toBe(true);
    expect(canMoveKotLane('cancel', 'new', 'cooking')).toBe(false);
    expect(canMoveKotLane('cancel', 'new', 'ready')).toBe(false);
  });
});

describe('other lifecycles', () => {
  it('a bill is made paid and can only be cancelled', () => {
    expect(billLifecycle.nextStatuses('paid')).toEqual(['cancelled']);
    expect(billLifecycle.isFinal('cancelled')).toBe(true);
  });

  it('a shift closes once', () => {
    expect(shiftLifecycle.canMove('closed', 'open')).toBe(false);
  });

  it('a blocked device can be approved again, but never goes back to pending', () => {
    expect(deviceLifecycle.canMove('blocked', 'approved')).toBe(true);
    expect(deviceLifecycle.canMove('approved', 'pending')).toBe(false);
  });

  it('approved leave can only be cancelled, a rejected request is final', () => {
    expect(leaveLifecycle.nextStatuses('approved')).toEqual(['cancelled']);
    expect(leaveLifecycle.isFinal('rejected')).toBe(true);
  });

  it('a payroll run goes draft, final, paid and never back', () => {
    expect(payrollRunLifecycle.canMove('draft', 'paid')).toBe(false);
    expect(payrollRunLifecycle.canMove('final', 'draft')).toBe(false);
  });

  it('every listed next status is itself a known status', () => {
    for (const lifecycle of [
      orderLifecycle,
      kotLaneLifecycle,
      billLifecycle,
      leaveLifecycle,
      payrollRunLifecycle,
      deviceLifecycle,
    ]) {
      for (const from of lifecycle.statuses) {
        for (const to of lifecycle.nextStatuses(from as never)) {
          expect(lifecycle.statuses).toContain(to);
        }
      }
    }
  });
});

describe('deriveTableStatus', () => {
  const base: ITableStatusInput = {
    hasOrder: true,
    hasSentKot: false,
    hasReadyKot: false,
    hasLateKot: false,
    preBillPrinted: false,
  };

  it.each([
    [{ ...base, hasOrder: false }, 'free'],
    [base, 'ordering'],
    [{ ...base, hasSentKot: true }, 'eating'],
    [{ ...base, hasSentKot: true, hasReadyKot: true }, 'food_ready'],
    [
      { ...base, hasSentKot: true, preBillPrinted: true, hasReadyKot: true },
      'wants_bill',
    ],
    [
      { ...base, hasSentKot: true, hasLateKot: true, preBillPrinted: true },
      'late',
    ],
  ] as const)('%o is %s', (input, expected) => {
    expect(deriveTableStatus(input)).toBe(expected);
  });
});

describe('deriveTokenBoardStatus', () => {
  it('is ready only when every KOT of the token is ready', () => {
    expect(deriveTokenBoardStatus(['ready', 'cooking'])).toBe('preparing');
    expect(deriveTokenBoardStatus(['ready', 'ready'])).toBe('ready');
    expect(deriveTokenBoardStatus(['ready', 'picked_up'])).toBe('ready');
    expect(deriveTokenBoardStatus(['picked_up', 'picked_up'])).toBe(
      'collected',
    );
    expect(deriveTokenBoardStatus([])).toBe('preparing');
  });
});

describe('derivePaymentStatus', () => {
  it('is worked out from the amounts', () => {
    expect(derivePaymentStatus(10000, 0)).toBe('unpaid');
    expect(derivePaymentStatus(10000, 4000)).toBe('part_paid');
    expect(derivePaymentStatus(10000, 10000)).toBe('paid');
    expect(derivePaymentStatus(0, 0)).toBe('paid');
  });
});

describe('a status the lifecycle does not know', () => {
  it('is refused, not a crash', () => {
    const unknown = 'draft' as never;

    expect(orderLifecycle.canMove(unknown, 'billed')).toBe(false);
    expect(orderLifecycle.nextStatuses(unknown)).toEqual([]);
    expect(orderLifecycle.isFinal(unknown)).toBe(false);

    // names every object has must not count as statuses
    for (const name of ['toString', 'constructor', '__proto__'] as never[]) {
      expect(orderLifecycle.canMove(name, 'billed')).toBe(false);
      expect(orderLifecycle.nextStatuses(name)).toEqual([]);
      expect(orderLifecycle.isFinal(name)).toBe(false);
    }
  });
});
