import { apiClient } from './client';
import type { SyncApi, SyncOrder, SyncPage } from '../utils/orderSyncEngine';

/** Thin wrappers over the backend admin-sync endpoints. */
export const orderSyncApi: SyncApi = {
  sync: (cursor, limit = 100): Promise<SyncPage> => {
    const q = new URLSearchParams();
    if (cursor) q.set('cursor', cursor);
    q.set('limit', String(limit));
    return apiClient(`/orders/sync?${q.toString()}`);
  },

  unread: (limit = 100): Promise<{ data: SyncOrder[]; count: number }> =>
    apiClient(`/orders/unread?limit=${limit}`),

  markRead: (input): Promise<{ unreadCount: number }> =>
    apiClient('/orders/sync/read', { method: 'POST', body: JSON.stringify(input) }),
};
