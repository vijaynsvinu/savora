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
| 4    | `GET /devices/me`                           | `"status": "pending"`, `"localUrl": null`                                      |
| 5    | `GET /auth/pin-pad` (waiting)               | **403** `device.not_approved`                                                  |
| 6    | Approve, with the kind                      | `"status": "approved"`, and the kind you sent                                  |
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

## The certificate and the Wi-Fi address (item 1.9)

1. Start the server (`pnpm dev`). The log shows `https://0.0.0.0:3443`, and `apps/server/data/cert/` holds `server.key` and `server.crt`.
2. On a phone on the same Wi-Fi, open `https://<this computer's address>:3443/api/v1/hello`. The browser warns that it does not know the certificate: that is expected, because only the Savora apps pin it. Go on, and you see the server id. Windows may first ask to allow Node through the firewall.
3. Make a pairing code: `qr` now has `serverId` and `certFingerprint`, and `localUrl` is `https://…:3443`.
4. Stop and start the server: the fingerprint is the same.
5. Approve a device and call `GET /devices/me`: `localUrl` is the current address.

Delete `server.crt` alone and a new one is made for the same key. If `server.key` is lost or damaged the server stops and says so. Do not delete it on a real shop: every device would have to be paired again.

## Finding the server by name (item 1.9)

1. In `apps/server/.env` set `ANNOUNCE_LOCAL_NAME=true` (it is off on a developer's computer), then `pnpm dev`. The log shows `Answering as savora.local (<address>)`. Windows may ask to let Node through the firewall: allow it on your network.
2. On a phone or another computer on the same Wi-Fi, open `https://savora.local:3443/api/v1/hello` and go past the certificate warning. You see the server id. Some Android browsers do not look up `.local` names; the Savora app will do its own lookup.
3. Set it back to empty when you are done, so your computer does not keep the name.

## Focus mode on a device (item 1.10)

The screens come with the web and phone apps. Try the server side with [devices.http](../../../api/devices.http), after `pnpm db:seed`.

| Step | Call                                               | You should see                                                        |
| ---- | -------------------------------------------------- | --------------------------------------------------------------------- |
| 1    | Change a device to kind `kitchen`                  | `"startsInFocus": true`                                               |
| 2    | Change it again with `"startsInFocus": false`      | `false`, and it stays `false` when you next rename it                 |
| 3    | Leave focus mode with the owner's staff id and PIN | **204**                                                               |
| 4    | The same with a cashier's PIN                      | **403** `auth.forbidden`, and the name is not locked however often    |
| 5    | The same with a wrong PIN three times              | **401**, **401**, then **429**: the name is locked for signing in too |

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
- the approver sets the kind (it must be sent); what the phone asked for when it joined has no effect
- a blocked device's sign-in token stops working at once; its live connections are cut (25 milliseconds in a real run)
- the PIN pad lists only active people of the branch who have a PIN, and nothing secret
- a made-inactive or removed person is cut off at once
- the live connection takes its branch, name and kind from the device, not from what the screen says
- the database refuses a device kind that is not in the list
- the certificate is made once, the key survives a lost certificate, and a lost or damaged key stops the server (`tests/lib/certificate.test.ts`)
- a server with another key is refused, for both requests and the live connection, and live updates reach devices on both ports (`tests/shopServer.test.ts`)
- which devices start in focus mode, and who can leave a locked screen (`tests/modules/devices.test.ts`)
- which address goes into the QR (`tests/lib/localAddress.test.ts`)
- `savora.local` answers with the current address, follows a change, lives through bad packets and a busy port (`tests/lib/localName.test.ts`)

## Good to know, and not built yet

- **No screens yet.** The Devices screen and the pairing screens come with the web and phone apps. Until then, use the request file.
- **Addresses in the QR:** the local address is always `https://` with port 3443. It is the typed `network.localUrl` setting if there is one, else the Wi-Fi address the computer finds itself, else the address you are using if it is a private one. It is never `localhost`. The tunnel address is empty until `network.tunnelUrl` is set.
- **The main computer's own browser** is not approved by default. The owner signs in there with the password and pairs it like any other screen.
- **People on shift first** on the PIN pad comes with attendance. For now nobody is marked on shift.
- Waiting devices are not removed after a while. A cleanup comes later.
