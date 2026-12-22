import { z } from 'zod';

/** The names the apps and the server use for live updates. See "Live updates" in docs/BUILD-NOTES.md. */
export const LIVE_EVENT_TYPES = [
  'bill.created',
  'bill.item_added',
  'bill.item_changed',
  'kot.created',
  'kot.status',
  'table.status',
  'table.seated',
  'table.moved',
  'payment.taken',
  'dish.availability',
  'staff.checkin',
  'staff.checkout',
  'expense.added',
  'layout.saved',
  'setting.changed',
  'design.saved',
] as const;

export type TLiveEventType = (typeof LIVE_EVENT_TYPES)[number];

export const liveEventTypeSchema = z.enum(LIVE_EVENT_TYPES);

/** Socket.IO message names. */
export const SOCKET_EVENTS = {
  /** Server to device: one live event. */
  event: 'event',
  /** Device to server: send every event after this number (catch-up after a drop). */
  eventsSince: 'events.since',
} as const;

/**
 * One saved event as devices receive it. `seq` always goes up.
 * The payload holds the new state the screens need. Each module adds its own payload type when it adds its events.
 */
export interface ILiveEvent<TPayload = unknown> {
  seq: number;
  branchId: string;
  type: TLiveEventType;
  payload: TPayload;
  createdAt: string;
}

/** The most events one catch-up answer holds. A longer gap means the screen reloads its data. */
export const EVENTS_SINCE_PAGE_SIZE = 1000;
