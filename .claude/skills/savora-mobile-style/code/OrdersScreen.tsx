import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ITheme, useThemedStyles } from '../../theme/theme';
import useOrders from './useOrders';
import { IOrder, ORDER_STATUS_LABELS } from './OrderType';

// Local components: small view-only pieces used only by this screen

interface IOrderRowProps {
  order: IOrder;
  onDelete: (orderId: string) => void;
}

const OrderRow = React.memo(({ order, onDelete }: IOrderRowProps) => {
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.orderRow}>
      <View style={styles.orderRowText}>
        <Text style={styles.orderRowTitle}>{order.customerName}</Text>
        <Text style={styles.orderRowStatus}>
          {ORDER_STATUS_LABELS[order.status]}
        </Text>
      </View>

      <Pressable
        onPress={() => onDelete(order.id)}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Delete order"
      >
        <Text style={styles.deleteText}>Delete</Text>
      </Pressable>
    </View>
  );
});

const OrdersScreen = () => {
  const styles = useThemedStyles(createStyles);

  const {
    visibleOrders,
    isLoading,
    isRefreshing,
    isLoadingMore,
    loadError,
    handleRefresh,
    handleLoadMore,
    handleDeleteOrder,
  } = useOrders();

  // Loading, error and empty are each shown, so a failed request never looks like "no data"
  if (isLoading) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator />
      </SafeAreaView>
    );
  }

  if (loadError) {
    return (
      <SafeAreaView style={styles.centered}>
        <Text style={styles.messageText}>{loadError}</Text>
        <Pressable onPress={handleRefresh} accessibilityRole="button">
          <Text style={styles.retryText}>Retry</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FlatList
        data={visibleOrders}
        keyExtractor={(order) => order.id}
        renderItem={({ item }) => (
          <OrderRow order={item} onDelete={handleDeleteOrder} />
        )}
        ListEmptyComponent={
          <Text style={styles.messageText}>No orders yet.</Text>
        }
        ListFooterComponent={isLoadingMore ? <ActivityIndicator /> : null}
        refreshing={isRefreshing}
        onRefresh={handleRefresh}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.5}
      />
    </SafeAreaView>
  );
};

const createStyles = (theme: ITheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    centered: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.background,
    },
    orderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginHorizontal: theme.spacing.md,
      marginVertical: theme.spacing.xs,
      padding: theme.spacing.md,
      borderRadius: theme.radius.card,
      backgroundColor: theme.colors.surface,
    },
    orderRowText: {
      flex: 1,
    },
    orderRowTitle: {
      color: theme.colors.text,
      fontWeight: '600',
    },
    orderRowStatus: {
      color: theme.colors.mutedText,
    },
    deleteText: {
      color: theme.colors.danger,
    },
    messageText: {
      color: theme.colors.mutedText,
      textAlign: 'center',
      padding: theme.spacing.md,
    },
    retryText: {
      color: theme.colors.primary,
    },
  });

export default OrdersScreen;
