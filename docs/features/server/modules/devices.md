# Device pairing and approval

**Code:** `apps/server/src/modules/devices/`, `src/lib/deviceAuth.ts`, `deviceSecret.ts`, `permissions.ts`. **Built in:** item 1.5. **Request file:** [docs/api/devices.http](../../../api/devices.http). **Spec:** [everyday-device-pairing.md](../../../specs/everyday-device-pairing.md).

## What it does

Every phone, tablet, counter and TV must be **approved** before it can show names or sign anyone in. It is the first of two locks: an approved **device**, then a staff **PIN**.

1. The owner makes a **pairing code** on the main computer (it also comes as a QR). It works **once** and for **10 minutes**.
2. The new device sends the code, a name and what it is used for. It gets a **secret** (shown only once) and waits.
3. The owner sees the request and **approves** it (or blocks it).
4. The approved device can now show the PIN pad and sign people in.
5. A **lost phone is blocked**: its connections are cut at once, and nobody signed in on it can do anything, even though their token has not ended.

## Before you start

Do the one-time steps in the [README](../../README.md#before-you-try-anything-one-time-about-5-minutes). `pnpm db:seed` now also adds one approved device, **Sample counter**, so you can sign in as before.

## Try it

Open [docs/api/devices.http](../../../api/devices.http) and send the calls from top to bottom.

| Step | Call                                        | You should see                                                                 |
| ---- | ------------------------------------------- | ------------------------------------------------------------------------------ |
| 1    | Owner signs in with password                | **200**. No device is needed for this                                          |
| 2    | Make a pairing code                         | **201** with an 8 letter `code`, `expiresAt` 10 minutes ahead, and a `qr` text |
| 3    | New phone joins with the code               | **201** `{ deviceId, secret }`. Keep the secret: it is never shown again       |
| 4    | `GET /devices/me`                           | `"status": "pending"`                                                          |
| 5    | `GET /auth/pin-pad` (waiting)               | **403** `device.not_approved`                                                  |
| 6    | Approve                                     | `"status": "approved"`                                                         |
| 7    | `GET /auth/pin-pad`                         | **200**, the names: Asha, Owner, Ravi                                          |
| 8    | Block                                       | `"status": "blocked"`                                                          |
| 9    | `GET /auth/pin-pad`                         | **403** `device.not_approved` again, at once                                   |
| 10   | Approve the same device again after a block | **200** `approved`: a phone that was found can be approved again               |

Also try:

- Send step 3 **twice** with the same code: the second gives **400** `device.code_invalid`.
- Type the code in lower case with a space in the middle (`v8uj shz6`): it still works.
- Wait **10 minutes**: the code gives **400**.
- Sign a person in with a PIN on the approved phone, then **block the phone**, then call `GET /auth/me` with that person's token: **403**, though the token has hours left.
- Open `pnpm live:listen` (it uses the sample counter), then block **Sample counter**: the listener prints that it was disconnected. Run `pnpm db:seed` to put it back.

## What it keeps safe

- The **secret** is 32 random bytes. The server saves only a hash of it, so even someone who reads the database cannot use it. It is never sent again after the join.
- The **pairing code** is saved as a hash too, works once even if eight phones try it at the same moment, and lasts 10 minutes. It is never written to the audit log.
- A **blocked device** is refused on every route and every new live connection. A **waiting device** can only ask who it is.
- Nobody on the Wi-Fi can list the staff: the PIN pad names need an approved device.
- A person of **another branch** cannot sign in on this device.
- A person made **inactive** or removed, or a device blocked, stops working on the **next request**, not after 12 hours.
- Every join, approval, block and rename is written to the audit log, and a `device.changed` live event tells the Devices list.

## Tested automatically

(`apps/server/tests/modules/devices.test.ts`, `tests/lib/realtime.test.ts`)

- a code works once, only 10 minutes, typed in any case, and only one of eight phones at the same moment gets in
- a waiting or blocked device is refused on the PIN pad, PIN sign-in and live connection; an unknown secret is a plain 401
- the secret is not stored or returned in plain form
- approve a waiting device, or a blocked one that was found again; only in your branch; approving one that is already approved gives 409
- a blocked device's sign-in token stops working at once; its live connections are cut (25 milliseconds in a real run)
- the PIN pad lists only active people of the branch who have a PIN, and nothing secret
- a made-inactive or removed person is cut off at once
- the live connection takes its branch, name and kind from the device, not from what the screen says
- the database refuses a device kind that is not in the list

## Good to know, and not built yet

- **No screens yet.** The Devices screen and the pairing screens come with the web and phone apps. Until then, use the request file.
- **Addresses in the QR:** the local address is the one the owner is using, only when it looks like a restaurant address (a number like `192.168.1.10`, `localhost` or a plain computer name). If the code is made through the tunnel, the QR leaves the local address empty instead of telling phones that the tunnel name is the Wi-Fi. The tunnel address stays empty until the settings screen (item 1.7) can save `network.tunnelUrl`.
- **The main computer's own browser** is not approved by default. The owner signs in there with the password and pairs it like any other screen.
- **People on shift first** on the PIN pad comes with attendance. For now nobody is marked on shift.
- Waiting devices are not removed after a while. A cleanup comes later.
