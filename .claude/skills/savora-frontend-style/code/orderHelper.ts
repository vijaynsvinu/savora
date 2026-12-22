import {
  IOrder,
  IOrderForm,
  IOrderLine,
  ORDER_STATUS_LABELS,
  TOrderStatus,
} from './OrderType';

export interface IValidationResult {
  isValid: boolean;
  error?: string;
}

// ---- The door: raw API data becomes a clean IOrder, and nothing inside checks it again ----

const normalizeOrderLine = (rawLine: any): IOrderLine => {
  return {
    productId: String(rawLine?.productId || ''),
    unitPrice: Number(rawLine?.unitPrice) || 0,
    quantity: Number(rawLine?.quantity) || 0,
    discountPercent: Number(rawLine?.discountPercent) || 0,
  };
};

export const normalizeOrder = (rawOrder: any): IOrder => {
  const rawLines = Array.isArray(rawOrder?.lines) ? rawOrder.lines : [];
  const isKnownStatus = rawOrder?.status in ORDER_STATUS_LABELS;

  return {
    id: String(rawOrder?.id || ''),
    customerName: rawOrder?.customerName || '',
    status: isKnownStatus ? rawOrder.status : 'draft',
    lines: rawLines.map(normalizeOrderLine),
  };
};

export const normalizeOrders = (rawOrders: any): IOrder[] => {
  if (!Array.isArray(rawOrders)) return [];

  return rawOrders.map(normalizeOrder);
};

// ---- Pure logic: typed input, so no defensive checks ----

const calculateLineTotal = (line: IOrderLine): number => {
  const discountMultiplier = 1 - line.discountPercent / 100;

  return line.unitPrice * line.quantity * discountMultiplier;
};

export const calculateOrderTotal = (
  order: IOrder,
  taxPercent: number,
): number => {
  if (!order.lines.length) return 0;

  let subtotal = 0;

  for (const line of order.lines) {
    subtotal += calculateLineTotal(line);
  }

  // Tax is added once on the subtotal, not per line, so rounding stays correct
  return Math.round(subtotal * (1 + taxPercent / 100) * 100) / 100;
};

export const getOrdersWithStatus = (
  orders: IOrder[],
  status: TOrderStatus | 'all',
): IOrder[] => {
  if (status === 'all') return orders;

  return orders.filter((order) => order.status === status);
};

export const validateOrderForm = (form: IOrderForm): IValidationResult => {
  if (!form.customerName.trim()) {
    return {
      isValid: false,
      error: 'Please enter the customer name.',
    };
  }

  if (!form.lines.length) {
    return {
      isValid: false,
      error: 'Please add at least one line.',
    };
  }

  return { isValid: true };
};
