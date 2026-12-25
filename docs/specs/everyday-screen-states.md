# Empty, loading and error states

| Key        | Value                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------- |
| Module     | Everyday screens (feature plan, item 9)                                                                   |
| Build plan | W0 (shared UI parts), used by every screen                                                                |
| Screens    | Empty, loading and error states `common-states`                                                           |
| Depends on | The error body `{ error: { code, message } }` (decision D3, built in 1.2), i18n keys in `packages/shared` |
| Status     | Not built                                                                                                 |

## What it does

Every screen uses the same six patterns, so staff learn them once: **Empty**
(say why, offer the next step), **Loading** (show the shape of what is coming,
never a blank screen), **Error** (what failed in plain words and what to do),
**Main computer not reachable** (a bar across the top while it lasts, with how
many changes are waiting), **Saved** (a short message at the bottom that goes
away, sometimes with Undo) and **Needs a manager** (offer the way through,
not just a no).

## User flow

```mermaid
flowchart TD
  s0["A screen asks the server for data or saves a change"] --> d0{"Answer?"}
  d0 -->|Still waiting| l1["Loading: grey shapes of the cards and rows"]
  l1 --> d0
  d0 -->|200 with no rows| e1["Empty: why it is empty, and the next step button"]
  d0 -->|200 with rows| ok1(["The screen"])
  d0 -->|Saved| sv1["Saved: short message at the bottom, Undo if possible"]
  d0 -->|403 auth.forbidden| m1["Needs a manager: who can, and Enter manager PIN"]
  d0 -->|4xx with a code| er1["Error: the translated text for errors.code, and what to do"]
  d0 -->|No answer, connection lost| off1["Main computer not reachable bar, changes wait, N waiting"]
  off1 --> d1{"Back?"}
  d1 -->|Yes| cu1["App: Sends waiting changes, reloads the screen, the bar goes"]
  cu1 --> ok1
  d0 -->|500| er2["Error: Something went wrong on the main computer. Your bills are safe. Try again."]
```

## Data flow

```mermaid
sequenceDiagram
  autonumber
  participant UI as Any screen
  participant AC as packages/api-client
  participant API as Express route
  participant EH as lib/errorHandler (built)
  participant I18N as packages/shared i18n
  UI->>AC: call()
  AC->>API: Request
  API-->>EH: AppError(409, 'order.closed', 'English text')
  EH-->>AC: 409 with error code and message
  AC-->>UI: Throws ApiError (code, status)
  UI->>I18N: t('errors.order.closed')
  I18N-->>UI: The person's language
  UI->>UI: Shows the Error, or Needs a manager pattern
```

## API

None of its own. Every route answers errors as
`{ error: { code, message } }`; `code` is a stable key the screens translate
(`errors.<code>` in `packages/shared`), and the English `message` is only for
logs.

## Data

None.

## Live events

The offline bar follows the Socket.IO connection state.

## Permissions

None.

## Rules and edge cases

- **Every new error code** in a spec is added to `ERROR_CODES` and gets an
  English `errors.<code>` string in the same pull request.
- **Touch size:** anything tapped at the counter or on a phone is at least
  44 px tall (prototype rule).
- **One main button per screen** (prototype rule).
- **Never a blank screen,** never a raw error text or stack.
- **In shop or Remote:** the phone header shows a small "In shop" or "Remote"
  marker beside the offline state, from the connection manager (decision 138,
  [Connecting in the shop or from outside](everyday-connection.md)).

## Done when

- [ ] Shared parts exist for the six states on web and phone, using tokens and
      i18n keys only.
- [ ] Every error code in `ERROR_CODES` has an English string.
- [ ] The offline bar shows the waiting count and clears after the reload.

## Open questions

- None.
