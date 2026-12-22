# Error Handling (frontend)

**Principle: catch an error in the one place that can do something useful with it, and nowhere else.** More try/catch does not make an app safer. It hides bugs and makes code hard to read. The original ET365 skill said "every top-level action has try/catch". This keeps that rule and adds what was missing: one API client, stale-request protection and error boundaries.

Sources: [bulletproof-react error handling](https://github.com/alan2207/bulletproof-react/blob/master/docs/error-handling.md), [react-error-boundary](https://github.com/bvaughn/react-error-boundary).

## The five places

### 1. API client: the single door for HTTP errors

`code/apiClient.ts` wraps `fetch` (or axios). It converts **every** failure into one `ApiError`:

```ts
export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
```

- Server replied with `{ message }` → use that message.
- No response (offline, DNS, timeout) → `"Can't reach the server. Check your connection."`
- `401` → clear the session and send the user to sign-in (once, here, not in every screen).

Because of this, `error.message` is **always safe to show**. Nobody downstream needs to inspect status codes, unless a screen reacts to one specifically (`error.statusCode === 409`).

### 2. Services and Helpers: no try/catch

They pass errors up. Don't write `catch (e) { throw e }` or `catch (e) { throw new Error(e.message) }`. It adds nothing and loses the stack.

### 3. Hook actions and event handlers: try/catch/finally

```ts
const handleSaveOrder = async () => {
  const validation = validateOrderForm(orderForm);
  if (!validation.isValid) {
    showError(validation.error);
    return;
  }

  try {
    setIsSaving(true);
    await saveOrder(orderForm);
    showSuccess('Order saved.');
  } catch (error: any) {
    showError(error.message);
  } finally {
    setIsSaving(false);
  }
};
```

- Validate **before** the `try`. A failed validation is normal flow, not an exception.
- `finally` resets flags. A spinner never stays stuck.
- Show `error.message`. Log extra context with `console.error("Error in handleSaveOrder", error)` only when the user message alone wouldn't help a developer.

### 4. `useEffect` loaders: catch inside, ignore stale results

```ts
React.useEffect(() => {
  let isCurrent = true;

  const loadOrders = async () => {
    try {
      setIsLoading(true);
      const loadedOrders = await fetchOrders(selectedStatus);
      if (isCurrent) setOrders(loadedOrders);
    } catch (error: any) {
      if (isCurrent) setLoadError(error.message);
    } finally {
      if (isCurrent) setIsLoading(false);
    }
  };

  loadOrders();

  return () => {
    isCurrent = false;
  };
}, [selectedStatus]);
```

Why `isCurrent`: if the user switches the filter quickly, a slow first response can arrive **after** the second and overwrite it. It also avoids setting state on an unmounted component. Use `AbortController` instead when the request is expensive and you want to cancel it for real (pass `signal` to the client).

### 5. Render crashes: error boundaries

`try/catch` cannot catch errors thrown while rendering. One bad row would blank the whole app. Use [code/ErrorBoundary.tsx](../code/ErrorBoundary.tsx):

- **One at the app root** (last resort: "Something went wrong" + reload button).
- **One around each route/page**, so a crash in Orders doesn't take down the sidebar.
- Around a single panel or widget only when it renders risky list data.
- Boundaries do **not** catch async errors or event-handler errors. Those are covered by #3 and #4.

## Show errors to users

| Situation                    | How                                                         |
| ---------------------------- | ----------------------------------------------------------- |
| Action failed (save, delete) | Toast or alert with `error.message`                         |
| Page data failed to load     | An inline error state with a Retry button, not just a toast |
| Form field invalid           | Message next to the field (and block submit)                |
| Background failure           | `console.error` only                                        |

Always render all three states of a loader: **loading, error, empty**. A list that shows nothing when the request failed looks the same as "no data".

## Don'ts

- ❌ `catch (e) {}` (silent). At minimum `console.error`.
- ❌ `try/catch` around every function "just in case".
- ❌ `throw "message"`. Throw `new Error("message")` or `ApiError`.
- ❌ Reading `error.response.data.message` in screens. That is the client's job.
- ❌ `.then().catch()` chains in new code.
- ❌ An un-awaited async call without its own try/catch (it becomes an unhandled rejection).
- ❌ Showing raw technical text (`TypeError: Cannot read properties of undefined`) to users. The boundary shows a generic message and logs the real one.

## Data-shape crashes

Most `Cannot read properties of undefined` crashes come from **unchecked raw data**, not from missing `?.` on one line. Check once in `normalizeX` at the door (see `code/orderHelper.ts` → `normalizeOrder`) and trust the types after that. If the same raw field is read in 2+ files, it needs a normalizer.
