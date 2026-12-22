---
name: savora-frontend-style
description: Vijay's coding style for React + TypeScript web frontends in Savora. Use it whenever you create, modify or refactor frontend code, including components, hooks, Context providers, Type/Service/Helper files, validation, API calls, error handling, strings and CSS. It covers readable function writing and splitting, naming, folder structure, formatting and a light, non-defensive error-handling approach. Adapted from the ET365 coding-style skill.
---

# Savora Frontend Style (React + TypeScript)

> **In the savora repo, read `savora-project-rules` first.** Where it differs from this skill (formatting is Prettier, SQLite not Postgres, shared Zod schemas, design tokens, i18n, `pnpm check`), **it wins**. Git changes follow `savora-git-workflow`.
> In the savora repo the HTTP client is `@savora/api-client`, colours and spacing come from `@savora/tokens`, text from shared i18n keys, and schemas from `@savora/shared`. The `code/` templates show the shape, not the final imports.

The goal is **code Vijay can read top to bottom and understand at once**. This skill is adapted from `et365-coding-style`, with the SharePoint/SPFx-only rules moved out to [references/et365-project-rules.md](references/et365-project-rules.md) (read that file only if the project really uses SPFx, Fluent UI or `ETHomeConfigManager`).

Files in this skill:

- [references/readable-code.md](references/readable-code.md): the readability rules with full examples. **Read it before writing a Helper, Service or hook file.**
- [references/error-handling.md](references/error-handling.md): where errors are caught, shown, logged or ignored, with the reasons.
- [references/et365-project-rules.md](references/et365-project-rules.md): the original SPFx project rules (optional).
- [code/](code/): working templates. Copy their **shape** when you write a new feature. See [code/README.md](code/README.md).

The mobile app uses the same rules. See `savora-mobile-style`. The API server is covered by `savora-api-style`.

## 0. Before writing anything

- Open the file you will change and one or two files next to it. Match their indentation, quotes and structure.
- Look for something to reuse first: shared UI components, `utils/`, the API client.
- Change only what the task needs. Don't reformat, rename or restructure code the task doesn't touch. If you notice a bug outside the task, mention it instead of fixing it.
- Before pushing, run `pnpm format` and `pnpm check` (lint, typecheck, build). Don't start dev servers in the background unless Vijay asks.

## 1. Readable functions (core rules)

1. **The main function reads like a summary.** It checks its input, picks the case, and calls named steps (see `code/orderHelper.ts`).
2. **Split by meaning, not by technical step.** A helper should be something you could explain to a colleague (`calculateOrderTotal`, `getOverdueOrders`). Don't create micro-helpers like `toSafeArray`, `isPlainObject` or `normalizeText` just to wrap one expression.
3. **Share logic only when it really is the same.** A little repetition is fine when it keeps each case obvious.
4. **Check at the door, trust inside.**
   - **At the door**, where raw data enters (an API response, `localStorage`, URL params, user input), write one `parseX`/`normalizeX` function. It checks strictly and returns a clean typed interface.
   - **Inside**, functions that receive that typed interface don't check it again. They only check what can really be missing, such as an optional prop (`field?.options || []`).
5. **One-line guards are fine** for a simple return: `if (!data) return "";`. Use braces when the body has more than one statement.
6. **Comments explain why, or give an example.** `// February doesn't have 31`, `// "MM/DD/YYYY" -> "MM/DD"`. Never restate what the code says. No banners, no commented-out code.
7. **Names start with a verb that tells you the result:**
   - `calculateX` computes data.
   - `getX` looks up or builds a value.
   - `validateX` returns `{ isValid, error }`.
   - `fetchX`, `saveX`, `updateX` and `deleteX` are API calls.
   - `handleX` is a UI event, and an `onX` prop is a callback.
   - `isX`, `hasX`, `canX` and `showX` are booleans.
   - The verb is only half the name. The rest must say **what** it works on and **what comes back**. See [§3](#descriptive-names).
8. **Format vertically.** See §7.
9. **Predictable return shapes:** lists return `[]` on bad input, saves return the saved record or throw, validators return `{ isValid, error }`.

Loops:

- Use `for (const item of list)` for anything with conditions or pushes.
- Simple one-step `.map`, `.filter` and `.find` are fine.
- **Never `.forEach`.**
- Use `async/await`, never `.then()` chains in new code.

## 2. Errors (short version)

Full guide with examples: [references/error-handling.md](references/error-handling.md). The rule of thumb is **handle an error in one place per layer and stop there**:

| Layer                                  | What it does with an error                                                                                                        |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **API client** (`apiClient.ts`)        | The only place that knows about HTTP. Turns every failure (network, 4xx, 5xx) into one `ApiError` with a user-readable `message`. |
| **Service** (`*Service.ts`)            | Calls the client and returns typed data. **No try/catch.** Errors pass through.                                                   |
| **Helper** (`*Helper.ts`)              | Pure logic. **No try/catch.** Guard clauses only.                                                                                 |
| **Hook action** (save, load, delete)   | **try/catch/finally.** Shows the message, and resets loading flags in `finally`.                                                  |
| **Event handler / `useEffect` loader** | Same as a hook action. An async function that is never awaited must have its own `try/catch`.                                     |
| **Render crash**                       | An error boundary at the app root and around each route.                                                                          |

Key points:

- **If the user must see the error, throw.** Services throw, the hook action catches and shows `error.message`.
- **If it's background work the user doesn't care about**, catch it, `console.error("Error in <functionName>", error)` and return a default (`[]`, `false`, `null`).
- Never leave a catch empty, and never `catch` just to re-`throw`.
- Throw `new Error("...")` (or `ApiError`), never a string.
- Reset `isLoading`/`isSaving` in `finally`, so a failure never leaves a stuck spinner.
- In `useEffect`, ignore results of a request that is out of date (unmounted or the input changed). See the example in `code/useOrders.ts`.

### Reading data safely (enough checks, not too many)

| Where the value comes from                                           | What to do                                                                                                                                              |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Outside** the app: API response, stored JSON, URL params           | Read it in **one** `parseX`/`normalizeX` function. Arrays are always arrays, objects have their keys, missing parts get defaults. Don't cast with `as`. |
| **Inside** the app: a typed object from a `normalizeX`, props, state | Trust the type. No extra checks.                                                                                                                        |
| **Optional** by design: optional props, `find()` results             | `?.` with a fallback, e.g. `field?.options \|\| []`.                                                                                                    |

1. **An index read or a `find` can be undefined, so chain after it.** `list[0]?.id`, never `list[0].id`. Same for `.find(...)`, `.pop()`, `.shift()`, `.at()` and `split(...)[n]`.
2. **The same raw field read in 2+ files needs a normalizer.** Don't add a `?.` to each screen.
3. **When you add a new source of data, check every place that reads the old shape.** Imports, sync and AI extraction can create records with empty parts.
4. **Parse stored JSON with `safeJsonParse(value, fallback)`**, never a raw `JSON.parse`, and pass the fallback that matches the shape (`[]` or `{}`).
5. **Don't guard what can't be missing.** No `?.` chains on typed values, no try/catch in pure helpers. Too many checks hide real bugs and make code hard to read.

## 3. Naming and TypeScript

- Interfaces use an `I` prefix plus PascalCase (`IOrder`, `IOrderListProps`). Type aliases use a `T` prefix (`TOrderStatus`).
- Use `any` for raw API payloads before they are normalized. Never use `unknown`.
- Give every exported function explicit parameter and return types.
- Use full, clear names. Never single letters or cryptic abbreviations (`const orderForm = useOrderForm()`, not `const f = ...`).
- Use string-literal unions for fixed choices. Name constant maps `UPPER_SNAKE_CASE`.

### Descriptive names

**The test:** someone reading only the line that calls the function should be able to say what it does and what it returns, without opening it.

1. **Verb + what + (from/for what).** `getMandatoryShownFieldIds`, not `keepMandatorySubset`.
2. **Use plain, everyday words.** Avoid jargon verbs like `prune`, `compact`, `collect`, `resolve`, `apply`, `sync`, `claim` and `upsert`. Prefer `remove`, `get`, `build`, `add`, `update` and `addOrUpdate`.
3. **Say the feature's words.** Use the names the user sees in the UI (order, field, section), not internal ones like `token`, `candidate` or `registry`.
4. **No vague words on their own:** `data`, `item`, `info`, `value`, `result`, `temp`, `obj`, `list`, `mode` and `state` need a noun that says which one (`selectedOrderStatus`, not `value`).
5. **Booleans read as a yes/no question:** `isFieldOnForm`, `hasMandatoryFields`, `canEditOrder`.
6. **Collections are plural and say what they hold:** `placedFieldIds`, `overdueOrders`, not `ids` or `arr`.
7. **Long is fine**, up to about 5 words. More than that and the function does too much.
8. **Name it after what it gives back**, not how it works (`calculateFieldStates`, not `evaluateOnce`).
9. **No one-word helpers** like `always`, `never` or `check`.

| ❌ Unclear             | ✅ Descriptive                     |
| ---------------------- | ---------------------------------- |
| `keepMandatorySubset`  | `getMandatoryShownFieldIds`        |
| `compactCondition`     | `removeEmptyOptionMappings`        |
| `pruneConditions`      | `removeConditionsForMissingFields` |
| `collectShowIds`       | `getShownFieldIds`                 |
| `evaluateOnce`         | `calculateFieldStatesOnePass`      |
| `isSingleAttachmentOn` | `isSingleAttachmentEnabled`        |

**When renaming existing code:** rename only when the task asks, rename every caller in the same change, and keep exported names that other features import unless Vijay agrees.

## 4. Files and folders

Keep the MVVM split: a `.tsx` view, a `use*.ts` hook, `*Service.ts`, `*Helper.ts` and `*Type.ts`.

```text
src/
├── components/UI/        # shared, generic building blocks (Button, Input, Modal)
├── features/<FeatureName>/   # see below
├── hooks/                # hooks shared by several features
├── services/apiClient.ts # the one HTTP client
├── utils/                # AllUtilities.ts: small pure functions used by several features
├── store/                # global state (Redux/Zustand), if the app has one
└── config/               # env, constants
```

- **Small feature** (1–2 screens, panels or dialogs): all files flat in `features/<FeatureName>/`.
- **Large feature** (3+ screens, panels or dialogs, or Context): `components/`, `hook/` and `utility/` inside it. `<FeatureName>Type.ts`, `<FeatureName>Service.ts` and `<FeatureName>Helper.ts` go in `utility/`.
- `*Type.ts` holds interfaces, types and constant maps. `*Service.ts` holds API calls. `*Helper.ts` holds pure logic, defaults and validators.

### Splitting files: medium granularity

**Split when a piece is a different concern, not only because a file is long.**

**Components: one file per screen, panel or dialog.**

- Small view-only pieces used only by that screen (toolbar, a card, a row) go in the **same file**, as local components above the main export.
- Give a piece its own file only if: **(a)** two or more screens use it, **(b)** it has its own state, hooks or substantial logic, **(c)** it opens on its own as a panel or dialog, or **(d)** the parent is over about 400 lines and the piece is its largest self-contained part.
- Don't create a component file under about 80 lines unless (a) or (c) applies.

**Hooks:** one main hook per feature. The Context, Provider and `use<Feature>Context()` guard live in their own `<Feature>Context.tsx`. Over about 500 lines, consider a second hook for one clearly separate area.

**Utility:** over about 700 lines, consider a second Helper along a clear domain boundary.

**All limits are soft.** A cohesive 420-line file stays as it is.

**Simple utility functions never get their own file.** Add them to `utils/AllUtilities.ts`. This covers small, pure functions used by several screens (formatting, converting, `safeJsonParse`). `<Feature>Helper.ts` is only for that feature's own logic.

### Savora splitting notes

Medium granularity stays. For Savora:

1. **Pure logic that more than one app needs goes in `packages/shared`, not in the feature's Helper.** Bill totals, GST, quantity and money conversion are used by the server, web and mobile. The feature's `<Feature>Helper.ts` keeps only that screen's own logic (its validators, its defaults, its list filters).
2. **Expect Billing to split more than other modules.** Open bills, quick keys, the bill panel and the payment dialog each have their own state, and payment is a dialog, so rules (b) and (c) apply and they become separate files. That is the rules working, not a reason to loosen them. Smaller modules (Sold out items, Add expense) stay as one screen file with local components.

**Similar components in the same file:**

- ✅ **Valid:** different small pieces used only by that screen (`OrderRow`, `OrdersToolbar`, `OrdersEmptyState`), kept above the main export.
- ❌ **Not valid:** two components that are near copies of each other (`OrderRow` and `ArchivedOrderRow` that differ by one button). Write **one** component and pass a prop (`isArchived`, or an `actions` slot).
- If a "similar" component is also needed by another screen, it moves to its own file under rule (a), and both screens import it.
- If the file collects more than about four local components, or passes about 400 lines, rule (d) applies: move the largest self-contained one out.

## 5. Components, hooks and Context

- `import * as React from "react"` and call hooks as `React.useState`, `React.useMemo` and so on.
- **App-wide services are read where they are used, not passed down as props.** Import the API client, the toast/alert function and the i18n strings directly (or get them from a hook or Context). Don't thread `strings`, `apiClient` or `showToast` through five layers of props.
- **Inside a component:** shared services first, then local state, then derived booleans, then handlers, then `return`. Use `{cond && <X />}` for one branch and a ternary for two.
- **Components render.** Business logic, validation and saving live in the hook. Small UI-only handlers (open/close, keyboard) can stay in the component.
- **A hook returns one object** of state, setters and handlers.
- **What goes in a hook file:**
  - **Above the hook**, only imports, constants, initial state and the hook's params interface.
  - **Inside the hook**, every function that uses state, props or alerts, in this order: shared services, state, memoized values, effects, handlers, `return`.
  - **Pure functions** go in `<Feature>Helper.ts` and are imported.
  - **Never write a function in the hook file but outside the hook.** Even a small one-off goes in `*Helper.ts`.
- **Large features use Context:** a `use<Feature>` hook plus a `<Feature>Context.tsx` with the Provider and a `use<Feature>Context()` guard that throws outside the provider. **Small features** use a hook and pass props.
- Prefer the shared `components/UI/` wrappers over raw library controls. If a generic wrapper is missing, add it there.
- Mount panels and dialogs only while they are open: `{isOpen && <Panel ... />}`.
- Lists need a stable `key` (the record id, never the array index when the list can reorder).
- Use `React.useMemo` for computed data, and `React.useCallback` only when the function is a `useEffect` dependency.

## 6. Validation, alerts, strings and CSS

- Validators live in `*Helper.ts` and return `{ isValid, error }`, with one early return per rule.
- The hook validates before any save and shows the error through the app's toast/alert.
- Before a save, update or delete that matters, confirm with the user and stop if they cancel.
- **Validate on the client for speed, trust the server for truth.** The server's message still shows in the catch.
- All UI text goes through the strings file with an English fallback: `strings?.Key || "English fallback"`. No `:` or `;` inside string values. Full alert sentences end with `.` or `?`.
- CSS classes are PascalCase with full words (`OrderCardTitle`) or the file's existing style, scoped under the feature's container class, with `is-selected` for state.
- **Colours come only from theme variables or tokens, never hex.** No inline `style={{}}`, add a class instead.
- **Never style or select by an element id used for test automation.** Add your own class.
- **CSS must not reach outside its feature.** Never write a bare global selector on a library class (`.ant-table td`). Scope it under your own container class.

## 7. Formatting (read vertically)

1. **Parameters:** with 2 or more, one per line, and the closing `): ReturnType => {` on its own line. A single short parameter stays inline.
2. **Calls to your own functions** with 3 or more arguments, or any call that doesn't fit on one line: one argument per line.
3. **Long conditions:** one check per line, with `&&` / `||` at the end of each line.
4. **Long assignments:** break after `=` and indent the value.
5. **Chained calls** that don't fit on one line: one `.call()` per line.
6. **Returned or built objects** with 2 or more properties: one property per line. Tiny ones like `{ isValid: true }` can stay inline.
7. **Destructuring** of 4 or more names: one name per line, **even when it would fit on one line.**

   ```ts
   // prettier-ignore
   const {
     visibleOrders,
     isLoading,
     loadError,
     handleRetryLoad,
     handleDeleteOrder,
   } = useOrders();
   ```

   Not `const { visibleOrders, isLoading, loadError, handleRetryLoad, handleDeleteOrder } = useOrders();`. **Prettier note:** at the repo's `printWidth` of 100, Prettier joins a destructuring back onto one line when it fits (it only keeps object _literals_ vertical), and `pnpm format:check` then fails. Until the repo's `printWidth` is 80, put `// prettier-ignore` on the line above any destructuring you keep vertical on purpose.

8. **Blank lines** go after guard clauses, between groups of declarations, before loops and before the final `return`.
9. **Block bodies:** `=> { ... return ...; }` for anything beyond a trivial one-liner. No long implicit-return arrows, no nested ternaries (use `if` + `return`), no long `.filter().map()` chains (use `for...of`).
10. **Indentation and quotes:** in the savora repo Prettier decides (2 spaces, single quotes, trailing commas, 100 columns), so run `pnpm format`. The 4-space, double-quote style in the examples is ET365's. Keep the vertical habits (blank lines, one idea per line) either way.
11. **When you edit an existing file**, format only the code you add or change.

## 8. Final check (keep it short)

- [ ] Could Vijay read the main function and know what it does without opening every helper?
- [ ] Helpers are split by meaning, there are no micro-helpers, and guards appear only where data can really be missing.
- [ ] Names follow the verb rules, interfaces use `I`, and every name passes the "read only the call line" test.
- [ ] Services and Helpers have no try/catch. Every top-level async action has try/catch with `finally` for loading flags.
- [ ] No empty catch, no catch-and-rethrow, no `throw "string"`.
- [ ] Raw data is checked once at the door (`parseX`/`normalizeX`). Every `[0]`, `.find()` and `.pop()` result is followed by `?.`.
- [ ] `useEffect` requests ignore stale results.
- [ ] Formatted vertically: parameters and long calls one per line, blank lines between steps, no nested ternaries.
- [ ] Each new file has a reason to exist, and hook files have no functions outside the hook.
- [ ] Strings use the fallback pattern, colours come from theme tokens, there are no inline styles.
- [ ] The diff touches only what the task needed.
