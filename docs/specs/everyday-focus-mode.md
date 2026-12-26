# Focus mode

| Key        | Value                                                                                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module     | Everyday screens (feature plan, item 7)                                                                                                                                                                 |
| Build plan | 1.10 `feature/device-focus-mode` (`Device.startsInFocus`, the exit route), W0 (the focus layout and exit control), M0 (the same on the phone app); each screen gets it in its own item (W3, W4, M2, M3) |
| Screens    | Counter `f-bill`, tables `f-tables`, owner today `f-owner`, kitchen screen `f-kitchen`, token screen `f-tokens` and `common-token`, Devices `set-devices` (start setting)                               |
| Depends on | [Device pairing](everyday-device-pairing.md), [Sign in](everyday-sign-in.md), [Empty, loading and error states](everyday-screen-states.md)                                                              |
| Status     | Server built (1.10): `startsInFocus` and the exit route. Screens not built (W0, M0)                                                                                                                     |

## What it does

A few screens can take the whole display: the side menu, the header and the
browser's bars go away, and a small button in a corner brings the normal app
back at once. Nothing reloads, because only the layout around the screen
changes (decision 142). The kitchen screen and the token screen lock their exit
behind a manager's PIN, so cooks and customers stay on the one screen.

## User flow

```mermaid
flowchart TD
  s1[["Billing, tables, owner today, kitchen or token screen"]] --> a1["Taps Focus (or the device starts in it)"]
  a1 --> a2["App: Hides the side menu and header, asks the browser or Android for full screen"]
  a2 --> d0{"Full screen allowed? (a browser needs a tap first)"}
  d0 -->|No| a3["App: Focus layout without full screen, with a Full screen button"]
  d0 -->|Yes| f1["App: The screen fills the display; exit button fades after 3 s"]
  a3 --> f1
  f1 --> a4["Taps the screen or moves the mouse"]
  a4 --> f2["App: Exit button shows again"]
  f2 --> d1{"Locked screen? (kitchen, token)"}
  d1 -->|No| e1["Taps Exit or presses Esc"]
  e1 --> n1(["App: Normal layout back, same screen, same bill, no reload"])
  d1 -->|Yes| e2["Presses Exit for 2 seconds"]
  e2 --> p1["App: Manager PIN pad"]
  p1 --> d3{"Right PIN, and not locked?"}
  d3 -->|No| x1(["App: Wrong PIN or locked, stays in focus mode (counts toward the 5 minute lock)"])
  d3 -->|Yes| d2{"Has device.manage?"}
  d2 -->|No| x2(["App: Not allowed, stays in focus mode (not counted)"])
  d2 -->|Yes| n1
  f1 --> k1{"Locked screen and Esc pressed?"}
  k1 -->|Yes| k2(["App: Leaves the browser's full screen only; focus layout stays, with a Full screen button"])
```

1. On one of the five screens, the person taps **Focus**; a device set to
   start in focus mode opens that way.
2. The screen fills the display. The exit button fades after 3 seconds and
   comes back on a tap or a mouse move.
3. On billing, tables and owner today, **Exit** or Esc brings the normal
   layout back at once.
4. On the kitchen and token screens, a 2-second press on **Exit** asks for a
   manager's PIN first.

## Data flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Cashier or manager
  participant UI as Screen (stays mounted)
  participant LAY as App layout (focus state)
  participant FS as Browser full screen or Android bars
  participant API as POST /api/v1/devices/focus-exit
  P->>UI: Taps Focus
  UI->>LAY: setFocus(true)
  LAY->>FS: requestFullscreen (web) or hide status and navigation bars (Android)
  LAY-->>UI: Side menu and header unmounted, screen keeps its state and socket
  P->>LAY: Long press Exit (locked screen)
  LAY->>API: { approverStaffId, approverPin } from the manager PIN pad
  API->>API: verifyStaffPin (same lock as sign in), then approver has device.manage
  alt Wrong PIN, locked, or no device.manage
    API-->>LAY: 401 auth.invalid_pin, 429 auth.pin_locked or auth.device_pin_locked, or 403 auth.forbidden
    LAY-->>UI: Stays in focus mode
  else Allowed
    API->>API: AuditLog (the device, by the approver)
    API-->>LAY: 204
    LAY->>FS: exitFullscreen or show the bars
    LAY-->>UI: Side menu and header back, same screen
  end
```

## API

| Method | Path                  | Permission                                        | Body                               | Answer    |
| ------ | --------------------- | ------------------------------------------------- | ---------------------------------- | --------- |
| POST   | `/devices/focus-exit` | device secret; the approver needs `device.manage` | `{ approverStaffId, approverPin }` | `204`     |
| PUT    | `/devices/:deviceId`  | `device.manage` (built)                           | adds `startsInFocus`               | `IDevice` |

The PIN pad is the same one [Discounts](billing-discounts.md) uses, and the
check uses `verifyStaffPin` with the sign-in lock. Leaving focus mode on billing,
tables or owner today calls no route.

## Data

| Table         | Reads or writes | What changes                                                                                           |
| ------------- | --------------- | ------------------------------------------------------------------------------------------------------ |
| Device        | reads, writes   | `startsInFocus` (new, boolean); on by default for `kitchen` and `token_screen` devices, off for others |
| Staff, Device | reads, writes   | The exit's PIN check counts wrong tries and locks, as signing in does                                  |
| AuditLog      | writes          | One `device.focus_exit` row for each exit allowed                                                      |

## Live events

None of its own. `device.changed` (built) carries a change to `startsInFocus`,
and the device applies it the next time it opens.

## Permissions

- Entering focus mode needs nothing beyond the screen's own permission.
- Leaving it on the kitchen and token screens needs the PIN of someone with
  `device.manage` (owner, manager). After the exit the normal layout still
  follows the device's kind and the signed-in person's permissions, so a
  `token_screen` device shows only its own settings, not the app.
- Setting **Start in focus mode** for a device needs `device.manage`.

## Rules and edge cases

- **Layout only.** Focus mode is a state of the app layout; the screen
  component, its data, its draft bill and its socket stay mounted, so
  entering and leaving never reloads or loses anything.
- **Only these five screens** (decision 142) show the **Focus** button.
  Settings, reports, staff and stock never do.
- **Browsers need a tap before full screen.** A device that starts in focus
  mode opens in the focus layout at once; real full screen follows the first
  tap. The Savora counter app (decision 153) needs no tap: a counter, kitchen
  screen or token screen PC set to start in focus mode opens full screen with
  no window bars when Windows starts ([Counter app](everyday-counter-app.md)).
- **Esc on a locked screen** leaves the browser's full screen (the browser
  does this itself and it cannot be stopped) but never focus mode: the side
  menu stays hidden and a **Full screen** button returns it.
- **The bill panel stays in view** on billing in focus mode, as in the normal
  layout; the extra room goes to the dish list.
- **Offline and alerts still show:** the offline bar, printer alerts and the
  "In shop" or "Remote" marker (decision 138) sit in a slim strip at the top
  while in focus mode, so nothing important is hidden.
- **Phones:** the phone app uses the same rule on Android tablets and phones
  (status and navigation bars hidden, swiping from the edge shows them for a
  moment, as Android does).
- **Fade time:** 3 seconds, a constant, not a setting.

## Done when

- [x] `PUT /devices/:deviceId` sets `startsInFocus`, kitchen and token screens
      start with it on, and `device.changed` carries it.
- [x] `POST /devices/focus-exit` answers 204 only for the PIN of someone with
      `device.manage`, counts wrong PINs with the sign-in locks and writes an
      audit row.
- [ ] Entering and leaving focus mode on billing keeps the draft bill, its
      lines and the socket connection, with no network request.
- [ ] Only billing, tables, owner today, the kitchen screen and the token
      screen show the Focus button.
- [ ] The exit button fades after 3 seconds and comes back on a tap or a mouse
      move.
- [ ] On the kitchen and token screens, Exit needs a 2-second press and the PIN
      of someone with `device.manage`; a wrong PIN keeps focus mode.
- [ ] Esc on a locked screen leaves the browser's full screen but not focus
      mode.
- [ ] A device with `startsInFocus` opens straight into focus mode.
- [ ] The offline bar and printer alerts still show in focus mode.

## Open questions

- **Auto-start on a kiosk or TV:** answered by decision 153. A PC that drives
  a kitchen TV or token screen runs the Savora counter app, which starts with
  Windows and opens full screen in focus mode with no one touching it. An
  Android TV is not in V1 ([Counter app](everyday-counter-app.md)).
