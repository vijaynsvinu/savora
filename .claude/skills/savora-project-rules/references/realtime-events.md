# Live updates (Socket.IO)

Rule from the docs: **every change is saved as a numbered event, then pushed to every device within a second. A device that reconnects asks for every event after the last number it saw.** See `docs/BUILD-NOTES.md` "Live updates" for the event table (`bill.created`, `kot.status`, `payment.taken`, ...). Use exactly those names.

## Server

An `Event` table (in the Prisma schema, from the plan): `seq` (autoincrement, ever-increasing), `branchId`, `type`, `payload` (JSON text), `createdAt`.

```ts
// inside a service, in the change's transaction (lib/events.ts)
await saveAndEmitEvent(tx, {
  branchId: actor.branchId,
  type: 'setting.changed', // TLiveEventType, the union lives in packages/shared
  entity: 'setting',
  entityId: saved.id,
  payload, // the new state the screens need
  userId: actor.staffId,
});
```

`saveAndEmitEvent` writes the `Event` row and queues the Socket.IO emit with `afterCommit(tx, ...)` from `lib/transaction.ts`, so it is sent only once `runInTransaction` has committed.

- The event row is written **in the same transaction** as the data change. If the save fails, no event exists.
- Each branch is a Socket.IO room (`branch:<id>`). A socket joins it after authentication.
- `afterCommit` (in `lib/transaction.ts`) queues callbacks and runs them once `runInTransaction` has committed. Use it for any work after the save (printing, WhatsApp), never before.
- The payload is the **new state the screens need** (the updated bill with totals), not just an id, so clients update in place without refetching.
- Event types and payload types are defined once in `packages/shared`, used by the server and the clients.

## Reconnect: reload, never replay (decision 128)

A device that reconnects (or gets `system.restored`) waits a random 0 to 2 seconds, sends its waiting outbox changes in order (a 409 item waits for the person, settled after the reload), then rejoins its room, holds pushed events, reloads its screen's data from the normal routes and applies the held events in seq order on top. It never replays missed events. `events.since` (`getEventsSince` in `lib/events.ts`) still exists until build item 1.8 `feature/reconnect-refresh` removes it; don't build new screens on it.

Events are kept 7 days, only to look into problems (decision 123); a nightly job deletes older ones.

Send events from a service with `runInTransaction(db, (tx) => { ...; await saveAndEmitEvent(tx, {...}) })`. Never emit on the socket directly.

## Client (web and mobile)

One shared hook, built on the shared event types:

```ts
function useLiveEvents(onEvent: (event: ILiveEvent) => void): { isOffline: boolean } { ... }
```

- Applies pushed events as they arrive. On reconnect it waits a random 0 to 2 seconds, sends the outbox, then reloads the screen's data, holding pushed events until the reload is applied (decision 128).
- Screens subscribe by event type and update their state in place (a new KOT slides into the New lane, a table changes colour). **No polling, no refresh button.**
- Show **Offline** in the header when disconnected. The user's own changes stay in a local queue and are sent on reconnect, then the screen reloads.
- Show "who is connected" under the Live button from the presence events.
- A paid/closed bill locks on every device: handle `payment.taken` by showing "This bill was paid on Counter 2" to anyone still on it.

## Rules

- Two people changing one bill: the server applies changes in arrival order and every screen shows the result. Never merge on the client.
- Events are small, past tense, `noun.verb_in_snake`: `bill.item_added`.
- Adding an event = add the type in shared, emit it from the service, subscribe in the screens, and add it to the table in BUILD-NOTES (same PR).
- Don't send secrets or other branches' data in a payload.
