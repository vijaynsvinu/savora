# Counter app (Savora desktop app)

| Key        | Value                                                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Module     | Everyday screens (feature plan, items 1 and 7); Deployment                                                                                                         |
| Build plan | 10.9 `feature/counter-app` (Tauri shell, pinned connection, start-up, updater), with W0 (focus mode on the web)                                                    |
| Screens    | Every web screen, inside the app window; pair this computer (new, the same steps as `common-ph-pair`); focus mode screens                                          |
| Depends on | [Connecting](everyday-connection.md), [Device pairing](everyday-device-pairing.md), [Focus mode](everyday-focus-mode.md), [Installation](everyday-installation.md) |
| Status     | Not built                                                                                                                                                          |

## What it does

Counter PCs, and PCs that drive a kitchen TV or a token screen, run a small
Savora desktop app instead of a browser (decision 153). It shows the same web
app, loaded from the main computer, but connects only to the shop's pinned
certificate, picks the local or Cloudflare address like the phone, starts when
Windows starts and opens straight into focus mode where the screen uses it. That
ends the browser's certificate warning and the kiosk setting at once.

## User flow

```mermaid
flowchart TD
  s0["Windows starts, someone signs in"] --> a0["App: Starts by itself (also from the Start menu)"]
  a0 --> d0{"Paired?"}
  d0 -->|No| p0[["Pair this computer"]]
  p0 --> d1{"Same computer as the server?"}
  d1 -->|Yes| p1["App: Pairs through the setup or the owner's approval on this screen"]
  d1 -->|No| p2["App: Finds savora.local, or the owner types the address; then the pairing code from Settings, Devices"]
  p2 --> d2{"Found the server and the code is right?"}
  d2 -->|No| p3["App: Says what failed: not found on this Wi-Fi, code ran out, or a different server"]
  p3 --> p2
  d2 -->|Yes| p4["Name the computer, pick its use: counter, kitchen screen, token screen, owner"]
  p4 --> p5["App: Waiting for approval"]
  p5 --> d3{"Owner approves?"}
  d3 -->|No| p0
  d3 -->|Yes| c0
  p1 --> c0
  d0 -->|Yes| c0["App: Checks the local and Cloudflare address (decision 135)"]
  c0 --> d4{"Which answered?"}
  d4 -->|Local| c1["App: Loads the web app from the local address, pinned key"]
  d4 -->|Cloudflare only| c2["App: Loads from Cloudflare, header shows Remote"]
  d4 -->|Neither| c3[["App: Cannot reach the main computer; Try again; tries every 5 s"]]
  c3 --> c0
  c1 --> d5{"Device set to start in focus mode?"}
  c2 --> d5
  d5 -->|Yes| f1[["Opens in focus mode on its screen (billing, kitchen, token screen)"]]
  d5 -->|No| f2[["Opens on sign in (PIN pad)"]]
  f1 --> e0(["Works all day; crashes restart it within 5 s"])
  f2 --> e0
```

1. The app starts when someone signs in to Windows, or from the Start menu.
2. The first time, it pairs: on the server's own PC through the setup; on
   another PC by finding `savora.local` (or the typed address) and the pairing
   code from Settings, Devices, then the owner's approval.
3. Each start, it checks the local and the Cloudflare address like the phone,
   and loads the web app from the one that answered.
4. A device set to start in focus mode (a counter, a kitchen screen, a token
   screen) opens straight into it, full screen with no window bars.

## Data flow

### Loading the web app through the pinned connection

```mermaid
sequenceDiagram
  autonumber
  participant WV as App window (WebView2 on Windows)
  participant PX as App's pinned connection (Rust, inside the app)
  participant LOC as Main computer, local https
  participant CF as Main computer, Cloudflare address
  PX->>PX: Starts on 127.0.0.1, its saved port, with a random session key
  par At the same time
    PX->>LOC: GET /api/v1/hello (accepts only the pinned key)
  and
    PX->>CF: GET /api/v1/hello (normal certificate)
  end
  LOC-->>PX: { serverId, version } matches
  PX->>WV: Open http://127.0.0.1:<port>/?k=<session key>
  WV->>PX: Page, API calls, Socket.IO (WebSocket)
  PX->>LOC: The same requests over https, pinned key only, adds X-Device-Token
  LOC-->>PX: Answers and live events
  PX-->>WV: Passed back unchanged
```

## API

No new server routes. The app uses `/api/v1/hello`, the pairing routes of
[Device pairing](everyday-device-pairing.md) and, on the server's own PC before
setup, `/setup/local-code` on the internal port (see
[Installation](everyday-installation.md)). Inside the app:

```ts
// Saved by the app in Windows' protected storage (DPAPI), never in plain files.
interface ICounterPairing {
  localUrl: string;
  tunnelUrl: string;
  serverId: string;
  certFingerprint: string;
  deviceToken: string;
  kind: 'counter' | 'kitchen_screen' | 'token_screen' | 'owner';
  startInFocus: boolean; // from the device's setting on the server
}
```

## Data

| Table  | Reads or writes | What changes                                                              |
| ------ | --------------- | ------------------------------------------------------------------------- |
| Device | reads, writes   | Paired like any device, `platform = desktop`, its kind and start-in-focus |

## Live events

None of its own. It carries the web app's socket like a browser would;
`device.changed` (blocked, renamed, start in focus changed) reaches it like any
device.

## Permissions

Paired and approved like any device (decision 139 for remote use). Setting
**Start in focus mode** needs `device.manage` (as in
[Focus mode](everyday-focus-mode.md)). Leaving a locked focus screen needs a
manager's PIN (decision 142).

## Rules and edge cases

- **The web app comes from the main computer, not from inside the app.** So the
  screens always match the server's version and update with it (decision 163);
  the app holds only the window, the pinned connection and the start-up.
- **Only the pinned key on the local address.** The pinned connection is a small
  proxy in the app's Rust side on `127.0.0.1`, on a port it picks at first
  start and keeps, because the web app's saved data belongs to that address. If
  another program holds the port, the app says so and retries. It answers only requests that carry its random session key, so another program on the PC
  can't use it. It forwards pages, API calls and WebSockets to the chosen
  address. Loading the page straight from the local https address was set aside,
  because WebView2 would show the certificate warning; this is proven first in
  10.9 (see open questions).
- **Same address rules as the phone** (decision 135): local first, Cloudflare if
  local doesn't answer in 500 ms, retry local every 45 seconds while Remote on
  the shop network, and the `/devices/me` repair after an address change
  (decision 141).
- **Start-up:** a per-user start-up entry made by the installer; on the server's
  own PC it starts after the server service. If the app crashes or the WebView
  stops, it restarts within 5 seconds; after 5 crashes in 10 minutes it shows
  the error and Try again.
- **Kiosk:** for a device set to start in focus mode, the window is full screen
  with no title bar, Alt+F4 and the Windows key are caught while in focus mode,
  and leaving needs a manager's PIN on the locked screens (decision 142).
  Windows' own Ctrl+Alt+Del always works.
- **Sleep and screen saver:** the app keeps the display on while a focus screen
  is open (kitchen and token screens).
- **Printing:** printing goes through the server (ESC/POS), as on any device;
  the app adds no printing of its own. A PC's own printer can be used through
  the browser printing fallback inside the app.
- **Several screens on one PC:** a second window can be opened on another
  display for a token screen, paired as its own device (see open questions).
- **Linux:** the same app runs on the box we supply when a screen is attached
  (see open questions).
- **Updates** come through Tauri's built-in updater with its own signing key,
  from the Savora cloud on the shop's channel, at start or after day close,
  never with a bill open on it
  ([Phone and counter app updates](everyday-app-updates.md)).

## Done when

- [ ] On a Windows PC with no browser setup, the app opens the counter screen
      from the local address with no certificate warning.
- [ ] A server with another certificate key at the local address is refused.
- [ ] Before pairing, the app shows the certificate's short fingerprint and
      asks the owner to compare it with the one in Settings, Devices.
- [ ] What the web app saved is still there after the app restarts.
- [ ] Another program on the PC can't use the app's pinned connection.
- [ ] The app picks Cloudflare when the local address doesn't answer and comes
      back to local later.
- [ ] A device set to start in focus mode opens in focus mode after a restart,
      with no one touching it.
- [ ] Leaving a locked focus screen needs a manager's PIN; Alt+F4 doesn't close
      it.
- [ ] A crash restarts the app within 5 seconds.
- [ ] The app's screens update with the server's version without updating the
      app.

## Open questions

- **The pinned connection:** a small proxy in the app (this spec), or WebView2's
  own certificate check event to accept only the pinned key? Proven in a short
  spike at the start of 10.9.
- **Linux:** run the same app on the box we supply when it has a screen, in a
  kiosk session, or keep Linux boxes headless in V1?
- **Two displays:** one PC driving the counter and a customer-facing token
  screen at once, in V1 or later?
- **Android TV for kitchen and token screens:** out of V1 unless Vijay wants it.
