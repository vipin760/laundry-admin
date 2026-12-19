/**
 * Framework-free engine behind the admin's order synchronisation.
 *
 * It owns the cursor, the "already alerted" memory and the unread count, and
 * is fed from three places that may all report the same order: the live
 * socket, the incremental `/orders/sync` pages and the `/orders/unread`
 * recovery list. Everything funnels through one de-duplicating gate, so an
 * order alerts at most once however it arrives, and a missed socket event is
 * always recovered by the next sync.
 *
 * Kept free of React and of relative imports so it can be unit-tested directly.
 */

export interface SyncOrder {
  _id: string;
  orderNumber?: string;
  pickupType?: string;
  [key: string]: unknown;
}

export interface SyncPage {
  data: SyncOrder[];
  nextCursor: string;
  hasMore: boolean;
  unreadCount: number;
}

export interface SyncApi {
  sync(cursor?: string, limit?: number): Promise<SyncPage>;
  unread(limit?: number): Promise<{ data: SyncOrder[]; count: number }>;
  markRead(input: { upTo?: string; orderIds?: string[] }): Promise<{ unreadCount: number }>;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SyncResult {
  /** Orders this browser had not alerted about before (deduplicated). */
  newOrders: SyncOrder[];
  unreadCount: number;
  /**
   * True for the first sync of this page session (login, refresh, reopening
   * the dashboard). Orders found then were already waiting before the page
   * loaded: show them via the unread badge and the list, but do not ring a
   * siren for history. Later syncs (reconnects, tab returns, polls) are news.
   */
  initial: boolean;
}

const MAX_REMEMBERED = 300;
const PAGE_SIZE = 100;
/** Safety valve: never loop forever on a misbehaving server. */
const MAX_PAGES_PER_RUN = 50;

export class OrderSyncEngine {
  private running: Promise<SyncResult> | null = null;
  private rerun = false;
  /** Decided per engine instance, never from shared storage (another tab or
   * a re-mounted engine may have written a cursor meanwhile). */
  private hasRun = false;
  private alerted: string[];
  private readonly api: SyncApi;
  private readonly storage: KeyValueStorage;
  private readonly scope: string;
  unreadCount = 0;

  /** `scope` keeps stored state per admin, so two admins on one browser don't mix. */
  constructor(api: SyncApi, storage: KeyValueStorage, scope: string) {
    this.api = api;
    this.storage = storage;
    this.scope = scope;
    this.alerted = this.load<string[]>('alerted', []);
  }

  private key(name: string) {
    return `admin-order-sync:${this.scope}:${name}`;
  }

  private load<T>(name: string, fallback: T): T {
    try {
      const raw = this.storage.getItem(this.key(name));
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }

  private save(name: string, value: unknown) {
    try {
      this.storage.setItem(this.key(name), JSON.stringify(value));
    } catch {
      /* storage full / blocked: we simply lose persistence, not correctness */
    }
  }

  get cursor(): string | null {
    return this.load<string | null>('cursor', null);
  }

  private setCursor(c: string) {
    this.save('cursor', c);
  }

  /** True the first time an order id is seen; false for every repeat. */
  private claim(id: string): boolean {
    if (this.alerted.includes(id)) return false;
    this.alerted.push(id);
    if (this.alerted.length > MAX_REMEMBERED) this.alerted.splice(0, this.alerted.length - MAX_REMEMBERED);
    this.save('alerted', this.alerted);
    return true;
  }

  /** Socket path: returns true if this order has not been alerted before. */
  ingest(order: { _id: string }): boolean {
    return this.claim(String(order._id));
  }

  /**
   * Pull everything missed: incremental pages first, then the unread list as
   * a safety net. Concurrent callers share one run; a call made mid-run
   * schedules exactly one follow-up run so nothing arriving meanwhile is lost.
   */
  run(): Promise<SyncResult> {
    if (this.running) {
      this.rerun = true;
      // Callers that join a run in progress get the fresh count but no orders:
      // the caller that started the run reports them, so nothing alerts twice.
      return this.running.then((r) => ({ newOrders: [], unreadCount: r.unreadCount, initial: false }));
    }
    this.running = (async () => {
      try {
        let result = await this.runOnce();
        while (this.rerun) {
          this.rerun = false;
          const again = await this.runOnce();
          result = {
            newOrders: [...result.newOrders, ...again.newOrders],
            unreadCount: again.unreadCount,
            initial: result.initial,
          };
        }
        return result;
      } finally {
        this.running = null;
        this.rerun = false;
      }
    })();
    return this.running;
  }

  private async runOnce(): Promise<SyncResult> {
    const found: SyncOrder[] = [];

    const initial = !this.hasRun;
    let cursor = this.cursor;
    if (!cursor) {
      // First run in this browser: just plant a baseline. History is covered
      // by the unread list below.
      const baseline = await this.api.sync(undefined, 1);
      this.setCursor(baseline.nextCursor);
    } else {
      for (let pages = 0; pages < MAX_PAGES_PER_RUN; pages++) {
        const page = await this.api.sync(cursor, PAGE_SIZE);
        found.push(...page.data);
        cursor = page.nextCursor;
        this.setCursor(cursor);
        this.unreadCount = page.unreadCount;
        if (!page.hasMore) break;
      }
    }

    // Recovery: anything unread that we have not alerted on yet.
    const unread = await this.api.unread(PAGE_SIZE);
    found.push(...unread.data);
    this.unreadCount = unread.count;

    const newOrders: SyncOrder[] = [];
    const seenThisRun = new Set<string>();
    for (const order of found) {
      const id = String(order._id);
      if (seenThisRun.has(id)) continue;
      seenThisRun.add(id);
      if (this.claim(id)) newOrders.push(order);
    }
    // Oldest first, so alerts read in the order customers placed them.
    this.hasRun = true;
    return { newOrders, unreadCount: this.unreadCount, initial };
  }

  /**
   * The admin has now looked at the orders: mark everything up to the sync
   * cursor as read for this admin. Orders that arrived after the cursor stay
   * unread, so nothing is swallowed by accident.
   */
  async acknowledge(): Promise<number> {
    const upTo = this.cursor;
    if (!upTo) return this.unreadCount;
    const res = await this.api.markRead({ upTo });
    this.unreadCount = res.unreadCount;
    return this.unreadCount;
  }

  /** The admin opened these orders: they stop being "New" for this admin only. */
  async markSeen(orderIds: string[]): Promise<number> {
    if (!orderIds.length) return this.unreadCount;
    const res = await this.api.markRead({ orderIds });
    this.unreadCount = res.unreadCount;
    return this.unreadCount;
  }

  /** Forget everything (called on logout). */
  reset() {
    this.alerted = [];
    this.unreadCount = 0;
    for (const name of ['cursor', 'alerted']) {
      try {
        this.storage.removeItem(this.key(name));
      } catch {
        /* ignore */
      }
    }
  }
}

/** Decode a JWT's `exp` (seconds) without verifying it; null if unreadable. */
export function tokenExpiryMs(token: string | null | undefined): number | null {
  if (!token) return null;
  try {
    const payload = token.split('.')[1];
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const exp = (JSON.parse(json) as { exp?: number }).exp;
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}

export function isTokenExpired(token: string | null | undefined, now = Date.now(), skewMs = 5000): boolean {
  const exp = tokenExpiryMs(token);
  return exp !== null && exp - skewMs <= now;
}
