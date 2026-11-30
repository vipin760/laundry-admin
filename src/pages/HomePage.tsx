import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminLayout } from '../layouts/AdminLayout';
import { TodaySales } from '../components/dashboard/TodaySales';
import {
  Users,
  UserPlus,
  PackageOpen,
  IndianRupee,
  WashingMachine,
  ClipboardList,
  ShoppingBag,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { dashboardApi } from '../api/dashboardApi';
import type { DashboardSummary } from '../api/dashboardApi';
import { STATUS_LABELS } from '../api/ordersApi';
import type { OrderStatus } from '../api/ordersApi';

// Donut / legend colours per order status
const STATUS_COLORS: Record<OrderStatus, { hex: string; bg: string }> = {
  ORDER_PLACED:     { hex: '#3b82f6', bg: 'bg-blue-500' },
  PICKUP_ASSIGNED:  { hex: '#8b5cf6', bg: 'bg-violet-500' },
  ITEMIZED:         { hex: '#06b6d4', bg: 'bg-cyan-500' },
  PROCESSING:       { hex: '#f59e0b', bg: 'bg-amber-500' },
  OUT_FOR_DELIVERY: { hex: '#6366f1', bg: 'bg-indigo-500' },
  READY_FOR_PICKUP: { hex: '#6366f1', bg: 'bg-indigo-500' },
  COMPLETED:        { hex: '#10b981', bg: 'bg-emerald-500' },
  CANCELLED:        { hex: '#ef4444', bg: 'bg-red-500' },
};

// One spacing step everywhere on this page: 4px on small screens, 8px from `sm`.
const GAP = 'gap-1 sm:gap-2';

// Raised card finish: soft border, layered shadow and a faint top-to-bottom tint.
const SURFACE =
  'premium-card rounded-2xl border-slate-200/70 dark:border-white/10 bg-linear-to-b from-white to-slate-50/80 ' +
  'dark:from-[#1C1C1C] dark:to-[#161616] shadow-[0_1px_2px_rgba(15,23,42,0.05),0_8px_24px_-16px_rgba(15,23,42,0.18)]';

// Six across only when each card is wide enough to keep its label and value on
// one line; narrower screens get two rows of three.
const STATS_GRID = `grid grid-cols-3 min-[102.5rem]:grid-cols-6 ${GAP}`;

/**
 * Figures are never cut off: the text shrinks as a value gets longer (a digit is
 * about 0.65em wide) and, below a readable minimum, wraps onto a second line.
 */
const fitFontSize = (value: string) =>
  `clamp(11px, ${(100 / (value.length * 0.65)).toFixed(2)}cqi, var(--value-max))`;

/** Shown until the first figures arrive, so the layout is visible immediately. */
const DashboardSkeleton: React.FC = () => (
  <div role="status" aria-label="Loading dashboard" className={`flex-1 flex flex-col animate-pulse ${GAP}`}>
    <div className={STATS_GRID}>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className={`${SURFACE} !p-3 sm:!p-3.5 h-[104px] sm:h-[70px]`}>
          <div className="h-full rounded-lg bg-slate-100 dark:bg-white/5" />
        </div>
      ))}
    </div>
    <div className={`flex-1 grid grid-cols-1 lg:grid-cols-3 ${GAP}`}>
      <div className={`lg:col-span-2 min-h-[450px] ${SURFACE}`} />
      <div className={`min-h-[450px] ${SURFACE}`} />
    </div>
  </div>
);

/** 'YYYY-MM' → 'Jan' */
const monthLabel = (month: string) => {
  const [year, m] = month.split('-').map(Number);
  return new Date(year, m - 1, 1).toLocaleString('en', { month: 'short' });
};

export const HomePage: React.FC = () => {
  const navigate = useNavigate();

  const [summary, setSummary] = useState<DashboardSummary | null>(dashboardApi.getCachedSummary);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    dashboardApi.getSummary()
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load dashboard data');
      });
    return () => { cancelled = true; };
  }, [attempt]);

  const retry = () => {
    setError(null);
    setAttempt((n) => n + 1);
  };

  // Customer growth — new customers per month, last 12 months
  const growth = useMemo(() => {
    const months = (summary?.customers.growth ?? []).map((m) => ({
      label: monthLabel(m.month),
      count: m.count,
    }));
    const max = Math.max(1, ...months.map((m) => m.count));
    return { months, max };
  }, [summary]);

  // Orders by status — donut segments + legend
  const byStatus = useMemo(() => {
    const counts = new Map<OrderStatus, number>(
      (summary?.orders.byStatus ?? []).map((s) => [s.status, s.count]),
    );
    const total = summary?.orders.total ?? 0;
    const entries = (Object.keys(STATUS_LABELS) as OrderStatus[])
      .filter((s) => (counts.get(s) ?? 0) > 0)
      .map((s) => ({
        status: s,
        label: STATUS_LABELS[s],
        count: counts.get(s)!,
        pct: total > 0 ? Math.round(((counts.get(s) ?? 0) / total) * 100) : 0,
      }));

    // conic-gradient string for the donut
    let acc = 0;
    const segments = entries.map((e) => {
      const from = acc;
      acc += total > 0 ? (e.count / total) * 360 : 0;
      return `${STATUS_COLORS[e.status].hex} ${from}deg ${acc}deg`;
    });
    const gradient = segments.length > 0
      ? `conic-gradient(${segments.join(', ')})`
      : 'conic-gradient(#e2e8f0 0deg 360deg)';

    return { entries, total, gradient };
  }, [summary]);

  // Counts too wide to sit side by side above narrow bars are turned upright.
  const countDigits = String(growth.max).length;
  const upright = countDigits >= 5
    ? { label: '[writing-mode:vertical-rl] rotate-180 2xl:[writing-mode:horizontal-tb] 2xl:rotate-0', room: 'pt-14 2xl:pt-6' }
    : countDigits >= 3
      ? { label: '[writing-mode:vertical-rl] rotate-180 sm:[writing-mode:horizontal-tb] sm:rotate-0', room: 'pt-10 sm:pt-6' }
      : { label: '', room: 'pt-6' };

  const fmtINR = (n: number) =>
    '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 0 });

  const stats = [
    { label: 'Total Customers', value: String(summary?.customers.total ?? 0), icon: Users, color: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-500/10' },
    { label: 'New This Month', value: String(summary?.customers.newThisMonth ?? 0), icon: UserPlus, color: 'text-emerald-600', bg: 'bg-emerald-50 dark:bg-emerald-500/10' },
    { label: 'Total Orders', value: String(summary?.orders.total ?? 0), icon: ShoppingBag, color: 'text-indigo-600', bg: 'bg-indigo-50 dark:bg-indigo-500/10' },
    { label: 'Active Orders', value: String(summary?.orders.active ?? 0), icon: ClipboardList, color: 'text-amber-600', bg: 'bg-amber-50 dark:bg-amber-500/10' },
    { label: 'Revenue (Completed)', value: fmtINR(summary?.orders.revenue ?? 0), icon: IndianRupee, color: 'text-emerald-600', bg: 'bg-emerald-50 dark:bg-emerald-500/10' },
    { label: 'Services', value: String(summary?.services.total ?? 0), icon: WashingMachine, color: 'text-violet-600', bg: 'bg-violet-50 dark:bg-violet-500/10' },
  ];

  return (
    <AdminLayout contentPadding="p-1 sm:p-2" fillHeight>
      <div className={`flex-1 flex flex-col ${GAP}`}>
      {/* Page title + quick nav. Phones: buttons sit beside the title, description underneath. */}
      <div className={`${SURFACE} !p-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 sm:gap-x-2`}>
        <h1 className="min-w-0 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Dashboard</h1>
        <div className={`col-start-2 row-start-1 sm:row-span-2 flex items-center ${GAP}`}>
          <button
            onClick={() => navigate('/users')}
            className="flex items-center gap-1.5 sm:gap-2 whitespace-nowrap px-2.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-bold rounded-lg transition-all bg-white dark:bg-white/5 text-slate-600 dark:text-slate-200 border border-slate-200 dark:border-white/5 hover:bg-slate-50"
          >
            <Users size={16} className="hidden min-[22.5rem]:block" />
            <span>Customers</span>
          </button>
          <button
            onClick={() => navigate('/orders')}
            className="flex items-center gap-1.5 sm:gap-2 whitespace-nowrap px-2.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-bold rounded-lg transition-all bg-brand text-white hover:bg-brand-hover shadow-lg shadow-brand/20"
          >
            <PackageOpen size={16} className="hidden min-[22.5rem]:block" />
            <span>Orders</span>
          </button>
        </div>
        <p className="col-span-2 sm:col-span-1 text-slate-500 text-sm mt-2 sm:mt-1">Live overview of customers, orders and revenue</p>
      </div>

      {error && (
        <div role="alert" className="p-4 flex flex-wrap items-center justify-between gap-3 bg-red-50 dark:bg-red-500/10 text-red-600 border border-red-100 dark:border-red-500/20 rounded-2xl font-semibold">
          <span>{error}{summary ? ' Showing the last loaded figures.' : ''}</span>
          <button type="button" onClick={retry} className="btn-brand text-sm">Retry</button>
        </div>
      )}

      {!summary ? (
        error ? null : <DashboardSkeleton />
      ) : (
        <>
          {/* Stats Cards Grid */}
          <div className={STATS_GRID}>
            {stats.map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.08 }}
                className={`${SURFACE} !px-1.5 !py-2.5 sm:!p-3.5 flex flex-col sm:flex-row items-center text-center sm:text-left gap-1.5 sm:gap-2.5 min-w-0 group hover:border-brand/30 hover:shadow-lg transition-all`}
              >
                <div className={`p-1.5 sm:p-2 rounded-xl shrink-0 ring-1 ring-inset ring-current/10 ${stat.bg} ${stat.color}`}>
                  <stat.icon className="size-4 sm:size-5" />
                </div>
                {/* Three cards share a phone row, so icon, label and figure stack and centre. */}
                <div className="@container w-full min-w-0 sm:flex-1">
                  <p className="flex min-h-[2.5em] items-center justify-center text-[10px] sm:block sm:min-h-0 sm:text-xs text-slate-400 font-medium mb-1 sm:mb-1.5 leading-tight">{stat.label}</p>
                  <p
                    className="[--value-max:15px] min-[22.5rem]:[--value-max:18px] sm:[--value-max:20px] font-bold text-slate-900 dark:text-white leading-tight tabular-nums wrap-anywhere"
                    style={{ fontSize: fitFontSize(stat.value) }}
                  >
                    {stat.value}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Charts Section */}
          <div className={`flex-1 grid grid-cols-1 lg:grid-cols-3 ${GAP}`}>
            {/* Today's figures share the growth chart's column, so the page grows no taller. */}
            <div className={`lg:col-span-2 flex flex-col min-w-0 ${GAP}`}>
              {summary.today && <TodaySales today={summary.today} surface={SURFACE} />}

              {/* Customer growth bar chart */}
              <div className={`${SURFACE} flex-1 min-h-[300px] flex flex-col`}>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Customer Growth (Last 12 Months)</h2>
                </div>
                <div className="flex-1 min-h-40 flex justify-between sm:px-4 gap-1 sm:gap-2">
                  {growth.months.map((m, i) => (
                    <div key={i} className="flex flex-col items-center gap-3 flex-1 min-w-0">
                      {/* The top padding leaves room for the count, so bar heights stay proportional. */}
                      <div className={`flex-1 w-full ${upright.room}`}>
                        <div className="relative h-full">
                          <motion.div
                            initial={{ height: 0 }}
                            animate={{ height: `${Math.max(4, (m.count / growth.max) * 100)}%` }}
                            transition={{ delay: i * 0.05, duration: 0.5 }}
                            className={`absolute bottom-0 inset-x-0 mx-auto w-full max-w-[26px] rounded-t-md ${m.count > 0 ? 'bg-linear-to-t from-emerald-600 to-emerald-400' : 'bg-slate-100 dark:bg-white/5'}`}
                          >
                            <span className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 whitespace-nowrap text-[10px] font-black text-slate-500 ${upright.label}`}>{m.count > 0 ? m.count : ''}</span>
                          </motion.div>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold text-slate-400">{m.label}</span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2 mt-3 px-4">
                  <div className="w-3 h-3 bg-emerald-500 rounded-sm"></div>
                  <span className="text-[11px] font-bold text-slate-500">New Customers</span>
                </div>
              </div>
            </div>

            {/* Orders by status donut */}
            <div className="lg:col-span-1">
              <div className={`${SURFACE} h-full min-h-[450px] flex flex-col`}>
                <div className="flex items-center justify-between mb-8">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Orders by Status</h2>
                </div>

                {/* Takes any spare height, keeping the donut centred above the legend. */}
                <div className="flex-1 flex items-center justify-center">
                <div className="relative w-56 h-56 shrink-0">
                  <div
                    className="absolute inset-0 rounded-full"
                    style={{ background: byStatus.gradient }}
                  />
                  {/* Donut hole */}
                  <div className="absolute inset-[18px] rounded-full bg-white dark:bg-slate-900 flex flex-col items-center justify-center">
                    <span className="text-2xl font-black text-slate-900 dark:text-white">{byStatus.total}</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Orders</span>
                  </div>
                </div>
                </div>

                <div className="mt-10 space-y-3">
                  {byStatus.entries.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center">No orders yet</p>
                  ) : (
                    byStatus.entries.map((item) => (
                      <div key={item.status} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <div className={`w-3 h-3 shrink-0 rounded-sm ${STATUS_COLORS[item.status].bg}`}></div>
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-400">{item.label}</span>
                        </div>
                        <span className="shrink-0 whitespace-nowrap text-xs font-black text-slate-900 dark:text-white">
                          {item.count} <span className="text-slate-400 font-bold">({item.pct}%)</span>
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
      </div>
    </AdminLayout>
  );
};
