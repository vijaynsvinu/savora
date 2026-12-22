# Safe resends

**Code:** `apps/server/src/lib/clientRequests.ts` (`runOnce`) and the `ClientRequest` table. **Built in:** the API review PR. **Used by:** the send to the kitchen, cancelling a sent dish and the captain's send, once they are built.

## What it does

A phone on the restaurant Wi-Fi can lose the answer to a request even though the main computer saved it. The phone then sends the same request again. Without care, that makes a second KOT or cancels a dish twice.

So a device makes an id for each change it sends (decision D6, rule 3 in [clashes and failures](../../../rules/clashes-and-failures.md)). For a change that makes a new row, the row's own id is that id: an order or a payment that is already saved is simply found and returned. For a change that makes no row with the device's id, like **Send to kitchen**, the server uses `runOnce`:

- The first time, the change runs in one transaction, and its answer is saved in `ClientRequest` with the id, in that same transaction.
- When the same id comes again, the saved answer comes back and **nothing is written**. The route answers 200 instead of 201. The first answer and the resend have exactly the same shape.
- If the change fails, nothing is saved, so the device can send it again.
- The same id for a different kind of change, from another branch, or with a **different body** is refused with **409** `request.id_reused`, so a second, different change is never silently dropped.

## What you can try by hand today, and what you cannot

- ❌ No route uses it yet. The send to the kitchen (build plan 4.x) is the first. Until then it is proven only by the automatic tests below.

## Tested automatically

(`apps/server/tests/lib/clientRequests.test.ts`)

- the first time runs the change and says it is new
- the first answer and a resend have the same JSON shape, and a change with no answer saves nothing but `null`
- **a resend gets the saved answer and writes nothing** (PM-01)
- **two copies arriving at the same moment do the change once**
- a change that fails saves nothing, and the same id works on the next try
- the same id with a different body, for another kind of change, or from another branch, is 409

## Not built yet

- Old rows are kept. A clean-up (for example after 30 days, once no phone could still be offline) is an open question in the PR.
