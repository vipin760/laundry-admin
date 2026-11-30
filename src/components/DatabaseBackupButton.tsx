import React, { useEffect, useRef, useState } from 'react';
import { DatabaseBackup, Eye, EyeOff, Loader2, X } from 'lucide-react';
import { backupApi } from '../api/backupApi';
import { useAuth } from '../context/AuthContext';

const saveFile = (file: Blob) => {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  const stamp = new Date().toLocaleString('sv-SE').slice(0, 16).replace(/[ :]/g, '-');
  link.href = url;
  link.download = `laundry-backup-${stamp}.json.gz`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking at once can cancel the save in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

const BackupDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const request = useRef<AbortController | null>(null);

  // Closing the dialog or leaving the page cancels a download in progress.
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      const file = await backupApi.download(password, controller.signal);
      saveFile(file);
      setPassword('');
      setDone(true);
    } catch (err) {
      if (!controller.signal.aborted) setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="backup-title" className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1A1A1A] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <h2 id="backup-title" className="text-lg font-bold text-slate-900 dark:text-white">Download database backup</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5">
            <X size={18} />
          </button>
        </div>
        <p className="mt-2 text-sm text-slate-500">
          The file contains the <strong>entire database</strong>, including customer details. Store it somewhere private and do not share it.
        </p>

        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block text-xs font-bold text-slate-500" htmlFor="backup-password">Backup password</label>
          <div className="relative">
            <input
              id="backup-password"
              type={visible ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="off"
              autoFocus
              disabled={busy}
              maxLength={128}
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-transparent py-2.5 pl-3 pr-11 text-base sm:text-sm focus:outline-none focus:ring-1 focus:ring-brand disabled:opacity-60"
            />
            <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1.5 text-slate-400">
              {visible ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {error && <p role="alert" className="rounded-lg bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-600">{error}</p>}
          {done && <p role="status" className="rounded-lg bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-700">Backup downloaded. Check your Downloads folder.</p>}
          {busy && <p role="status" className="text-xs text-slate-500">Preparing the backup. Keep this window open.</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5">
              {done ? 'Close' : 'Cancel'}
            </button>
            <button type="submit" disabled={busy || !password} className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white hover:bg-brand-hover disabled:opacity-50">
              {busy ? <Loader2 size={16} className="animate-spin" /> : <DatabaseBackup size={16} />}
              {busy ? 'Downloading…' : 'Download'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/** Admin-only. Hiding it is a convenience; the server enforces who may download. */
export const DatabaseBackupButton: React.FC = () => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const close = React.useCallback(() => setOpen(false), []);

  if (user?.role !== 'admin') return null;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-bold text-white hover:bg-brand-hover">
        <DatabaseBackup size={16} /> Database Backup
      </button>
      {open && <BackupDialog onClose={close} />}
    </>
  );
};
