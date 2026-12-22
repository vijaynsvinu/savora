import * as React from 'react';
import useOrders from './useOrders';

// Large features only. Small features call the hook and pass props.

type TOrdersContext = ReturnType<typeof useOrders>;

const OrdersContext = React.createContext<TOrdersContext | null>(null);

interface IOrdersProviderProps {
  children: React.ReactNode;
}

export const OrdersProvider = ({ children }: IOrdersProviderProps) => {
  const orders = useOrders();

  return (
    <OrdersContext.Provider value={orders}>{children}</OrdersContext.Provider>
  );
};

export const useOrdersContext = (): TOrdersContext => {
  const context = React.useContext(OrdersContext);

  if (!context) {
    throw new Error('useOrdersContext must be used inside OrdersProvider');
  }

  return context;
};
