import type { ILiveEvent, TLiveEventType } from '@savora/shared';

import { clearCatalogueCache } from './catalogueCache';
import { afterCommit, type TTx } from './transaction';

/** Sends an event to a branch. `entityId` is the changed record, for events that also go to it (a device's own room). */
export type TEventEmitter = (
  branchId: string,
  event: ILiveEvent,
  entityId: string,
) => void;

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

  // These two change what the billing catalogue says. Dropped before anyone hears of the change
  if (input.type === 'menu.changed' || input.type === 'dish.availability') {
    afterCommit(tx, () => clearCatalogueCache(input.branchId));
  }

  afterCommit(tx, () => emitToBranch(input.branchId, event, input.entityId));

  return event;
}
