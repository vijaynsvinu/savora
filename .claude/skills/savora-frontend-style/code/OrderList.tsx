import * as React from 'react';
import useOrders from './useOrders';
import { IOrder, ORDER_STATUS_LABELS } from './OrderType';

// Small view-only pieces live in the same file, above the main export

interface IOrderRowProps {
  order: IOrder;
  onDelete: (orderId: string) => void;
}

const OrderRow = ({ order, onDelete }: IOrderRowProps) => {
  return (
    <li className="OrderRow">
      <span className="OrderRowCustomer">{order.customerName}</span>
      <span className="OrderStatusPill">
        {ORDER_STATUS_LABELS[order.status]}
      </span>
      <button className="OrderRowDelete" onClick={() => onDelete(order.id)}>
        Delete
      </button>
    </li>
  );
};

const OrderList = () => {
  const {
    visibleOrders,
    isLoading,
    loadError,
    handleRetryLoad,
    handleDeleteOrder,
  } = useOrders();

  const hasOrders = visibleOrders.length > 0;

  // Loading, error and empty are all shown, so a failed request never looks like "no data"
  if (isLoading)
    return <div className="OrderListMessage">Loading orders...</div>;

  if (loadError) {
    return (
      <div className="OrderListMessage">
        {loadError}
        <button onClick={handleRetryLoad}>Retry</button>
      </div>
    );
  }

  return (
    <>
      <div className="OrderListContainer">
        {!hasOrders && <div className="OrderListMessage">No orders yet.</div>}

        {hasOrders && (
          <ul className="OrderListItems">
            {visibleOrders.map((order) => (
              <OrderRow
                key={order.id}
                order={order}
                onDelete={handleDeleteOrder}
              />
            ))}
          </ul>
        )}
      </div>
    </>
  );
};

export default OrderList;
