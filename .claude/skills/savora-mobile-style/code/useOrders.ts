import * as React from 'react';
import { Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getOrdersWithStatus } from './orderHelper';
import { deleteOrder, fetchOrdersPage } from './orderService';
import { IOrder, TOrderStatus } from './OrderType';

// Same shape as the web hook. Differences: Alert instead of toast, useFocusEffect instead of
// useEffect (reload when the screen comes back), pull to refresh and cursor paging.

const useOrders = () => {
  const [orders, setOrders] = React.useState<IOrder[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [selectedStatus, setSelectedStatus] = React.useState<
    TOrderStatus | 'all'
  >('all');
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = React.useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = React.useState<boolean>(false);
  const [loadError, setLoadError] = React.useState<string>('');

  const visibleOrders = React.useMemo(
    () => getOrdersWithStatus(orders, selectedStatus),
    [orders, selectedStatus],
  );

  const loadFirstPage = React.useCallback(async (isCurrent: () => boolean) => {
    try {
      setLoadError('');

      const page = await fetchOrdersPage();

      if (!isCurrent()) return;

      setOrders(page.orders);
      setNextCursor(page.nextCursor);
    } catch (error: any) {
      if (isCurrent()) setLoadError(error.message);
    } finally {
      if (isCurrent()) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  // Runs each time the screen gains focus. `isCurrent` turns false when focus is lost
  useFocusEffect(
    React.useCallback(() => {
      let isScreenFocused = true;

      loadFirstPage(() => isScreenFocused);

      return () => {
        isScreenFocused = false;
      };
    }, [loadFirstPage]),
  );

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadFirstPage(() => true);
  };

  const handleLoadMore = async () => {
    if (isLoadingMore || !nextCursor) return;

    try {
      setIsLoadingMore(true);

      const page = await fetchOrdersPage(nextCursor);

      setOrders((previous) => [...previous, ...page.orders]);
      setNextCursor(page.nextCursor);
    } catch (error: any) {
      Alert.alert("Couldn't load more orders", error.message);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleDeleteOrder = (orderId: string) => {
    Alert.alert('Delete order', 'Are you sure you want to delete this order?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteOrder(orderId);

            setOrders((previous) =>
              previous.filter((order) => order.id !== orderId),
            );
          } catch (error: any) {
            Alert.alert("Couldn't delete the order", error.message);
          }
        },
      },
    ]);
  };

  return {
    visibleOrders,
    selectedStatus,
    isLoading,
    isRefreshing,
    isLoadingMore,
    loadError,
    setSelectedStatus,
    handleRefresh,
    handleLoadMore,
    handleDeleteOrder,
  };
};

export default useOrders;
