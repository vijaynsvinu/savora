import * as React from 'react';
import { showError, showSuccess, confirmAction } from '../../utils/notify'; // the app's toast and confirm
import { getOrdersWithStatus, validateOrderForm } from './orderHelper';
import { deleteOrder, fetchOrders, saveOrder } from './orderService';
import { IOrder, IOrderForm, TOrderStatus } from './OrderType';

const EMPTY_ORDER_FORM: IOrderForm = {
  customerName: '',
  lines: [],
};

const useOrders = () => {
  // state
  const [orders, setOrders] = React.useState<IOrder[]>([]);
  const [orderForm, setOrderForm] =
    React.useState<IOrderForm>(EMPTY_ORDER_FORM);
  const [selectedStatus, setSelectedStatus] = React.useState<
    TOrderStatus | 'all'
  >('all');
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [loadError, setLoadError] = React.useState<string>('');
  const [reloadCounter, setReloadCounter] = React.useState<number>(0);

  // memoized values
  const visibleOrders = React.useMemo(
    () => getOrdersWithStatus(orders, selectedStatus),
    [orders, selectedStatus],
  );

  // loader: catches inside, ignores a response that arrives after the screen moved on
  React.useEffect(() => {
    let isCurrent = true;

    const loadOrders = async () => {
      try {
        setIsLoading(true);
        setLoadError('');

        const loadedOrders = await fetchOrders();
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
  }, [reloadCounter]);

  // handlers
  const handleRetryLoad = () => {
    setReloadCounter((previous) => previous + 1);
  };

  const handleSaveOrder = async () => {
    const validation = validateOrderForm(orderForm);

    if (!validation.isValid) {
      showError(validation.error);
      return;
    }

    try {
      setIsSaving(true);

      const savedOrder = await saveOrder(orderForm);

      setOrders((previous) => [savedOrder, ...previous]);
      setOrderForm(EMPTY_ORDER_FORM);
      showSuccess('Order saved.');
    } catch (error: any) {
      showError(error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    const isConfirmed = await confirmAction(
      'Are you sure you want to delete this order?',
    );
    if (!isConfirmed) return;

    try {
      await deleteOrder(orderId);

      setOrders((previous) => previous.filter((order) => order.id !== orderId));
    } catch (error: any) {
      showError(error.message);
    }
  };

  return {
    visibleOrders,
    orderForm,
    selectedStatus,
    isLoading,
    isSaving,
    loadError,
    setOrderForm,
    setSelectedStatus,
    handleRetryLoad,
    handleSaveOrder,
    handleDeleteOrder,
  };
};

export default useOrders;
