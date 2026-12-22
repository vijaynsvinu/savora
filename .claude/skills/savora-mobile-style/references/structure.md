# Structure, Navigation, Theme, Storage

## Navigation types

```ts
// navigation/navigationTypes.ts
export type TRootStackParamList = {
  Orders: undefined;
  OrderDetail: { orderId: string }; // ids only, never the whole order
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends TRootStackParamList {}
  }
}
```

```tsx
type TOrderDetailProps = NativeStackScreenProps<TRootStackParamList, "OrderDetail">;

const OrderDetailScreen = ({ route }: TOrderDetailProps) => {
    const { orderId } = route.params;
    const { order, isLoading, loadError } = useOrderDetail(orderId);
    ...
};
```

## Theme

```ts
// theme/theme.ts
export interface ITheme {
    colors: { background: string; surface: string; text: string; primary: string; border: string; danger: string };
    spacing: { xs: number; sm: number; md: number; lg: number };
    radius: { card: number; button: number };
}

export const LIGHT_THEME: ITheme = { ... };
export const DARK_THEME: ITheme = { ... };
```

`ThemeProvider` follows `useColorScheme()`. `useTheme()` returns the theme. `useThemedStyles(createStyles)` memoizes `createStyles(theme)` so styles are rebuilt only when the theme changes (see `../code/theme.ts`).

## Storage

| Data                                | Where                                      |
| ----------------------------------- | ------------------------------------------ |
| Auth token, refresh token           | `secureStorage` (Keychain / Keystore)      |
| User settings, last-selected filter | `AsyncStorage` (read with `safeJsonParse`) |
| Large or relational cache           | SQLite / MMKV, only when needed            |

## Config

`config/env.ts` reads `process.env.EXPO_PUBLIC_API_URL` once and throws a clear error at startup if it is missing. Other files import `env`.

## Where shared things live

- Used by 2+ features → `components/UI/` (visual) or `utils/AllUtilities.ts` (pure function) or `hooks/` (stateful).
- Used by one feature → stays in that feature's folder.
