---
name: savora-mobile-style
description: Vijay's coding style for the React Native (TypeScript) mobile app in Savora. Use it whenever you create or change mobile code, including screens, components, hooks, navigation, theme and styles, FlatList screens, API calls, secure storage, permissions, error handling and tests. It builds on savora-frontend-style (same readability, naming, hook and error rules) and adds the React Native specifics.
---

# Savora Mobile Style (React Native + TypeScript)

> **In the savora repo, read `savora-project-rules` first.** Where it differs from this skill (formatting is Prettier, SQLite not Postgres, shared Zod schemas, design tokens, i18n, `pnpm check`), **it wins**. Git changes follow `savora-git-workflow`.

**Everything in `savora-frontend-style` applies here**: readable functions, check-at-the-door, naming, the `I`/`T` prefixes, the Type/Service/Helper/hook split, the formatting rules and the final check. Read `../savora-frontend-style/SKILL.md` first, then use this file for what is different on mobile. The API it talks to is built with `savora-api-style`.

Files in this skill:

- [references/react-native-rules.md](references/react-native-rules.md): lists, layout and safe areas, keyboard, platform differences, performance, permissions, with examples.
- [references/error-handling.md](references/error-handling.md): the frontend error layers plus offline, timeouts, 401, permission denied and crash reporting.
- [references/structure.md](references/structure.md): folder layout, navigation typing, theme, storage.
- [code/](code/): working templates. See [code/README.md](code/README.md). For the Type, Helper and Service files, **copy the ones in `../savora-frontend-style/code/`**, they are identical on mobile.

## 0. Before writing anything

- Open the screen you will change and one next to it. Match their structure.
- Reuse: the theme (`useTheme`), `components/UI/`, `apiClient`, `secureStorage`.
- Change only what the task needs.
- Before pushing run `pnpm format` and `pnpm check`. Don't run `expo start`, `run-android/ios`, `pod install`, `gradlew` or an EAS build unless Vijay asks.
- Don't add a native library (anything needing `pod install`, or a config plugin) without telling Vijay. It changes the build.
- Never write web code: no `div`, `span`, `onClick`, CSS files or `localStorage`.

## 1. What is the same as the frontend

| Rule                                                         | Mobile version                                                                   |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Hook returns one object, logic in the hook                   | Same. `useOrders.ts` is the same file.                                           |
| Service has no try/catch, hook action has try/catch/finally  | Same.                                                                            |
| `normalizeX` at the door                                     | Same.                                                                            |
| `showError`/`showSuccess`                                    | `Alert.alert` or a toast (`notify.ts`).                                          |
| Confirm before delete                                        | `Alert.alert` with Cancel and a destructive button (wrapped in `confirmAction`). |
| Component file only for a screen, shared piece, or own logic | Same. Small row/header pieces stay local in the screen file.                     |
| No inline styles, colours from theme                         | See §3, the same idea with `StyleSheet`.                                         |
| All text from strings with a fallback                        | Same.                                                                            |

## 2. Structure

```text
src/
├── screens/<Feature>/        # one folder per feature, like the frontend `features/`
│   ├── <Feature>Screen.tsx   # a screen reached by navigation
│   ├── use<Feature>.ts
│   ├── <Feature>Service.ts
│   ├── <Feature>Helper.ts
│   └── <Feature>Type.ts
├── components/UI/            # Button, Input, Card, EmptyState... (shared, theme-aware)
├── navigation/               # RootNavigator.tsx, navigationTypes.ts
├── services/
│   ├── apiClient.ts
│   └── secureStorage.ts
├── theme/                    # theme.ts, ThemeProvider.tsx, useThemedStyles.ts
├── hooks/                    # shared hooks (useAppState, useNetworkStatus)
├── utils/AllUtilities.ts
└── config/env.ts
```

Same medium-granularity rules as the frontend: a screen is a file, small view pieces (`OrderRow`, `ListHeader`) are local components in it. Large features add `components/`, `hook/`, `utility/` like the frontend.

Details: [references/structure.md](references/structure.md).

## 3. Styles and theme

- Styles live in `StyleSheet.create`, **at the bottom of the screen file**, or in `<Feature>Styles.ts` when the file is long. Never `style={{ ... }}` objects in the JSX.
- **Colours, spacing, font sizes and radii come from the theme**, never hex or magic numbers: `theme.colors.surface`, `theme.spacing.md`, `theme.radius.card`. In the savora repo the theme is built from `@savora/tokens` (`light` and `dark`), so `code/theme.ts` shows the pattern but its hex values are placeholders.
- Because colours depend on the theme (light/dark), create styles from the theme with `useThemedStyles`:

```tsx
const OrdersScreen = () => {
    const styles = useThemedStyles(createStyles);
    ...
};

const createStyles = (theme: ITheme) =>
    StyleSheet.create({
        container: {
            flex: 1,
            padding: theme.spacing.md,
            backgroundColor: theme.colors.background
        }
    });
```

- Style names say what the element is (`orderRow`, `orderRowTitle`), not how it looks (`redText`).
- Platform differences go through `Platform.select`, in the style file, not as `if` blocks in the JSX.
- Touch targets are at least 44×44 pt. Use `Pressable` with `hitSlop` for small icons.

## 4. Screens and navigation

- A screen is a component that is a route. Name it `<Feature>Screen`. Its props are typed from the navigation param list (`NativeStackScreenProps<TRootStackParamList, "OrderDetail">`).
- **Navigation params are ids and small values**, never whole objects (they go stale and aren't serializable). The screen loads the data itself.
- Call `navigation.navigate` from the screen or from the hook (via `useNavigation`). Never from a Helper or Service.
- One `navigationTypes.ts` holds `TRootStackParamList`. Register it once for global typing.
- Screen-level work (loading data on focus) uses `useFocusEffect` with the same stale-result guard as the frontend `useEffect`.

## 5. Lists

- **Any list that can be longer than a screen is a `FlatList`** (or FlashList), never `ScrollView` + `.map`.
- `keyExtractor` returns the record id. `renderItem` renders a **local memoized row component** (`React.memo`) that receives primitive props or one stable object.
- Always give: `ListEmptyComponent`, `refreshing` + `onRefresh` (pull to refresh), and `onEndReached` with the API's `nextCursor` for paging.
- Don't create functions or objects inline in `renderItem` that change every render. Pull them out or `useCallback` them.

Example: [code/OrdersScreen.tsx](code/OrdersScreen.tsx).

## 6. Errors (mobile additions)

Frontend layering stays: **apiClient → Service (no try/catch) → hook action (try/catch/finally) → ErrorBoundary for render crashes.** Details: [references/error-handling.md](references/error-handling.md). On mobile also:

- The client sets a **request timeout** (15 s) and turns "no network" into `"No internet connection."`. Mobile networks fail far more than desktop ones.
- A `401` clears the token in secure storage and sends the user to sign-in, once, in the client.
- **Permission denied** (camera, location, notifications) is a normal state, not an error. Show an explanation and a button to open settings (`Linking.openSettings()`).
- Show load failures **inside the screen** with a Retry button. Use `Alert` for action failures.
- Use the `ErrorBoundary` at the app root and per navigator. Report crashes to Sentry/Crashlytics from `componentDidCatch`.
- Don't add `try/catch` around native module calls "in case". Wrap only the ones that really fail (permissions, biometrics, file access) and handle the failure.

## 7. Data, storage and security

- **Tokens and secrets go in secure storage** (`expo-secure-store` or Keychain), via `services/secureStorage.ts`. **Never** `AsyncStorage` for tokens.
- `AsyncStorage` is for non-sensitive settings and caches. Parse what you read with `safeJsonParse(value, fallback)`.
- API base URL comes from `config/env.ts` (`EXPO_PUBLIC_API_URL`). Use `https` in release builds.
- No secrets in the app bundle. Anything in the JS bundle can be read.
- Don't `console.log` tokens, passwords or user records. Remove `console.log` before finishing.

## 8. Final check

- [ ] The frontend checklist passes (names, no micro-helpers, no try/catch in Service/Helper, `normalizeX` at the door, vertical formatting).
- [ ] No web elements, no inline `style={{}}`, no hex colours, no magic numbers where a theme token exists.
- [ ] Long lists use `FlatList` with `keyExtractor`, a memoized row, an empty state and pull to refresh.
- [ ] Screen has loading, error (with Retry) and empty states.
- [ ] Content is inside safe areas, and forms are inside a `KeyboardAvoidingView`.
- [ ] Navigation params hold ids, not objects, and are typed.
- [ ] Tokens use secure storage. No secrets or `console.log` of user data.
- [ ] Permission denial is handled with a message and a link to settings.
- [ ] Both iOS and Android were considered (`Platform.select`, back button, status bar).
- [ ] No native build or `pod install` was run, and no native dependency was added without asking.
