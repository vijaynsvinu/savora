import { apiClient } from '../../services/apiClient';
import { normalizeOrders } from './orderHelper';
import { IOrder } from './OrderType';

// The one addition to the frontend's orderService.ts: a paged fetch for FlatList.
// The API (savora-api-style) answers { items, nextCursor }.

export interface IOrdersPage {
  orders: IOrder[];
  nextCursor: string | null;
}

export const fetchOrdersPage = async (
  cursor?: string,
): Promise<IOrdersPage> => {
  const response = await apiClient.get('/orders', {
    params: { cursor, limit: 20 },
  });

  return {
    orders: normalizeOrders(response.data?.items),
    nextCursor: response.data?.nextCursor || null,
  };
};
