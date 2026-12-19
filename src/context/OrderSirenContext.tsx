import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Siren, X } from 'lucide-react';
import { io } from 'socket.io-client';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { supportSocketUrl } from '../api/supportApi';
import { apiClient } from '../api/client';
import { orderSyncApi } from '../api/orderSyncApi';
import { OrderSyncEngine, isTokenExpired } from '../utils/orderSyncEngine';

const SIREN_SRC = '/notification-sound.mp3';
const SIREN_DURATION_MS = 30_000;

interface PendingOrder {
  orderNumber: string;
  pickupType?: string;
}

/**
 * live        – socket connected, updates arrive instantly
 * connecting  – first connection / reconnect attempt in progress
 * offline     – no live socket; orders are still fetched by polling every
 *               POLL_MS and as soon as the connection comes back
 */
export type ConnectionStatus = 'live' | 'connecting' | 'offline';

interface OrderSirenContextType {
  pendingOrders: PendingOrder[];
  isSirenPlaying: boolean;
  stopSiren: () => void;
  // Bumped on every order:new/order:updated event so pages can refresh
  // their own data without owning a socket connection themselves.
  lastEventAt: number;
  // Set when a payment is confirmed or a delivery-time QR changes state, so
  // the orders page / QR modal can refetch that order instantly.
  lastPaymentEvent: { orderId: string; kind: 'paid' | 'qr'; at: number } | null;
  connectionStatus: ConnectionStatus;
  /** Orders this admin has not looked at yet (per admin, kept by the server). */
  unreadOrderCount: number;
  /** Mark everything seen so far as read for this admin. */
  acknowledgeOrders: () => Promise<void>;
  /** The admin opened an order: clear its "New" tag (this admin only). */
  markOrderSeen: (orderId: string) => Promise<void>;
  /** Grows by one for every new order alerted in this session. */
  newOrderTick: number;
  /** Force an immediate resync (e.g. a "Refresh" button). */
  syncNow: () => Promise<void>;
}

const OrderSirenContext = createContext<OrderSirenContextType | undefined>(undefined);

/** Safety-net poll, so a dead socket can never hide an order for long. */
const POLL_MS = 30_000;
/** A tab hidden for longer than this does a full list refresh on return. */
const STALE_AFTER_MS = 30_000;

export const OrderSirenProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { isAuthenticated, user, expireSession } = useAuth();
  const navigate = useNavigate();

  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  const [isSirenPlaying, setIsSirenPlaying] = useState(false);
  const [lastEventAt, setLastEventAt] = useState(0);
  const [lastPaymentEvent, setLastPaymentEvent] = useState<OrderSirenContextType['lastPaymentEvent']>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [unreadOrderCount, setUnreadOrderCount] = useState(0);
  const [newOrderTick, setNewOrderTick] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const engineRef = useRef<OrderSyncEngine | null>(null);
  const syncNowRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    audioRef.current = new Audio(SIREN_SRC);
    audioRef.current.loop = true;
    audioRef.current.preload = 'auto';
  }, []);

  const stopSiren = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsSirenPlaying(false);
    setPendingOrders([]);
  }, []);

  const acknowledgeOrders = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    try {
      setUnreadOrderCount(await engine.acknowledge());
    } catch {
      /* the next sync restores the real count */
    }
  }, []);

  const markOrderSeen = useCallback(async (orderId: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    try {
      setUnreadOrderCount(await engine.markSeen([orderId]));
    } catch {
      /* the next sync restores the real count */
    }
  }, []);

  const syncNow = useCallback(() => syncNowRef.current(), []);

  // Persistent socket + sync engine — lives above <Routes> so alerts keep
  // working whichever page the admin is on.
  useEffect(() => {
    if (!isAuthenticated) return;
    const token = localStorage.getItem('authToken');
    if (!token) return;

    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }

    const engine = new OrderSyncEngine(orderSyncApi, localStorage, user?.email ?? 'admin');
    engineRef.current = engine;
    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectDelay = 2_000;
    let hiddenAt: number | null = null;

    // One place decides how a *new* order alerts, whatever route it came by.
    const alertFor = (orders: Array<{ orderNumber?: string; pickupType?: string }>) => {
      if (!orders.length) return;
      setNewOrderTick((n) => n + orders.length);
      setPendingOrders((prev) => [
        ...prev,
        ...orders.map((o) => ({ orderNumber: o.orderNumber ?? '', pickupType: o.pickupType })),
      ]);
      setIsSirenPlaying(true);

      // Home orders ring the siren. Drop-at-shop orders are walk-ins the admin
      // usually already knows about: they still raise this banner, and the
      // notification bell plays its usual chime, but no looping siren.
      const needsSiren = orders.some((o) => o.pickupType !== 'drop_at_shop');
      // A burst of orders keeps one continuous siren rather than restarting it.
      if (needsSiren && audioRef.current?.paused !== false) {
        audioRef.current?.play().catch(() => {
          // Autoplay may be blocked until the admin interacts with the page —
          // the banner still shows as a silent fallback.
        });
      }

      // Runs the full 30s regardless of which page is open — only an explicit
      // click on the banner/notification (or this timeout) stops it early.
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(stopSiren, SIREN_DURATION_MS);

      if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
        const label = orders.length > 1 ? `${orders.length} new orders` : `Order #${orders[0].orderNumber}`;
        const notification = new Notification('New order received! 🛒', {
          body: `${label} ${orders.length > 1 ? 'have' : 'has'} just been placed.`,
          icon: '/favicon.ico',
          // Same tag: a burst replaces one desktop notification instead of stacking many.
          tag: 'laundry-new-order',
        });
        notification.onclick = () => {
          window.focus();
          stopSiren();
          navigate('/orders');
        };
      }
    };

    const runSync = async (opts: { refreshList?: boolean } = {}) => {
      if (disposed) return;
      if (isTokenExpired(localStorage.getItem('authToken'))) {
        expireSession();
        return;
      }
      try {
        const { newOrders, unreadCount, initial } = await engine.run();
        if (disposed) return;
        setUnreadOrderCount(unreadCount);
        // First sync of this page session: orders that were already waiting
        // are history, not news. They show in the unread badge and at the top
        // of the Orders list; no siren burst on login or refresh.
        if (!initial) alertFor(newOrders);
        if (newOrders.length > 0 || opts.refreshList) setLastEventAt(Date.now());
      } catch {
        // A 401 has already signed the admin out (see api/client.ts). Anything
        // else is a transient network/server problem — the next poll retries.
      }
    };
    syncNowRef.current = () => runSync({ refreshList: true });

    const socket = io(supportSocketUrl, {
      // A function, so every (re)connect sends the *current* token.
      auth: (cb) => cb({ token: localStorage.getItem('authToken') }),
      withCredentials: true,
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 15_000,
    });

    // The library retries dropped connections by itself (`socket.active`).
    // We only step in when it has given up, i.e. after the server closed the
    // socket. Starting a second attempt alongside its own retry made two
    // handshakes race, and the loser's error flipped the status to offline.
    const connectIfIdle = () => {
      if (!disposed && !socket.connected && !socket.active) socket.connect();
    };
    // Status always reflects the real socket, whatever event fired last.
    const refreshStatus = () => {
      if (socket.connected) setConnectionStatus('live');
      else setConnectionStatus(navigator.onLine ? 'connecting' : 'offline');
    };

    const scheduleManualReconnect = () => {
      if (disposed || reconnectTimer) return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connectIfIdle();
      }, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, 30_000);
    };

    socket.on('connect', () => {
      reconnectDelay = 2_000;
      setConnectionStatus('live');
      // Anything placed while we were disconnected is fetched right now.
      void runSync({ refreshList: true });
    });

    socket.on('connect_error', () => {
      if (!socket.connected) setConnectionStatus('offline');
    });

    socket.on('disconnect', (reason) => {
      if (!socket.connected) setConnectionStatus(reason === 'io client disconnect' ? 'connecting' : 'offline');
      // The server closes the socket itself when it rejects our token; the
      // client library does not retry that case, so we do — after checking
      // whether the session is actually still valid.
      if (reason === 'io server disconnect') {
        apiClient('/auth/me')
          .then(scheduleManualReconnect)
          .catch(() => {
            /* 401 → handled globally (signed out); network error → retried by polling */
            scheduleManualReconnect();
          });
      }
    });

    socket.io.on('reconnect_attempt', () => {
      if (!socket.connected) setConnectionStatus('connecting');
    });

    socket.on('order:new', (order: { _id: string; orderNumber: string; pickupType?: string }) => {
      setLastEventAt(Date.now());
      // Same gate as the sync path: an order already alerted (by an earlier
      // event, a poll or a reconnect sync) never alerts twice.
      if (engine.ingest(order)) {
        alertFor([order]);
        void runSync(); // refreshes the unread count from the server
      }
    });

    socket.on('order:updated', () => {
      setLastEventAt(Date.now());
    });

    // Payment verified server-side (webhook / reconciliation / verify).
    socket.on('order:payment_updated', (p: { _id: string }) => {
      setLastPaymentEvent({ orderId: p._id, kind: 'paid', at: Date.now() });
      setLastEventAt(Date.now());
    });

    // Delivery-time QR generated / expired / closed / paid.
    socket.on('order:payment_qr_updated', (p: { orderId: string }) => {
      setLastPaymentEvent({ orderId: p.orderId, kind: 'qr', at: Date.now() });
      setLastEventAt(Date.now());
    });

    // Returning to a hidden tab, or the network coming back: resync at once
    // and nudge the socket instead of waiting for the next poll.
    const onVisible = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      const wasAway = hiddenAt !== null && Date.now() - hiddenAt > STALE_AFTER_MS;
      hiddenAt = null;
      connectIfIdle();
      refreshStatus();
      void runSync({ refreshList: wasAway });
    };
    const onOnline = () => {
      connectIfIdle();
      refreshStatus();
      void runSync({ refreshList: true });
    };
    const onOffline = () => setConnectionStatus('offline');
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    // Safety net: even with a healthy socket, poll quietly. The call is tiny
    // (cursor-based) and guarantees nothing stays hidden for more than POLL_MS.
    const poll = setInterval(() => {
      refreshStatus();
      connectIfIdle();
      if (document.visibilityState === 'visible') void runSync();
    }, POLL_MS);

    // Initial load / browser refresh: sync immediately, don't wait for the socket.
    void runSync({ refreshList: false });

    return () => {
      disposed = true;
      clearInterval(poll);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      socket.disconnect();
      engineRef.current = null;
      setUnreadOrderCount(0);
      setConnectionStatus('connecting');
      syncNowRef.current = async () => {};
    };
  }, [isAuthenticated, user?.email, navigate, stopSiren, expireSession]);

  const handleBannerClick = () => {
    stopSiren();
    navigate('/orders');
  };

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    stopSiren();
  };

  return (
    <OrderSirenContext.Provider value={{
        pendingOrders,
        isSirenPlaying,
        stopSiren,
        lastEventAt,
        lastPaymentEvent,
        connectionStatus,
        unreadOrderCount,
        acknowledgeOrders,
        markOrderSeen,
        newOrderTick,
        syncNow,
      }}>
      {children}
      <AnimatePresence>
        {isSirenPlaying && (
          <motion.div
            initial={{ opacity: 0, y: -40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -40 }}
            transition={{ duration: 0.2 }}
            onClick={handleBannerClick}
            className="fixed top-0 inset-x-0 z-[100] flex items-center justify-center gap-3 bg-red-600 text-white px-4 py-3 cursor-pointer shadow-lg"
          >
            <Siren size={18} className="animate-pulse flex-shrink-0" />
            <span className="text-sm font-bold">
              {pendingOrders.length > 1
                ? `${pendingOrders.length} new orders received — click to view`
                : `New order${pendingOrders[0] ? ` #${pendingOrders[0].orderNumber}` : ''} received — click to view`}
            </span>
            <button
              onClick={handleDismiss}
              title="Dismiss"
              className="ml-2 p-1 rounded-full hover:bg-white/20 flex-shrink-0"
            >
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </OrderSirenContext.Provider>
  );
};

export const useOrderSiren = () => {
  const context = useContext(OrderSirenContext);
  if (context === undefined) {
    throw new Error('useOrderSiren must be used within an OrderSirenProvider');
  }
  return context;
};
