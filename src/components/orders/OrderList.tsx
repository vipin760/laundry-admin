import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Phone, Printer } from 'lucide-react';
import type { Order, SortDir, SortField } from '../../api/ordersApi';
import { pickupTypeLabel } from '../../api/ordersApi';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { SlaCountdown } from '../SlaCountdown';
import { OrderStatusBadge } from './OrderStatusBadge';

interface SortProps {
  sortField: SortField | undefined;
  sortDir: SortDir;
  onSort: (field: SortField) => void;
}

interface OrderListProps extends SortProps {
  orders: Order[];
  onOpen: (order: Order) => void;
  onPrint: (order: Order) => void;
}

interface OrderActions {
  order: Order;
  onOpen: (order: Order) => void;
  onPrint: (order: Order) => void;
}

// ── Formatting shared by both layouts ───────────────────────────────────────

const dateTime = (value: string) =>
  new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Small tag for orders this admin has not opened yet. */
const NewTag: React.FC<{ order: Order }> = ({ order }) =>
  order.isNew ? (
    <span className="ml-1.5 inline-flex shrink-0 items-center rounded-full bg-red-500 px-1.5 py-px align-middle font-sans text-[9px] font-black uppercase leading-[14px] tracking-wide text-white">
      New
    </span>
  ) : null;

const orderNumber = (order: Order) => `#${order.orderNumber ?? order._id.slice(-6).toUpperCase()}`;

const itemNames = (order: Order) => order.items.map((i) => i.serviceName ?? i.name).join(', ') || '—';

const pickupText = (order: Order) => {
  if (!order.pickupDate) return '—';
  const day = new Date(order.pickupDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return order.pickupTime ? `${day}, ${order.pickupTime}` : day;
};

const PILL = 'inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-black border';

const TypeBadges: React.FC<{ order: Order }> = ({ order }) => {
  const categories = new Set(order.items.map((i) => i.category ?? 'instant'));
  return (
    <div className="flex flex-wrap gap-1">
      {categories.has('instant') && <span className={`${PILL} bg-amber-50 text-amber-700 border-amber-200`}>⚡ Instant</span>}
      {categories.has('scheduled') && <span className={`${PILL} bg-blue-50 text-blue-700 border-blue-200`}>🕐 Scheduled</span>}
    </div>
  );
};

const PaymentPill: React.FC<{ order: Order }> = ({ order }) => {
  if (order.paymentStatus === 'COMPLETED') {
    return (
      <span className={`${PILL} bg-green-50 text-green-700 border-green-200`}>
        ✓ Paid{order.paymentMethod ? ` · ${order.paymentMethod}` : ''}
      </span>
    );
  }
  if (order.paymentQrStatus === 'QR_GENERATED') {
    return <span className={`${PILL} bg-amber-50 text-amber-700 border-amber-200`}>⏳ Awaiting (QR)</span>;
  }
  return (
    <span className={`${PILL} bg-red-50 text-red-600 border-red-200`}>
      {order.paymentQrStatus === 'EXPIRED' ? 'QR expired' : 'Unpaid'}
    </span>
  );
};

const Amount: React.FC<{ order: Order }> = ({ order }) => {
  if (!order.billAmount) return <span className="text-xs italic font-medium text-slate-400">Bill pending</span>;
  const discount = order.firstOrderDiscountAmount;
  return (
    <div className="space-y-1">
      <div className="flex items-baseline gap-1.5">
        <span className="text-base font-black tabular-nums text-green-700 dark:text-green-400">
          ₹{order.billAmount.toLocaleString('en-IN')}
        </span>
        {!!discount && order.originalBillAmount != null && (
          <span className="text-[10px] text-slate-400 line-through">₹{order.originalBillAmount.toLocaleString('en-IN')}</span>
        )}
      </div>
      {!!discount && (
        <span className={`${PILL} bg-pink-50 text-pink-700 border-pink-200`}>🎁 First order −₹{discount}</span>
      )}
    </div>
  );
};

const PrintButton: React.FC<Pick<OrderActions, 'order' | 'onPrint'>> = ({ order, onPrint }) => (
  <button
    type="button"
    onClick={(e) => { e.stopPropagation(); onPrint(order); }}
    title="Print / download order"
    aria-label={`Print order ${orderNumber(order)}`}
    className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors"
  >
    <Printer size={16} />
  </button>
);

// ── Card: phones, tablets and small laptops ─────────────────────────────────

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="min-w-0">
    <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
    <dd className="mt-0.5 text-sm text-slate-700 dark:text-slate-200 break-words">{children}</dd>
  </div>
);

const OrderCard: React.FC<OrderActions> = ({ order, onOpen, onPrint }) => (
  <li
    onClick={() => onOpen(order)}
    className="flex flex-col rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1A1A1A] shadow-sm cursor-pointer hover:border-blue-300 hover:shadow-md transition-all"
  >
    <div className="flex items-start justify-between gap-3 px-4 pt-3 pb-2">
      <div className="min-w-0">
        <p className="font-mono text-sm font-bold text-slate-900 dark:text-white">
          {orderNumber(order)}
          <NewTag order={order} />
        </p>
        <p className="text-[11px] text-slate-400">{dateTime(order.createdAt)}</p>
      </div>
      <OrderStatusBadge status={order.status} />
    </div>

    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 border-t border-slate-100 dark:border-white/5">
      <div className="min-w-0 flex-1 basis-36">
        <p className="text-sm font-bold text-slate-900 dark:text-white break-words">{order.customerName || 'Unknown'}</p>
        <p className="text-xs text-slate-500">{pickupTypeLabel(order.pickupType)}</p>
      </div>
      {order.customerPhone && (
        <a
          href={`tel:${order.customerPhone}`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
        >
          <Phone size={12} />
          {order.customerPhone}
        </a>
      )}
    </div>

    <dl className="grid grid-cols-2 gap-x-3 gap-y-3 px-4 py-3 border-t border-slate-100 dark:border-white/5">
      <Field label="Items">
        <p>{itemNames(order)}</p>
        <div className="mt-1"><TypeBadges order={order} /></div>
      </Field>
      <Field label="Pickup">{pickupText(order)}</Field>
      <Field label="Amount"><Amount order={order} /></Field>
      <Field label="Payment"><PaymentPill order={order} /></Field>
    </dl>

    {order.slaDeadline && (
      <div className="px-4 py-2 border-t border-slate-100 dark:border-white/5">
        <SlaCountdown order={order} compact />
      </div>
    )}

    <div className="mt-auto flex items-center justify-between gap-2 px-4 py-2 border-t border-slate-100 dark:border-white/5">
      <span className="text-[11px] text-slate-400">Updated {dateTime(order.updatedAt)}</span>
      <div className="flex items-center gap-1">
        <PrintButton order={order} onPrint={onPrint} />
        <button type="button" className="inline-flex items-center gap-0.5 rounded-lg bg-blue-50 dark:bg-blue-500/10 px-3 py-1.5 text-xs font-bold text-blue-700 dark:text-blue-300">
          Details <ChevronRight size={14} />
        </button>
      </div>
    </div>
  </li>
);

const SortIcon: React.FC<{ active: boolean; dir: SortDir }> = ({ active, dir }) => {
  if (!active) return <ArrowUpDown size={12} className="opacity-40" />;
  return dir === 'asc' ? <ArrowUp size={12} className="text-blue-500" /> : <ArrowDown size={12} className="text-blue-500" />;
};

const SORTABLE: { field: SortField; label: string }[] = [
  { field: 'billAmount', label: 'Amount' },
  { field: 'updatedAt', label: 'Updated' },
];

const OrderCards: React.FC<OrderListProps> = ({ orders, sortField, sortDir, onSort, onOpen, onPrint }) => (
  <div className="bg-slate-50 dark:bg-transparent p-2 sm:p-3">
    <div className="flex items-center gap-2 pb-2">
      <span className="text-xs font-semibold text-slate-400">Sort by</span>
      {SORTABLE.map(({ field, label }) => (
        <button
          key={field}
          type="button"
          onClick={() => onSort(field)}
          aria-pressed={sortField === field}
          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold ${
            sortField === field
              ? 'border-blue-200 bg-blue-50 text-blue-700'
              : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-500'
          }`}
        >
          {label} <SortIcon active={sortField === field} dir={sortDir} />
        </button>
      ))}
    </div>
    <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-3">
      {orders.map((order) => (
        <OrderCard key={order._id} order={order} onOpen={onOpen} onPrint={onPrint} />
      ))}
    </ul>
  </div>
);

// ── Table: wide screens ─────────────────────────────────────────────────────

const TH = 'px-2.5 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap';
const TD = 'px-2.5 py-3 align-top';

const SortHeader: React.FC<SortProps & { field: SortField; label: string }> = ({ field, label, sortField, sortDir, onSort }) => (
  <th className={TH} aria-sort={sortField === field ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}>
    <button type="button" onClick={() => onSort(field)} className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-600">
      {label} <SortIcon active={sortField === field} dir={sortDir} />
    </button>
  </th>
);

const OrderTable: React.FC<OrderListProps> = ({ orders, onOpen, onPrint, ...sort }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm">
      <thead className="bg-slate-50/70 dark:bg-white/[0.02]">
        <tr className="border-b border-slate-100 dark:border-white/5">
          <th className={`${TH} pl-4`}>Order</th>
          <th className={TH}>Customer</th>
          <th className={TH}>Items</th>
          <th className={TH}>Pickup &amp; SLA</th>
          <SortHeader {...sort} field="billAmount" label="Amount" />
          <SortHeader {...sort} field="updatedAt" label="Status" />
          <th className={`${TH} pr-3`}><span className="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 dark:divide-white/5">
        {orders.map((order) => (
          <tr key={order._id} onClick={() => onOpen(order)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors">
            <td className={`${TD} pl-4 whitespace-nowrap`}>
              <p className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                {orderNumber(order)}
                <NewTag order={order} />
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">{dateTime(order.createdAt)}</p>
            </td>
            <td className={`${TD} min-w-32 max-w-52`}>
              <p className="font-semibold text-slate-900 dark:text-white break-words">{order.customerName || 'Unknown'}</p>
              <p className="mt-0.5 text-xs text-slate-500 whitespace-nowrap">{order.customerPhone ?? '—'}</p>
              <p className="text-[11px] text-slate-400">{pickupTypeLabel(order.pickupType)}</p>
            </td>
            <td className={`${TD} min-w-28 max-w-52`}>
              <p className="break-words text-slate-700 dark:text-slate-300">{itemNames(order)}</p>
              <div className="mt-1"><TypeBadges order={order} /></div>
            </td>
            <td className={`${TD} max-w-56`}>
              <p className="mb-1 text-xs font-semibold text-slate-700 dark:text-slate-300">{pickupText(order)}</p>
              <SlaCountdown order={order} compact />
            </td>
            <td className={`${TD} whitespace-nowrap`}>
              <Amount order={order} />
              <div className="mt-1"><PaymentPill order={order} /></div>
            </td>
            <td className={`${TD} whitespace-nowrap`}>
              <OrderStatusBadge status={order.status} />
              <p className="mt-1 text-[11px] text-slate-400">{dateTime(order.updatedAt)}</p>
            </td>
            <td className={`${TD} pr-3`}>
              <div className="flex flex-col items-center gap-1">
                <PrintButton order={order} onPrint={onPrint} />
                <button type="button" aria-label={`Details for order ${orderNumber(order)}`} title="Details" className="p-2 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10">
                  <ChevronRight size={16} />
                </button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

// ── Layout switch ───────────────────────────────────────────────────────────

/** Below this width (sidebar included) the table columns no longer fit comfortably. */
const WIDE = '(min-width: 1360px)';

export const OrderList: React.FC<OrderListProps> = (props) => {
  const wide = useMediaQuery(WIDE);
  return wide ? <OrderTable {...props} /> : <OrderCards {...props} />;
};
