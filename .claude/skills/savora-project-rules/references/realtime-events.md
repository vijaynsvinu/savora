# Live updates (Socket.IO)

Rule from the docs: **every change is saved as a numbered event, then pushed to every device within a second. A device that reconnects asks for every event after the last number it saw.** See `docs/BUILD-NOTES.md` "Live updates" for the event table (`bill.created`, `kot.status`, `payment.taken`, ...). Use exactly those names.

## Server

An `Event` table (in the Prisma schema, from the plan): `seq` (autoincrement, ever-increasing), `branchId`, `type`, `payload` (JSON text), `createdAt`.

```ts
// lib/events.ts
export async function saveAndEmitEvent(
  tx: Prisma.TransactionClient,
  branchId: string,
  type: TLiveEventType, // the union lives in packages/shared
  payload: object,
): Promise<void> {
  const event = await tx.event.create({
    data: { branchId, type, payload: JSON.stringify(payload) },
  });

  // Emit only after the transaction commits, otherwise a device could see a change that rolls back
  afterCommit(tx, () => {
    io.to(`branch:${branchId}`).emit('event', toLiveEvent(event));
  });
}
```

- The event row is written **in the same transaction** as the data change. If the save fails, no event exists.
- Each branch is a Socket.IO room (`branch:<id>`). A socket joins it after authentication.
- `afterCommit` is a small helper in `lib/events.ts` that queues callbacks and runs them once `$transaction` resolves. If it is not built yet, build it with the first module.
- The payload is the **new state the screens need** (the updated bill with totals), not just an id, so clients update in place without refetching.
- Event types and payload types are defined once in `packages/shared`, used by the server and the clients.

## Catch-up after a disconnect

Implemented in `lib/events.ts` (`getEventsSince`) and `lib/realtime.ts`. The device sends its last number with the `events.since` message and gets `{ events, hasMore, latestSeq }` (type `IEventsSinceReply` in `packages/shared`).

If `hasMore` is true, or the device's number is higher than `latestSeq`, the client reloads the screen's data instead.

Send events from a service with `runInTransaction(db, (tx) => { ...; await saveAndEmitEvent(tx, {...}) })`. Never emit on the socket directly.

## Client (web and mobile)

One shared hook, built on the shared event types:

```ts
function useLiveEvents(onEvent: (event: ILiveEvent) => void): { isOffline: boolean } { ... }
```

- Keeps `lastSeq` (in memory, and storage on mobile). On reconnect it asks `events.since`, applies the missed events in order, then continues.
- Screens subscribe by event type and update their state in place (a new KOT slides into the New lane, a table changes colour). **No polling, no refresh button.**
- Show **Offline** in the header when disconnected. The user's own changes stay in a local queue and are sent on reconnect, then the catch-up runs.
- Show "who is connected" under the Live button from the presence events.
- A paid/closed bill locks on every device: handle `payment.taken` by showing "This bill was paid on Counter 2" to anyone still on it.

## Rules

- Two people changing one bill: the server applies changes in arrival order and every screen shows the result. Never merge on the client.
- Events are small, past tense, `noun.verb_in_snake`: `bill.item_added`.
- Adding an event = add the type in shared, emit it from the service, subscribe in the screens, and add it to the table in BUILD-NOTES (same PR).
- Don't send secrets or other branches' data in a payload.
