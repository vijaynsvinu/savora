import { z } from 'zod';

import type { TTableShape } from './schemas/floor';
import type { TTableStatus } from './status';

// The Tables screen (docs/specs/tables-floor-plan-and-status.md). Guests are seated with a
// table bill, and a party's bill can move to a free table.

export const seatTableBodySchema = z.strictObject({
  /** Made on the device, so sending it again seats the party once. */
  orderId: z.uuid(),
  guests: z.number().int().min(1).max(99),
});

/**
 * The request id makes a resend move nothing, and the table left refuses a move from a screen
 * that is out of date.
 */
export const moveOrderBodySchema = z.strictObject({
  /** Made on the device for this move. */
  requestId: z.uuid(),
  fromTableId: z.uuid(),
  toTableId: z.uuid(),
});

export type TSeatTableBody = z.infer<typeof seatTableBodySchema>;
export type TMoveOrderBody = z.infer<typeof moveOrderBodySchema>;

export interface ITableView {
  id: string;
  areaId: string;
  label: string;
  seats: number;
  shape: TTableShape;
  /** Plan units, not pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
  status: TTableStatus;
  order: {
    id: string;
    /** Empty when the bill was opened without saying how many. */
    guests: number | null;
    totalPaise: number;
    /** The customer on the bill, for those who manage customers. */
    guestName: string | null;
    captainName: string;
    openedAt: string;
  } | null;
}

export interface IFloorPlanView {
  areas: {
    id: string;
    name: string;
    sortOrder: number;
    tables: ITableView[];
  }[];
  counts: {
    free: number;
    /** Ordering, eating or food ready. */
    busy: number;
    wantsBill: number;
    late: number;
    seatsUsed: number;
    seats: number;
  };
}

export interface ITableStatusChange {
  tableId: string;
  status: TTableStatus;
  orderId: string | null;
}

export interface ITableMoved {
  fromTableId: string;
  toTableId: string;
  /** For screens that hold the bill but not the plan, like the kitchen's. */
  toTableLabel: string;
  orderId: string;
}
