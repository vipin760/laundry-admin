import React from 'react';
import type { OrderStatus } from '../../api/ordersApi';
import { STATUS_LABELS } from '../../api/ordersApi';

const STATUS_STYLE: Record<OrderStatus, string> = {
  ORDER_PLACED:     'bg-blue-50  text-blue-700  border-blue-200',
  PICKUP_ASSIGNED:  'bg-violet-50 text-violet-700 border-violet-200',
  ITEMIZED:         'bg-amber-50 text-amber-700  border-amber-200',
  PROCESSING:       'bg-cyan-50  text-cyan-700   border-cyan-200',
  OUT_FOR_DELIVERY: 'bg-orange-50 text-orange-700 border-orange-200',
  READY_FOR_PICKUP: 'bg-orange-50 text-orange-700 border-orange-200',
  COMPLETED:        'bg-green-50 text-green-700  border-green-200',
  CANCELLED:        'bg-red-50   text-red-600    border-red-200',
};

export const OrderStatusBadge: React.FC<{ status: OrderStatus }> = ({ status }) => (
  <span className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-bold border ${STATUS_STYLE[status] ?? ''}`}>
    {STATUS_LABELS[status] ?? status}
  </span>
);
