import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, CheckCheck, PackageOpen, XCircle, CreditCard, CheckCircle2, X, Trash2, Volume2, VolumeX } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { notificationsApi } from '../api/notificationsApi';
import type { AppNotification } from '../api/notificationsApi';
import { useOrderSiren } from '../context/OrderSirenContext';

const POLL_MS = 30_000;
const SOUND_SRC = '/notification-sound.mp3';
const SOUND_PREF_KEY = 'admin-notification-sound-enabled';

const typeIcon = (type?: string) => {
  switch (type) {
    case 'order_created':   return <PackageOpen size={16} className="text-blue-500" />;
    case 'order_cancelled': return <XCircle size={16} className="text-red-500" />;
    case 'order_completed': return <CheckCircle2 size={16} className="text-emerald-500" />;
    case 'payment_success': return <CreditCard size={16} className="text-emerald-500" />;
    default:                return <Bell size={16} className="text-slate-400" />;
  }
};

const timeAgo = (iso: string) => {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
};

export const NotificationBell: React.FC = () => {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const { lastEventAt } = useOrderSiren();

  // Sound cue for newly-arrived (polled) notifications ─────────────────────
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SOUND_PREF_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const soundEnabledRef = useRef(soundEnabled);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // null until the first successful fetch resolves, so we never chime for
  // notifications that already existed before this session started polling.
  const prevUnreadRef = useRef<number | null>(null);

  useEffect(() => {
    audioRef.current = new Audio(SOUND_SRC);
    audioRef.current.preload = 'auto';
  }, []);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    try {
      localStorage.setItem(SOUND_PREF_KEY, String(soundEnabled));
    } catch {
      // localStorage may be unavailable (private browsing, etc.) — the
      // toggle still works for the current session either way.
    }
  }, [soundEnabled]);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await notificationsApi.getAdminNotifications();
      setItems(res.data);
      setUnread(res.unread);

      const prev = prevUnreadRef.current;
      if (prev !== null && res.unread > prev && soundEnabledRef.current) {
        audioRef.current?.play().catch(() => {
          // Browsers block autoplay until the admin has interacted with the
          // page at least once — sound is a best-effort cue on top of the
          // existing badge/list, so a rejected play() is safe to ignore.
        });
      }
      prevUnreadRef.current = res.unread;
    } catch {
      // silent — the bell simply shows no badge if the fetch fails
    }
  }, []);

  // Initial load + poll every 30s
  useEffect(() => {
    fetchNotifications();
    const id = setInterval(fetchNotifications, POLL_MS);
    return () => clearInterval(id);
  }, [fetchNotifications]);

  // An order event / resync just happened — don't wait for the next poll.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing with an external event
    if (lastEventAt) fetchNotifications();
  }, [lastEventAt, fetchNotifications]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  // Newest first — split into "New" (unread) and "Earlier" (read), Instagram-style
  const { newItems, earlierItems } = useMemo(() => {
    const sorted = [...items].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return {
      newItems: sorted.filter((n) => !n.isRead),
      earlierItems: sorted.filter((n) => n.isRead),
    };
  }, [items]);

  const handleMarkAllRead = async () => {
    setUnread(0);
    prevUnreadRef.current = 0;
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await notificationsApi.markAdminRead();
    } catch {
      fetchNotifications(); // resync on failure
    }
  };

  const handleMarkOneRead = async (id: string, wasRead: boolean) => {
    if (wasRead) return;
    setItems((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
    setUnread((u) => {
      const next = Math.max(0, u - 1);
      prevUnreadRef.current = next;
      return next;
    });
    try {
      await notificationsApi.markAdminOneRead(id);
    } catch {
      fetchNotifications();
    }
  };

  const handleDismiss = async (e: React.MouseEvent, id: string, wasRead: boolean) => {
    e.stopPropagation();
    setItems((prev) => prev.filter((n) => n._id !== id));
    if (!wasRead) {
      setUnread((u) => {
        const next = Math.max(0, u - 1);
        prevUnreadRef.current = next;
        return next;
      });
    }
    try {
      await notificationsApi.deleteAdminOne(id);
    } catch {
      fetchNotifications();
    }
  };

  const handleClearAll = async () => {
    setItems([]);
    setUnread(0);
    prevUnreadRef.current = 0;
    try {
      await notificationsApi.clearAdmin();
    } catch {
      fetchNotifications();
    }
  };

  const renderItem = (n: AppNotification) => (
    <div
      key={n._id}
      onClick={() => handleMarkOneRead(n._id, n.isRead)}
      className={`group flex gap-3 px-4 py-3 border-b border-slate-50 dark:border-white/5 cursor-pointer transition-colors ${
        n.isRead
          ? 'hover:bg-slate-50 dark:hover:bg-white/5'
          : 'bg-blue-50/60 dark:bg-blue-500/5 hover:bg-blue-50 dark:hover:bg-blue-500/10'
      }`}
    >
      <div className="mt-0.5 flex-shrink-0 w-8 h-8 rounded-lg bg-slate-50 dark:bg-white/5 flex items-center justify-center">
        {typeIcon(n.type)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-xs font-black text-slate-900 dark:text-white truncate">{n.title}</p>
          {!n.isRead && <span className="w-1.5 h-1.5 bg-brand rounded-full flex-shrink-0" />}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{n.body}</p>
        <p className="text-[10px] font-bold text-slate-400 mt-1">{timeAgo(n.createdAt)}</p>
      </div>
      <button
        onClick={(e) => handleDismiss(e, n._id, n.isRead)}
        title="Clear this notification"
        className="flex-shrink-0 self-start p-1 rounded-full text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
      >
        <X size={14} />
      </button>
    </div>
  );

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="p-2 text-slate-400 hover:text-brand relative"
        title="Notifications"
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-white dark:border-[#0C0C0C]">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-x-3 top-16 max-h-[70dvh] sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-3 sm:w-96 sm:max-h-[480px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden z-50 flex flex-col"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 dark:border-white/5">
              <h3 className="whitespace-nowrap text-sm font-black text-slate-900 dark:text-white">
                Notifications
                {unread > 0 && (
                  <span className="ml-2 text-[11px] font-bold text-brand">{unread} new</span>
                )}
              </h3>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setSoundEnabled((s) => !s)}
                  title={soundEnabled ? 'Mute notification sound' : 'Unmute notification sound'}
                  className="text-slate-400 hover:text-brand"
                >
                  {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                </button>
                {unread > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="flex items-center gap-1 whitespace-nowrap text-[11px] font-bold text-brand hover:underline"
                  >
                    <CheckCheck size={13} />
                    Mark all read
                  </button>
                )}
                {items.length > 0 && (
                  <button
                    onClick={handleClearAll}
                    className="flex items-center gap-1 whitespace-nowrap text-[11px] font-bold text-slate-400 hover:text-red-500"
                  >
                    <Trash2 size={13} />
                    Clear all
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-y-auto flex-1">
              {items.length === 0 ? (
                <div className="py-14 text-center">
                  <Bell size={32} className="mx-auto text-slate-200 dark:text-slate-700" />
                  <p className="mt-3 text-xs font-semibold text-slate-400">No notifications yet</p>
                </div>
              ) : (
                <>
                  {newItems.length > 0 && (
                    <>
                      <div className="px-4 pt-3 pb-1 text-[10px] font-black uppercase tracking-wider text-brand">
                        New
                      </div>
                      {newItems.map(renderItem)}
                    </>
                  )}
                  {earlierItems.length > 0 && (
                    <>
                      <div className="px-4 pt-3 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400">
                        Earlier
                      </div>
                      {earlierItems.map(renderItem)}
                    </>
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
