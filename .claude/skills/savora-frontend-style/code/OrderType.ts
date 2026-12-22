export type TOrderStatus = 'draft' | 'placed' | 'shipped' | 'cancelled';

export const ORDER_STATUS_LABELS: Record<TOrderStatus, string> = {
  draft: 'Draft',
  placed: 'Placed',
  shipped: 'Shipped',
  cancelled: 'Cancelled',
};

export interface IOrderLine {
  productId: string;
  unitPrice: number;
  quantity: number;
  discountPercent: number;
}

export interface IOrder {
  id: string;
  customerName: string;
  status: TOrderStatus;
  lines: IOrderLine[];
}

export interface IOrderForm {
  customerName: string;
  lines: IOrderLine[];
}
