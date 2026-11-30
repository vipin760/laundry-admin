import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Loader2, Plus, X } from 'lucide-react';
import type { Order } from '../api/ordersApi';
import { ordersApi } from '../api/ordersApi';
import type { ClothType } from '../api/clothTypesApi';
import { CATEGORY_LABELS, CATEGORY_ORDER } from '../constants/clothTypeCategories';

type Line = { clothTypeId: string; quantity: string; serviceType: 'instant' | 'scheduled' };

const money = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/** Why the bill can't be edited right now (mirrors the checks in OrdersService.reviseBilling), or null if it can. */
export function billEditBlockedReason(order: Order): string | null {
  if (order.billAmount == null) return null; // not itemized yet — the status form handles that
  if (order.status !== 'ITEMIZED' && order.status !== 'PROCESSING')
    return 'The bill can only be edited while the order is Itemized or Processing.';
  if (order.paymentStatus === 'COMPLETED') return 'This order is already paid, so its bill is locked.';
  if (order.paymentQrStatus === 'QR_GENERATED') return 'A payment QR is active at the old amount. Close the QR first, then edit the bill.';
  if (order.isManuallyAdjusted) return 'This order has a manual price override, which an edit would discard.';
  return null;
}

export const ReviseBillModal: React.FC<{
  order: Order;
  onClose: () => void;
  onSaved: (updated: Order) => void;
}> = ({ order, onClose, onSaved }) => {
  const [clothTypes, setClothTypes] = useState<ClothType[]>([]);
  const [loadingTypes, setLoadingTypes] = useState(true);
  const defaultType: 'instant' | 'scheduled' = order.clothTypeBreakdown?.[0]?.serviceType ?? 'scheduled';
  const [lines, setLines] = useState<Line[]>(
    (order.clothTypeBreakdown ?? []).map((l) => ({
      clothTypeId: l.clothTypeId,
      quantity: String(l.quantity),
      serviceType: l.serviceType ?? defaultType,
    })),
  );
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    ordersApi.getClothTypes()
      .then((t) => setClothTypes(t.filter((c) => c.isActive)))
      .catch(() => setErr('Could not load the cloth type list.'))
      .finally(() => setLoadingTypes(false));
  }, []);

  const grouped = useMemo(() => {
    const m = new Map<string, ClothType[]>();
    for (const c of CATEGORY_ORDER) m.set(c, []);
    const other: ClothType[] = [];
    for (const c of clothTypes) (c.category && m.has(c.category) ? m.get(c.category)! : other).push(c);
    return { m, other };
  }, [clothTypes]);

  const rate = (c: ClothType | undefined, t: 'instant' | 'scheduled') =>
    !c ? 0 : t === 'scheduled' ? (c.discountScheduledRate ?? c.scheduledRate) : (c.discountInstantRate ?? c.instantRate);

  // Preview only — the server re-prices every line from the live catalogue.
  const subtotal = lines.reduce((s, l) => s + (parseFloat(l.quantity) || 0) * rate(clothTypes.find((c) => c._id === l.clothTypeId), l.serviceType), 0);

  const update = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  const submit = async () => {
    setErr(null);
    if (lines.length === 0) return setErr('Add at least one item.');
    for (const l of lines) {
      if (!l.clothTypeId) return setErr('Choose a cloth type for every line.');
      const q = Number(l.quantity);
      if (!Number.isInteger(q) || q < 1) return setErr('Quantity must be a whole number, at least 1.');
    }
    const keys = lines.map((l) => `${l.clothTypeId}:${l.serviceType}`);
    if (new Set(keys).size !== keys.length) return setErr('The same item appears twice — combine it into one line.');

    setSaving(true);
    try {
      const updated = await ordersApi.reviseBilling(order._id, {
        clothTypeBreakdown: lines.map((l) => ({ clothTypeId: l.clothTypeId, quantity: Number(l.quantity), serviceType: l.serviceType })),
        reason: reason.trim() || undefined,
      });
      onSaved(updated);
    } catch (e: any) {
      setErr(e?.message ?? 'Could not update the bill.');
    } finally {
      setSaving(false);
    }
  };

  const labelOf = (c: ClothType) => c.name;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={saving ? undefined : onClose} />
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#111] rounded-2xl shadow-2xl border border-slate-200 dark:border-white/10">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-white/5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Edit bill · #{order.orderNumber ?? order._id.slice(-6)}</h2>
            <p className="text-xs text-slate-500 mt-0.5">Current bill {money(order.billAmount ?? 0)}. Taxes and fees are recalculated on save.</p>
          </div>
          <button onClick={onClose} disabled={saving} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5" aria-label="Close"><X size={18} /></button>
        </div>

        <div className="p-5 space-y-4">
          {loadingTypes ? (
            <div className="py-10 flex justify-center text-slate-400"><Loader2 className="animate-spin" /></div>
          ) : (
            <>
              <div className="space-y-2">
                {lines.map((l, i) => {
                  const ct = clothTypes.find((c) => c._id === l.clothTypeId);
                  const r = rate(ct, l.serviceType);
                  const known = !!ct;
                  return (
                    <div key={i} className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
                      <select
                        value={l.clothTypeId}
                        onChange={(e) => update(i, { clothTypeId: e.target.value })}
                        className="flex-1 min-w-[160px] px-2 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5"
                      >
                        {!known && <option value={l.clothTypeId}>{order.clothTypeBreakdown?.find((x) => x.clothTypeId === l.clothTypeId)?.clothTypeName ?? 'Select item…'}</option>}
                        {known ? null : <option value="">Select item…</option>}
                        {CATEGORY_ORDER.map((cat) => (grouped.m.get(cat)?.length ? (
                          <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
                            {grouped.m.get(cat)!.map((c) => <option key={c._id} value={c._id}>{labelOf(c)}</option>)}
                          </optgroup>
                        ) : null))}
                        {grouped.other.map((c) => <option key={c._id} value={c._id}>{labelOf(c)}</option>)}
                      </select>
                      <select
                        value={l.serviceType}
                        onChange={(e) => update(i, { serviceType: e.target.value as 'instant' | 'scheduled' })}
                        className="w-28 px-2 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5"
                      >
                        <option value="instant">Instant</option>
                        <option value="scheduled">Scheduled</option>
                      </select>
                      <input
                        type="number" min={1} step={1} inputMode="numeric"
                        value={l.quantity}
                        onChange={(e) => update(i, { quantity: e.target.value })}
                        className="w-20 px-2 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5"
                        aria-label="Quantity"
                      />
                      <span className="w-24 text-right text-xs text-slate-500 tabular-nums">{known ? money((parseFloat(l.quantity) || 0) * r) : '—'}</span>
                      <button
                        type="button"
                        onClick={() => setLines((ls) => ls.filter((_, idx) => idx !== i))}
                        disabled={lines.length <= 1}
                        title={lines.length <= 1 ? 'A bill needs at least one item' : 'Remove line'}
                        className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg disabled:opacity-30"
                        aria-label="Remove line"
                      ><X size={14} /></button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setLines((ls) => [...ls, { clothTypeId: '', quantity: '1', serviceType: defaultType }])}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              ><Plus size={14} /> Add item</button>

              <div className="flex justify-between text-sm bg-slate-50 dark:bg-white/5 rounded-lg px-3 py-2">
                <span className="text-slate-500">Items subtotal (before tax and fees)</span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">{money(subtotal)}</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Reason for change <span className="font-normal text-slate-400">(optional)</span></label>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2} maxLength={500}
                  placeholder="Optional — e.g. Customer added 2 more shirts at pickup"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5"
                />
              </div>
            </>
          )}

          {err && (
            <p className="flex items-start gap-1.5 text-xs text-red-600"><AlertCircle size={14} className="mt-0.5 shrink-0" />{err}</p>
          )}
        </div>

        <div className="flex justify-end gap-2 px-5 py-4 border-t border-slate-100 dark:border-white/5">
          <button onClick={onClose} disabled={saving} className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5">Cancel</button>
          <button onClick={submit} disabled={saving || loadingTypes} className="btn-brand text-sm inline-flex items-center gap-2">
            {saving && <Loader2 size={14} className="animate-spin" />} Save bill
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
