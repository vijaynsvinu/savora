# Readable Code: Rules With Examples

Examples use an **Orders** feature. The full, working versions are in [../code/](../code/). When you write a new Helper, Service, hook or component, copy the **shape** of these.

---

## 1. Helper file (`<Feature>Helper.ts`)

- The exported entry function sits at the bottom and reads like a summary.
- Private helpers sit above it, each one a step you could explain to a colleague.
- Guards only where data can really be missing. Comments only for why or an example.

```ts
const calculateLineTotal = (line: IOrderLine): number => {
  const discountMultiplier = 1 - line.discountPercent / 100;

  return line.unitPrice * line.quantity * discountMultiplier;
};

export const calculateOrderTotal = (
  order: IOrder,
  taxPercent: number,
): number => {
  if (!order.lines.length) return 0;

  let subtotal = 0;

  for (const line of order.lines) {
    subtotal += calculateLineTotal(line);
  }

  // Tax is added once on the subtotal, not per line, so rounding stays correct
  return Math.round(subtotal * (1 + taxPercent / 100) * 100) / 100;
};
```

### What NOT to write (the over-defensive style)

```ts
// ❌ micro-helpers that each wrap one expression
const toSafeArray = <T = any>(value: any): T[] => (Array.isArray(value) ? value : []);
const isPlainObject = (value: any): boolean =>
    value !== null && typeof value === "object" && !Array.isArray(value);

// ❌ type guards on values that are already typed, plus try/catch inside a pure helper
export const evaluateRule = (rule: IRule, value: any): boolean => {
    try {
        if (!isPlainObject(rule) || !rule?.operator) { return false; }
        ...
    } catch { return false; }
};
```

### ✅ The same function written readably

```ts
export const evaluateRule = (rule: IRule, value: any): boolean => {
  if (!rule.operator) return false;

  switch (rule.fieldType) {
    case 'Number':
      return evaluateNumberRule(rule, value);
    case 'Date':
      return evaluateDateRule(rule, value);
    default:
      return evaluateOptionRule(rule, value);
  }
};
```

---

## 2. Validator (in `<Feature>Helper.ts`)

```ts
export interface IValidationResult {
  isValid: boolean;
  error?: string;
}

export const validateOrderForm = (form: IOrderForm): IValidationResult => {
  if (!form.customerName.trim()) {
    return {
      isValid: false,
      error: strings?.EnterCustomerName || 'Please enter the customer name.',
    };
  }

  if (!form.lines.length) {
    return {
      isValid: false,
      error: strings?.AddOneLine || 'Please add at least one line.',
    };
  }

  return { isValid: true };
};
```

One rule gives one early return, so it reads like a list. Use `// ----` dividers only when the validator has several groups.

---

## 3. Service (`<Feature>Service.ts`)

A Service is a thin typed wrapper over the API client. **It has no try/catch.** The client already turns failures into an `ApiError`, so the Service only builds the request and returns normalized data.

```ts
export const fetchOrders = async (status?: TOrderStatus): Promise<IOrder[]> => {
  const response = await apiClient.get('/orders', { params: { status } });

  return normalizeOrders(response.data);
};

export const saveOrder = async (order: IOrderForm): Promise<IOrder> => {
  const response = await apiClient.post('/orders', order);

  return normalizeOrder(response.data);
};
```

- `normalizeOrders` is the door. It lives in the Helper and guarantees the shape (see `code/orderHelper.ts`).
- Background work the user shouldn't see (analytics ping, cache warm-up) is the one case that catches inside a Service: log with `console.error("Error in <name>", error)` and return a default.

### Who catches an error?

```text
apiClient.post()        throws ApiError  → no catch (it creates the error)
  saveOrder()           passes it up     → no catch, no re-throw
    handleSaveOrder()   TOP LEVEL        → try/catch/finally + show error.message
```

---

## 4. Hook (`use<Feature>.ts`)

See the full file: [../code/useOrders.ts](../code/useOrders.ts). The shape:

```ts
const useOrders = () => {
  // 1. shared services
  // 2. state
  // 3. memoized values
  // 4. effects (loader with stale-result guard)
  // 5. handlers (validate -> confirm -> try/catch/finally)
  // 6. return one object
};
```

- **Nothing but constants and interfaces above the hook.** Pure helpers are imported from `*Helper.ts`.
- Nested state is updated immutably:

```ts
const handleLineChange = (
  lineIndex: number,
  key: keyof IOrderLine,
  value: string | number,
) => {
  setOrderForm((previous) => ({
    ...previous,
    lines: previous.lines.map((line, index) =>
      index === lineIndex ? { ...line, [key]: value } : line,
    ),
  }));
};
```

### Context (large features only)

See [../code/OrdersContext.tsx](../code/OrdersContext.tsx). The Provider calls the hook once, and every child reads it with `useOrdersContext()`. The guard throws a clear error if it is used outside the provider.

---

## 5. Component

See [../code/OrderList.tsx](../code/OrderList.tsx).

- The props interface sits directly above the component, with defaults in the destructuring.
- Derived values are named booleans before `return`, so the JSX stays simple.
- Small view-only pieces (`OrderRow`) are local components in the same file.
- Conditional classes: ``className={`OrderStatusPill${isSelected ? " is-selected" : ""}`}``.
- Loading, error and empty states are rendered explicitly, in that order, before the list.

---

## 6. Formatting: before and after

### Before: compact (hard to scan)

```ts
export const expandOrderForEdit = (
  order: IOrder,
  products?: IProduct[],
): IOrder => {
  if (order.isLocked) return order;
  const saved: Record<string, IOrderLine> = {};
  for (const line of order.lines) {
    saved[line.productId] = line;
  }
  const productList = products || [];
  const expanded = productList.map(
    (product) => saved[product.id] || createEmptyLine(product),
  );
  return { ...order, lines: expanded };
};
```

### After: vertical

```ts
// Saved orders only hold the products that were ordered, so edit mode adds the others back
export const expandOrderForEdit = (
  order: IOrder,
  products?: IProduct[],
): IOrder => {
  if (order.isLocked) return order;

  const savedLines: Record<string, IOrderLine> = {};

  for (const line of order.lines) {
    savedLines[line.productId] = line;
  }

  const productList = products || [];

  const expandedLines = productList.map(
    (product) => savedLines[product.id] || createEmptyLine(product),
  );

  return {
    ...order,
    lines: expandedLines,
  };
};
```

What changed: parameters one per line, long `.map(...)` broken out, blank line before the loop and before `return`, returned object spread over lines, 4-space indentation.

### Other rules

- Comments explain why or give an example. At most one short line at the top of a file for its purpose.
- No commented-out code, no unused imports, no `console.log` (use `console.error` in catch blocks only).
- When you edit an existing file, format only the code you add or change.
