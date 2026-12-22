# React Native Rules With Examples

## 1. FlatList screen

```tsx
const OrderRow = React.memo(({ order, onPress }: IOrderRowProps) => {
  const styles = useThemedStyles(createStyles);

  return (
    <Pressable style={styles.orderRow} onPress={() => onPress(order.id)}>
      <Text style={styles.orderRowTitle}>{order.customerName}</Text>
    </Pressable>
  );
});

<FlatList
  data={visibleOrders}
  keyExtractor={(order) => order.id}
  renderItem={({ item }) => <OrderRow order={item} onPress={handleOpenOrder} />}
  ListEmptyComponent={<EmptyState message="No orders yet." />}
  refreshing={isRefreshing}
  onRefresh={handleRefresh}
  onEndReached={handleLoadMore}
  onEndReachedThreshold={0.5}
/>;
```

- `handleOpenOrder` comes from the hook and is stable (`useCallback`) so `React.memo` on the row works.
- Use `ListHeaderComponent` for filters, not a `ScrollView` wrapped around the list (nested scrollables break virtualization).
- Paging: the hook keeps `nextCursor`. `handleLoadMore` returns early if `isLoadingMore` or `!nextCursor`.

## 2. Safe areas and keyboard

```tsx
import { SafeAreaView } from 'react-native-safe-area-context';

<SafeAreaView style={styles.container} edges={['top', 'bottom']}>
  <KeyboardAvoidingView
    style={styles.flex}
    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
  >
    <ScrollView keyboardShouldPersistTaps="handled">...form...</ScrollView>
  </KeyboardAvoidingView>
</SafeAreaView>;
```

- Use `SafeAreaView` from `react-native-safe-area-context`, not the one from `react-native` (iOS only).
- `keyboardShouldPersistTaps="handled"` so a button tap works while the keyboard is open.

## 3. Platform differences

- Small differences: `Platform.select({ ios: ..., android: ... })` inside the style file.
- Different behaviour: `Platform.OS === "android"` in the **hook**, with a comment saying why.
- Android hardware back button: use `useFocusEffect` + `BackHandler` when a screen must confirm before leaving.
- Shadows: iOS `shadow*` props, Android `elevation`. Put both in one `cardShadow` style.

## 4. Text, images, touch

- All text is inside `<Text>`. A string outside `<Text>` crashes the app on Android.
- `Pressable` for custom touchables. Give `accessibilityRole` and `accessibilityLabel` to icon-only buttons.
- Remote `<Image>` always has `width` and `height` (or aspect ratio), or it renders at 0 size.
- Dates and numbers are displayed with `Intl`/the app's formatter, stored as ISO strings.

## 5. Performance

- `React.memo` list rows, stable callbacks with `useCallback` **for props passed to memoized children only**.
- Avoid `useCallback`/`useMemo` everywhere else: it adds noise. Measure first.
- Animations use `react-native-reanimated` or `Animated` with `useNativeDriver: true`.
- Don't do heavy work (JSON of a big list, sorting thousands of rows) on every render. `useMemo` it.
- Keep the JS thread free: no long loops in event handlers, use `InteractionManager.runAfterInteractions` for post-navigation work.

## 6. Permissions

```ts
const handleTakePhoto = async () => {
    const permission = await requestCameraPermission();   // from a Helper, returns { isGranted, canAskAgain }

    if (!permission.isGranted) {
        showPermissionDeniedMessage(permission.canAskAgain);   // "Open settings" button -> Linking.openSettings()
        return;
    }

    ...
};
```

Denied is a normal path with its own message. It is not thrown and not logged as an error.

## 7. App state and network

- `useAppState` hook for "app came to foreground" refreshes. `useNetworkStatus` (NetInfo) for an offline banner.
- On reconnect, reload the current screen's data. Don't queue writes silently without telling the user.

## 8. Testing

- Jest + `@testing-library/react-native`.
- Test Helpers (pure) and hooks (`renderHook`) first. Screen tests only for the main flow per feature.
- Mock `apiClient` (not `fetch`) in hook tests, as with the Service layer in the API skill.
