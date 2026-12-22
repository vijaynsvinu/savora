# Error Handling (mobile)

Same layering as [../../savora-frontend-style/references/error-handling.md](../../savora-frontend-style/references/error-handling.md). Read it first. This file only adds what is different on a phone.

```text
apiClient         → turns every failure into ApiError (message safe to show)
Service / Helper  → no try/catch
hook action       → try/catch/finally → Alert / toast with error.message
useFocusEffect    → loader with try/catch + stale-result guard
ErrorBoundary     → render crashes → fallback screen + report
```

## apiClient additions (see `../code/apiClient.ts`)

| Failure    | Message                                             | Notes                                                                                                                      |
| ---------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| No network | `"No internet connection."`                         | `fetch` rejects with `TypeError`.                                                                                          |
| Timeout    | `"The server took too long to respond. Try again."` | `AbortController` after 15 s.                                                                                              |
| `401`      | server message                                      | Clears the token from secure storage and calls `onUnauthorized()` (set by the auth store) so navigation resets to sign-in. |
| `5xx`      | `"Something went wrong. Please try again."`         | Never show the server's stack or raw text.                                                                                 |

## How to show errors

| Situation                    | UI                                                            |
| ---------------------------- | ------------------------------------------------------------- |
| Action failed (save, delete) | `Alert.alert(title, error.message)` or a toast                |
| Screen data failed to load   | Inline error view with a **Retry** button (not only an alert) |
| Field invalid                | Message under the field, block the button                     |
| Offline                      | Banner at the top, not an alert per request                   |
| Permission denied            | Explain why it's needed + "Open settings"                     |

## Crash reporting

- `ErrorBoundary` (`../code/ErrorBoundary.tsx`) at the app root and one per navigator. It shows a fallback screen with "Try again", and calls `reportError(error)`.
- Install Sentry or Crashlytics once in `App.tsx`. `reportError` is the only function that talks to it.
- JS errors outside React (timers, promises) are reported by that SDK's global handler. Don't write your own `ErrorUtils.setGlobalHandler` unless the SDK doesn't.

## Don'ts

- ❌ An alert for every failed background request (the user is swiped away from a list and gets 3 alerts).
- ❌ `try/catch` around `navigation.navigate` or other calls that don't fail.
- ❌ Swallowing a permission result.
- ❌ Showing `error.toString()`.
- ❌ Catching an error in the hook and then `setState` after the screen is unmounted (use the `isCurrent` guard).
