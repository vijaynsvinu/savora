import {
  EVENTS_SINCE_PAGE_SIZE,
  type IEventsSinceReply,
  type ILiveEvent,
  type TLiveEventType,
} from '@savora/shared';

import type { TDb } from './db';
import { afterCommit, type TTx } from './transaction';

export type TEventEmitter = (branchId: string, event: ILiveEvent) => void;

// Set once at start by index.ts. Until then (and in tests) nothing is sent to any device.
let emitToBranch: TEventEmitter = () => {};

export function setEventEmitter(emitter: TEventEmitter): void {
  emitToBranch = emitter;
}

export interface ISaveEventInput {
  branchId: string;
  type: TLiveEventType;
  entity: string;
  entityId: string;
  /** The new state the screens need, not just an id, so they update without asking again. */
  payload: object;
  deviceId?: string;
  userId?: string;
}

interface IEventRow {
  seq: number;
  branchId: string;
  type: string;
  payload: string;
  createdAt: Date;
}

export function toLiveEvent(row: IEventRow): ILiveEvent {
  return {
    seq: row.seq,
    branchId: row.branchId,
    type: row.type as TLiveEventType,
    payload: JSON.parse(row.payload) as unknown,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Saves the event in the same transaction as the change, and sends it to every device of the branch
 * after the transaction commits. If the change rolls back, no event exists and nothing is sent.
 */
export async function saveAndEmitEvent(
  tx: TTx,
  input: ISaveEventInput,
): Promise<ILiveEvent> {
  const row = await tx.event.create({
    data: { ...input, payload: JSON.stringify(input.payload) },
  });
  const event = toLiveEvent(row);

  afterCommit(tx, () => emitToBranch(input.branchId, event));

  return event;
}

/** Every event of a branch after `lastSeq`, oldest first, up to one page. */
export async function getEventsSince(
  db: TDb,
  branchId: string,
  lastSeq: number,
): Promise<IEventsSinceReply> {
  // One transaction, so an event saved in between cannot show up in one answer and not the other
  const [rows, latest] = await db.$transaction([
    db.event.findMany({
      where: { branchId, seq: { gt: lastSeq } },
      orderBy: { seq: 'asc' },
      take: EVENTS_SINCE_PAGE_SIZE + 1,
    }),
    db.event.aggregate({ where: { branchId }, _max: { seq: true } }),
  ]);

  return {
    events: rows.slice(0, EVENTS_SINCE_PAGE_SIZE).map(toLiveEvent),
    hasMore: rows.length > EVENTS_SINCE_PAGE_SIZE,
    latestSeq: latest._max.seq ?? 0,
  };
}
