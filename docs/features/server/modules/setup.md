# First-run setup

**Code:** `apps/server/src/modules/setup/`, `packages/shared/src/setup.ts`. **Built in:** items 1.7c and 1.11. **Request file:** [docs/api/setup.http](../../../api/setup.http). **Spec:** [everyday-first-run-setup.md](../../../specs/everyday-first-run-setup.md).

## What it does

The first time the server starts on a new computer, setup gets the restaurant ready to bill. It saves as you go, so it can be closed and finished later.

1. **Setup code.** When the server starts and setup is not finished, it prints a line like `First-run setup is open. Setup code: AV7D3H3Y`. Every setup save must carry that code. Nobody on the Wi-Fi or the internet can set up your restaurant without seeing the screen of the main computer. The code changes every time the server starts.
2. **Restaurant:** business name, GSTIN, address, phone, FSSAI number and the short branch code (like `MNH`). Bill numbers start with the branch code (up to 4 characters) unless the owner picked another prefix.
3. **Tax:** regular GST, composition scheme, or not registered, and whether prices include tax. The first GST rate is made for you (5%, or 0% "No GST").
4. **People:** the six default roles (owner, manager, cashier, captain, cook, helper) with their permissions, the owner with a username, password and PIN, and the staff with their PINs. It can also carry the service style (`serviceStyle`).
5. **Finish:** needs the three steps above. It closes setup **for good**: every setup route then answers 409, even with the right code.

Each step can be saved again until you finish. Saving **people** again keeps the same owner and the same staff who are still on the list (same name and role), and removes the others.

## Try it by hand

1. Use an empty database, for example `DATABASE_URL=file:./data/try.db`, then `pnpm db:migrate` and `pnpm dev`. Do **not** run `pnpm db:seed` (the sample restaurant is already set up).
2. Read the setup code in the server's console.
3. Open [docs/api/setup.http](../../../api/setup.http), put the code in the `@setupCode` line, and send the calls from top to bottom.
4. You should see: a save with no code refused (403), finish refused with the list of open steps (409), the three steps saved, finish accepted, and then every setup call refused with 409 `setup.done`. The owner then signs in with the password.

## From the install (1.11)

- **The code without reading the console:** on the server's own computer, open `http://127.0.0.1:3002/api/v1/setup/local-code`. `/setup/qr` there also gives the local address, server id and certificate fingerprint. Neither is on port 3000 or 3443 (both answer 404 there), and after setup both answer 409.
- **Pairing the first device:** send `{ "device": { "name": "Front PC", "platform": "desktop", "kind": "counter" } }` with finish. The answer has a `deviceToken`, shown once, and `GET /api/v1/devices/me` with it in `X-Device-Token` says the device is approved. The kind can only be `owner` or `counter`.
- Not built yet: the counter app, the box screen and the email's setup link.

## Good to know

- **The menu step** (`PUT /setup/steps/menu` with `{ "template": "south_indian" }`) puts in 48 sample dishes. It is optional, and changes nothing over a menu that has dishes.
- Saving the restaurant also makes a "Main kitchen" station.

- **Left for later:** the printers step (with printing), the setup screens (web).
- The status route (`GET /setup/status`) is open to everyone. It only says whether setup is finished and which steps are saved.
- Setup writes audit rows with no person (nobody is signed in yet). They never hold a password, PIN or code.
- If the setup code is lost, stop the server and start it again to get a new one.
