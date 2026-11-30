import React from 'react';
import { Link } from 'react-router-dom';
import type { DashboardSummary, OrderTally } from '../../api/dashboardApi';

type Today = NonNullable<DashboardSummary['today']>;

const rupees = (amount: number) => '₹' + amount.toLocaleString('en-IN', { maximumFractionDigits: 0 });

const ROWS: { key: 'received' | 'completed' | 'pending' | 'cancelled'; label: string; bar: string }[] = [
  { key: 'received', label: 'Received', bar: 'bg-blue-500' },
  { key: 'completed', label: 'Completed', bar: 'bg-emerald-500' },
  { key: 'pending', label: 'Pending', bar: 'bg-amber-500' },
  { key: 'cancelled', label: 'Cancelled', bar: 'bg-red-500' },
];

const Headline: React.FC<{ label: string; tally: OrderTally; tone: string }> = ({ label, tally, tone }) => (
  <div className={`min-w-0 flex-1 rounded-xl px-3 py-2 ${tone}`}>
    <p className="text-[10px] sm:text-xs font-semibold text-slate-500">{label}</p>
    <p className="text-lg sm:text-xl font-black leading-tight tabular-nums wrap-anywhere text-slate-900 dark:text-white">
      {rupees(tally.amount)}
    </p>
  </div>
);

/** Today's orders and money at a glance: two totals and a bar per order outcome. */
export const TodaySales: React.FC<{ today: Today; surface: string }> = ({ today, surface }) => {
  const longest = Math.max(1, ...ROWS.map((row) => today[row.key].count));

  return (
    <section aria-labelledby="today-sales" className={`${surface} !p-4`}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="today-sales" className="text-base font-bold text-slate-900 dark:text-white">
          Today’s Sales
          <span className="ml-2 text-xs font-semibold text-slate-400">
            {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })}
          </span>
        </h2>
        <Link to="/orders" className="text-xs font-bold text-brand hover:underline">View orders</Link>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="flex gap-2 md:w-40 md:shrink-0 md:flex-col">
          <Headline label="Order value received" tally={today.received} tone="bg-blue-50 dark:bg-blue-500/10" />
          <Headline label="Payment collected" tally={today.collected} tone="bg-emerald-50 dark:bg-emerald-500/10" />
        </div>

        <ul className="min-w-0 flex-1 space-y-2">
          {ROWS.map(({ key, label, bar }) => {
            const { count, amount } = today[key];
            return (
              <li key={key} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-2 text-xs">
                <span className="font-bold text-slate-600 dark:text-slate-400">{label}</span>
                <span aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-white/5">
                  <span
                    className={`block h-full rounded-full transition-[width] duration-500 ${bar}`}
                    style={{ width: count > 0 ? `${Math.max(4, (count / longest) * 100)}%` : 0 }}
                  />
                </span>
                <span className="min-w-24 text-right font-black tabular-nums whitespace-nowrap text-slate-900 dark:text-white">
                  {count} <span className="font-bold text-slate-400">· {rupees(amount)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <p className="mt-2 text-[10px] text-slate-400">
        Completed and collected include earlier orders. Unbilled orders use the checkout estimate.
      </p>
    </section>
  );
};
