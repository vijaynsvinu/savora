# Frontend code templates

Reference templates for a small **Orders** feature. They are **not compiled** by the project. Copy the shape, rename for your feature.

| File                | Goes in            | Shows                                                  |
| ------------------- | ------------------ | ------------------------------------------------------ |
| `apiClient.ts`      | `src/services/`    | the single HTTP door, `ApiError`                       |
| `ErrorBoundary.tsx` | `src/components/`  | render-crash protection                                |
| `OrderType.ts`      | `features/Orders/` | `I`/`T` types, constant maps                           |
| `orderHelper.ts`    | `features/Orders/` | pure logic, `normalizeOrder` (the door), validator     |
| `orderService.ts`   | `features/Orders/` | API calls, no try/catch                                |
| `useOrders.ts`      | `features/Orders/` | hook: state, loader with stale guard, save handler     |
| `OrdersContext.tsx` | `features/Orders/` | Context + guard (large features only)                  |
| `OrderList.tsx`     | `features/Orders/` | view with loading/error/empty states, local components |

`showError`, `showSuccess` and `strings` stand for the app's toast function and string table.
