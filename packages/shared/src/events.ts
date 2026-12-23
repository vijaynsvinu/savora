import { z } from 'zod';

import type { TApiErrorBody } from './errors';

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
  'business.changed',
  'menu.changed',
  'design.saved',
  'device.changed',
] as const;

export type TLiveEventType = (typeof LIVE_EVENT_TYPES)[number];

export const liveEventTypeSchema = z.enum(LIVE_EVENT_TYPES);

/** Socket.IO message names. */
export const SOCKET_EVENTS = {
  /** Server to device: one live event. */
  event: 'event',
  /** Device to server: send every event after this number (catch-up after a drop). */
  eventsSince: 'events.since',
  /** Server to device: who is connected now. Not saved, because it is only true right now. */
  presence: 'presence',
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

/** What a device sends with `events.since`: the last event number it saw (0 if it has seen none). */
export const eventsSinceRequestSchema = z.number().int().min(0);

/**
 * The answer to `events.since`. If `hasMore` is true, or the device's number is higher than
 * `latestSeq` (the server was restored from a backup), the screen reloads its data instead.
 */
export interface IEventsSinceReply {
  events: ILiveEvent[];
  hasMore: boolean;
  latestSeq: number;
}

export type TEventsSinceAck = IEventsSinceReply | TApiErrorBody;

/** The kinds of screen that connect: the counter, the kitchen screen, captain phones, the owner phone, the token screen and the staff check-in kiosk. */
export const CLIENT_KINDS = [
  'counter',
  'kitchen',
  'captain',
  'owner',
  'token_screen',
  'kiosk',
] as const;

export type TClientKind = (typeof CLIENT_KINDS)[number];

export const clientKindSchema = z.enum(CLIENT_KINDS);

/** One connected device, for "who is connected" under the Live button. */
export interface IPresenceClient {
  id: string;
  name: string;
  kind: TClientKind;
}
