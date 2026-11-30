import { apiClient } from './client';
import type { OrderStatus } from './ordersApi';

export interface DashboardSummary {
  customers: {
    total: number;
    newThisMonth: number;
    /** Oldest first, 12 entries; `month` is 'YYYY-MM'. */
    growth: { month: string; count: number }[];
  };
  orders: {
    total: number;
    active: number;
    revenue: number;
    byStatus: { status: OrderStatus; count: number }[];
  };
  services: { total: number };
  /** Since midnight, India time. Absent while an older server is still running. */
  today?: {
    received: OrderTally;
    completed: OrderTally;
    pending: OrderTally;
    cancelled: OrderTally;
    collected: OrderTally;
  };
}

export interface OrderTally {
  count: number;
  amount: number;
}

const TIMEOUT_MS = 15_000;

// Held in memory only, and tied to the login that fetched it, so one admin's
// figures are never shown under another session.
let cache: { token: string | null; data: DashboardSummary } | null = null;
let pending: { token: string | null; request: Promise<DashboardSummary> } | null = null;

const currentToken = () => localStorage.getItem('authToken');

export const dashboardApi = {
  /** Last figures loaded in this session, for instant display while refreshing. */
  getCachedSummary: (): DashboardSummary | null =>
    cache && cache.token === currentToken() ? cache.data : null,

  /** Callers that overlap (e.g. React Strict Mode's double effect) share one request. */
  getSummary: (): Promise<DashboardSummary> => {
    const token = currentToken();
    if (pending && pending.token === token) return pending.request;

    const request: Promise<DashboardSummary> = apiClient('/dashboard/summary', {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
      .then((data: DashboardSummary) => {
        cache = { token, data };
        return data;
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'TimeoutError') {
          throw new Error('The server took too long to respond.');
        }
        throw error;
      })
      .finally(() => {
        if (pending?.request === request) pending = null;
      });

    pending = { token, request };
    return request;
  },
};
