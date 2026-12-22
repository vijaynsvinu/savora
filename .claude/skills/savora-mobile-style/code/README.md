# Mobile code templates

Reference templates, **not compiled** by the project. They show what is different on React Native.

| File                     | Shows                                                                   |
| ------------------------ | ----------------------------------------------------------------------- |
| `apiClient.ts`           | timeout, offline message, 401 handling, token from secure storage       |
| `secureStorage.ts`       | the only file that touches the keychain                                 |
| `theme.ts`               | `ITheme`, light/dark, `useThemedStyles`                                 |
| `useOrders.ts`           | the hook with `Alert`, `useFocusEffect` loader, pull to refresh, paging |
| `OrdersScreen.tsx`       | FlatList screen, memoized row, loading/error/empty, themed styles       |
| `orderService.paging.ts` | the paged fetch to add to the frontend service (`fetchOrdersPage`)      |
| `ErrorBoundary.tsx`      | fallback screen + `reportError`                                         |

`OrderType.ts`, `orderHelper.ts` and `orderService.ts` are **identical to the frontend ones**. Copy them from `../../savora-frontend-style/code/`, then add `fetchOrdersPage` from `orderService.paging.ts`. The ErrorBoundary uses plain inline styles on purpose, because the theme may be what crashed.
