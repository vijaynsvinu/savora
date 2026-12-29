# Live updates

**Code:** `apps/server/src/lib/` (`events.ts`, `realtime.ts`, `presence.ts`, `transaction.ts`). **Built in:** items 1.3 and 1.3b. **Helper script:** `pnpm live:listen`.

## What it does

Screens update by themselves, like a chat app. When something changes (a new kitchen ticket, a paid bill), the server:

1. saves it as a **numbered event**, in the same step as the change itself,
2. then sends it to every connected screen of **that branch only**.

A screen that lost its connection (Wi-Fi dropped) does not ask for what it missed. When it is back it waits a random 0 to 2 seconds, sends its own waiting changes, and loads its screen again (decision 128). That half is part of the web and phone apps.

The server also keeps a list of **who is connected** (counters, kitchen screen, captain phones, owner phone, token screen, check-in kiosk), for the small list under the Live button.

## What you can try by hand today, and what you cannot

- ✅ **Who is connected:** you can see this working now (steps below).
- ❌ **Events arriving on a screen:** no feature sends events yet. The first ones come with billing and the kitchen. Until then this part is proven only by the automatic tests (list below). When billing is built, this guide gets a step "open a bill on one screen and watch it appear on another".

## Try it: who is connected

You need three terminals. Do the one-time steps in the [README](../../README.md#before-you-try-anything-one-time-about-5-minutes) first.

1. **Terminal 1:** `pnpm dev` (the server).
2. **Terminal 2:** run `pnpm live:listen`. It signs the sample owner in on the **Sample counter** (an approved device made by `pnpm db:seed`) with their PIN, connects with the counter's secret and that sign-in, and prints:

   ```text
   Connected to http://localhost:3000 with an approved device.
   Connected now (1): Sample counter [counter]
   ```

3. **Terminal 3:** pair a second device as in [devices.md](../modules/devices.md) (code, join, approve), then run it with its secret: `DEVICE_TOKEN=<secret> pnpm live:listen` (in PowerShell: `$env:DEVICE_TOKEN="<secret>"; pnpm live:listen`). It prints `Connected now (2): ...` and, in **Terminal 2**, a new line appears by itself about a second later.

4. Press **Ctrl+C** in Terminal 3. Terminal 2 prints `Connected now (1): Sample counter [counter]`.

That is the live list working: it changes about a second after someone joins or leaves, with no refresh. The second lets many devices that come back together send one list, not dozens. The name and kind come from the device, as the owner approved them.

## Tested automatically

(`apps/server/tests/lib/events.test.ts` and `realtime.test.ts`)

- the event is saved, and sent **only after** the change is safely saved
- if the change fails halfway, **no event is saved and nothing is sent** (so no screen shows a change that never happened)
- if sending fails, the change is still saved and the problem is logged
- two changes at the same moment get different, rising numbers
- an event reaches every screen of its branch and **no screen of another branch**
- who is connected updates on joining and leaving, and never shows another branch's screens
- 20 devices connecting at once give far fewer lists than 20, each device shows once, and nothing is sent while the server shuts down (`realtime.test.ts`, `presence.test.ts`)
- a connection with no secret, an unknown secret, a waiting device or a blocked device is refused, and a branch sent by the screen opens nothing
- a counter, captain or owner phone needs someone signed in on it: no token, an ended token or a token made on another device is refused; a kitchen screen needs only its secret
- the connection is cut when the person signs out and when their token ends
- bills and payments reach only people who may make bills, a device change only people who manage devices and that device, and a change to discount limits or addresses carries no value
- the branch, name and kind come from the device, and a blocked device is cut at once

## Good to know, and not built yet

- **Live connections need an approved device** (item 1.5). The temporary sign-in is gone, so live updates now also work in production.
- **A staff screen's live connection needs a signed-in person too** (security review, 29 Dec 2026). The screen sends `{ deviceToken, token }` and connects again after each sign-in. It hears only what that person may see (see [the spec](../../../specs/everyday-live-updates.md#permissions)). A change to a role's permissions takes effect on the next connection.
- Token screens and check-in kiosks get no live events yet. Their own narrow stream is built with those screens.
- Kitchen screens get no bill events, which carry amounts; they still get table and menu events.
- Event numbers go up across all branches, so one branch sees gaps in its own numbers. This is harmless.
- "Offline" and the local queue of a phone's own changes are part of the web and phone apps, not the server.
