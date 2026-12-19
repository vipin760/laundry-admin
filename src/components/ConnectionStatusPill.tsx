import React from 'react';
import { WifiOff, Loader2 } from 'lucide-react';
import { useOrderSiren } from '../context/OrderSirenContext';

/**
 * Silent while live updates work. When they don't, say so plainly and say what
 * is still happening, so a quiet screen is never mistaken for "no new orders".
 */
export const ConnectionStatusPill: React.FC = () => {
  const { connectionStatus, syncNow } = useOrderSiren();
  if (connectionStatus === 'live') return null;

  const offline = connectionStatus === 'offline';
  return (
    <button
      type="button"
      onClick={() => void syncNow()}
      role="status"
      title="Live updates are unavailable. New orders are still checked every 30 seconds. Click to check now."
      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
        offline
          ? 'border-red-300/60 bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'
          : 'border-amber-300/60 bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
      }`}
    >
      {offline ? <WifiOff size={12} /> : <Loader2 size={12} className="animate-spin" />}
      <span className="hidden sm:inline">{offline ? 'Live updates off · checking every 30s' : 'Reconnecting…'}</span>
      <span className="sm:hidden">{offline ? 'Offline' : '…'}</span>
    </button>
  );
};
