import { apiClient } from '../../services/apiClient';
import { normalizeOrder, normalizeOrders } from './orderHelper';
import { IOrder, IOrderForm, TOrderStatus } from './OrderType';

// No try/catch in this file. apiClient throws ApiError, the hook action catches it.

export const fetchOrders = async (status?: TOrderStatus): Promise<IOrder[]> => {
  const response = await apiClient.get('/orders', { params: { status } });

  return normalizeOrders(response.data);
};

export const saveOrder = async (orderForm: IOrderForm): Promise<IOrder> => {
  const response = await apiClient.post('/orders', orderForm);

  return normalizeOrder(response.data);
};

export const deleteOrder = async (orderId: string): Promise<void> => {
  await apiClient.delete(`/orders/${orderId}`);
};
