# Live updates

**Code:** `apps/server/src/lib/` (`events.ts`, `realtime.ts`, `transaction.ts`). **Built in:** item 1.3. **Helper script:** `pnpm live:listen`.

## What it does

Screens update by themselves, like a chat app. When something changes (a new kitchen ticket, a paid bill), the server:

1. saves it as a **numbered event**, in the same step as the change itself,
2. then sends it to every connected screen of **that branch only**.

A screen that lost its connection (Wi-Fi dropped) asks "what did I miss after event number 120?" and gets the answer in order. If it missed too much, it reloads its data instead.

The server also keeps a list of **who is connected** (counters, kitchen screen, captain phones, owner phone, token screen, check-in kiosk), for the small list under the Live button.

## What you can try by hand today, and what you cannot

- ✅ **Who is connected:** you can see this working now (steps below).
- ❌ **Events arriving on a screen:** no feature sends events yet. The first ones come with billing and the kitchen. Until then this part is proven only by the automatic tests (list below). When billing is built, this guide gets a step "open a bill on one screen and watch it appear on another".

## Try it: who is connected

You need three terminals. Do the one-time steps in the [README](../../README.md#before-you-try-anything-one-time-about-5-minutes) first.

1. **Terminal 1:** `pnpm dev` (the server).
2. **Terminal 2:** run `pnpm live:listen counter "Counter 1"`. It prints:

   ```text
   Connected to http://localhost:3000 as "Counter 1" (counter).
   Connected now (1): Counter 1 [counter]
   ```

3. **Terminal 3:** run `pnpm live:listen kitchen "Kitchen screen"`. It prints `Connected now (2): ...` and, in **Terminal 2**, a new line appears by itself:

   ```text
   Connected now (2): Counter 1 [counter], Kitchen screen [kitchen]
   ```

4. Press **Ctrl+C** in Terminal 3. Terminal 2 prints `Connected now (1): Counter 1 [counter]`.

That is the live list working: it changes the moment someone joins or leaves, with no refresh.

The kinds you can pass are `counter`, `kitchen`, `captain`, `owner`, `token_screen` and `kiosk`. Any other word is refused.

## Tested automatically

(`apps/server/tests/lib/events.test.ts` and `realtime.test.ts`)

- the event is saved, and sent **only after** the change is safely saved
- if the change fails halfway, **no event is saved and nothing is sent** (so no screen shows a change that never happened)
- if sending fails, the change is still saved and the problem is logged
- two changes at the same moment get different, rising numbers
- an event reaches every screen of its branch and **no screen of another branch**
- catching up: only the events after your number, oldest first, one page at a time (1000), "there is more" when the gap is bigger, and a clear error for a wrong number
- who is connected updates on joining and leaving, and never shows another branch's screens
- a screen with no branch, an unknown branch or a wrong kind is refused

## Good to know, and not built yet

- **Live connections are not properly protected yet.** Device and staff sign-in for live connections come in item 1.5. Until then the server trusts the branch a screen says it belongs to, and **refuses every live connection when `NODE_ENV` is `production`**. Nothing sensitive is sent yet, so this is safe for now.
- Event numbers go up across all branches, so one branch sees gaps in its own numbers. This is harmless.
- "Offline" and the local queue of a phone's own changes are part of the web and phone apps, not the server.
