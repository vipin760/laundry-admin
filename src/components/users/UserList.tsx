import React, { useState } from 'react';
import { ChevronDown, Mail, MapPin, Pencil, Phone, Shield, ShieldOff } from 'lucide-react';
import type { User, UserRole } from '../../api/usersApi';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { Badge } from '../Badge';

interface UserHandlers {
  onBlock: (id: string) => void;
  onUnblock: (id: string) => void;
  onChangeRole: (id: string, role: UserRole) => Promise<void>;
  onManageAddresses: (id: string) => void;
  onEditProfile: (id: string) => void;
}

type UserItemProps = UserHandlers & { user: User };

const ASSIGNABLE_ROLES: { value: UserRole; label: string }[] = [
  { value: 'user' as UserRole, label: 'User' },
  { value: 'delivery_partner' as UserRole, label: 'Delivery Partner' },
];

// ── Pieces shared by both layouts ───────────────────────────────────────────

const joinedOn = (user: User) =>
  user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

const Avatar: React.FC<{ user: User }> = ({ user }) => (
  <div aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 dark:bg-brand/20 text-sm font-black text-brand">
    {(user.name || '?').charAt(0).toUpperCase()}
  </div>
);

const StatusBadge: React.FC<{ user: User }> = ({ user }) => {
  // Deletion takes priority over the block/unblock flag (isActive), which
  // stays true for deleted accounts.
  if (user.isDeleted === true || user.accountStatus === 'DELETED') return <Badge text="Deleted" variant="red" dot />;
  return user.isActive !== false ? <Badge text="Active" variant="green" dot /> : <Badge text="Blocked" variant="red" dot />;
};

const PhoneLine: React.FC<{ user: User }> = ({ user }) => (
  <div className="flex items-center gap-2">
    <Phone size={13} className="shrink-0 text-slate-400" />
    {user.mobileNumber ? (
      <a href={`tel:${user.mobileNumber}`} className="whitespace-nowrap text-sm font-bold tabular-nums text-slate-900 dark:text-white hover:text-brand">
        {user.mobileNumber}
      </a>
    ) : (
      <span className="text-sm text-slate-400">—</span>
    )}
  </div>
);

const Email: React.FC<{ user: User }> = ({ user }) => (
  <div className="flex min-w-0 items-center gap-2">
    <Mail size={13} className="shrink-0 text-slate-400" />
    {user.email ? (
      <a
        href={`mailto:${user.email}`}
        className="min-w-0 break-all text-xs text-slate-500 dark:text-slate-400 hover:text-brand"
      >
        {user.email}
      </a>
    ) : (
      <span className="text-xs italic text-slate-400">No email</span>
    )}
  </div>
);

const RoleControl: React.FC<Pick<UserItemProps, 'user' | 'onChangeRole'> & { block?: boolean }> = ({ user, onChangeRole, block }) => {
  const [saving, setSaving] = useState(false);

  if (user.role === 'admin') return <Badge text="Admin" variant="purple" />;

  const change = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const role = e.target.value as UserRole;
    if (role === user.role) return;
    setSaving(true);
    try {
      await onChangeRole(user._id, role);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`flex items-center gap-2 ${block ? 'min-w-0 flex-1' : ''}`}>
      <div className={`relative ${block ? 'min-w-0 flex-1' : ''}`}>
        <select
          value={user.role}
          onChange={change}
          disabled={saving}
          aria-label={`Role for ${user.name || 'user'}`}
          className={`appearance-none cursor-pointer rounded-lg border border-blue-100 dark:border-blue-500/20 bg-blue-50 dark:bg-blue-500/10 py-2 pl-3 pr-8 text-xs font-bold text-blue-700 dark:text-blue-300 focus:outline-none focus:ring-1 focus:ring-brand disabled:opacity-50 ${block ? 'w-full' : ''}`}
        >
          {ASSIGNABLE_ROLES.map(({ value, label }) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-500" />
      </div>
      {saving && <span role="status" aria-label="Saving role" className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent" />}
    </div>
  );
};

const ACTION = 'inline-flex items-center justify-center rounded-lg border text-xs font-bold transition-colors';
const TONE = {
  block: 'bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 border-red-100 dark:border-red-500/20 hover:bg-red-100',
  unblock: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-500/20 hover:bg-emerald-100',
  addresses: 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-100 dark:border-indigo-500/20 hover:bg-indigo-100',
  edit: 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-200',
};

/** `card`: three equal touch targets. Table rows show icons only until there is room for text. */
const Actions: React.FC<UserItemProps & { card?: boolean }> = ({ user, card, onBlock, onUnblock, onManageAddresses, onEditProfile }) => {
  const active = user.isActive !== false;
  const buttons = [
    active
      ? { label: 'Block', Icon: ShieldOff, tone: TONE.block, run: onBlock }
      : { label: 'Unblock', Icon: Shield, tone: TONE.unblock, run: onUnblock },
    { label: 'Addresses', Icon: MapPin, tone: TONE.addresses, run: onManageAddresses },
    { label: 'Edit', Icon: Pencil, tone: TONE.edit, run: onEditProfile },
  ];
  return (
    <div className={card ? 'grid grid-cols-3 gap-2' : 'flex items-center justify-end gap-1.5'}>
      {buttons.map(({ label, Icon, tone, run }) => (
        <button
          key={label}
          type="button"
          onClick={() => run(user._id)}
          title={label}
          aria-label={`${label} ${user.name || 'user'}`}
          className={`${ACTION} ${tone} ${card ? 'min-h-11 min-w-0 flex-col gap-1 px-1 py-1.5 sm:flex-row sm:gap-1.5' : 'gap-1.5 p-2 2xl:px-3'}`}
        >
          <Icon size={14} className="shrink-0" />
          <span className={card ? '' : 'hidden 2xl:inline'}>{label}</span>
        </button>
      ))}
    </div>
  );
};

// ── Cards: phones, tablets and small laptops ────────────────────────────────

const UserCard: React.FC<UserItemProps> = (props) => {
  const { user } = props;
  return (
    <li className="flex flex-col rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1A1A1A] shadow-sm">
      <div className="flex items-start gap-3 p-3 sm:p-4">
        <Avatar user={user} />
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-bold leading-5 text-slate-900 dark:text-white">{user.name || '—'}</p>
          <p className="text-[11px] text-slate-400">Joined {joinedOn(user)}</p>
        </div>
        <div className="shrink-0"><StatusBadge user={user} /></div>
      </div>

      <div className="space-y-2 border-t border-slate-100 dark:border-white/5 px-3 sm:px-4 py-3">
        <PhoneLine user={user} />
        <Email user={user} />
      </div>

      <div className="mt-auto space-y-3 border-t border-slate-100 dark:border-white/5 p-3 sm:p-4">
        <div className="flex min-h-8 items-center gap-3">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Role</span>
          <RoleControl user={user} onChangeRole={props.onChangeRole} block />
        </div>
        <Actions {...props} card />
      </div>
    </li>
  );
};

// ── Table: wide screens ─────────────────────────────────────────────────────

const TH = 'px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap';
const TD = 'px-3 py-3 align-middle';

const UserRow: React.FC<UserItemProps> = (props) => {
  const { user } = props;
  return (
    <tr className="transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]">
      <td className={`${TD} pl-5`}>
        <div className="flex items-center gap-3">
          <Avatar user={user} />
          <p className="w-40 2xl:w-56 break-words text-sm font-bold text-slate-900 dark:text-white">{user.name || '—'}</p>
        </div>
      </td>
      {/* Takes the spare width; long emails wrap inside it. */}
      <td className={`${TD} w-full max-w-0 min-w-44`}>
        <div className="space-y-1">
          <PhoneLine user={user} />
          <Email user={user} />
        </div>
      </td>
      <td className={`${TD} whitespace-nowrap`}><RoleControl user={user} onChangeRole={props.onChangeRole} /></td>
      <td className={`${TD} whitespace-nowrap text-xs font-semibold text-slate-500 dark:text-slate-400`}>{joinedOn(user)}</td>
      <td className={`${TD} whitespace-nowrap`}><StatusBadge user={user} /></td>
      <td className={`${TD} pr-5`}><Actions {...props} /></td>
    </tr>
  );
};

// ── Layout switch ───────────────────────────────────────────────────────────

export const UserList: React.FC<UserHandlers & { users: User[] }> = ({ users, ...handlers }) => {
  // Same breakpoint as the orders list: the table needs this much room beside the sidebar.
  const wide = useMediaQuery('(min-width: 1360px)');

  if (!wide) {
    return (
      <ul className="grid grid-cols-1 gap-2 bg-slate-50 dark:bg-transparent p-2 sm:gap-3 sm:p-3 md:grid-cols-2">
        {users.map((user) => <UserCard key={user._id} user={user} {...handlers} />)}
      </ul>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="bg-slate-50/70 dark:bg-white/[0.02]">
          <tr className="border-b border-slate-100 dark:border-white/5">
            <th className={`${TH} pl-5`}>User</th>
            <th className={TH}>Contact</th>
            <th className={TH}>Role</th>
            <th className={TH}>Joined</th>
            <th className={TH}>Status</th>
            <th className={`${TH} pr-5 text-right`}>Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
          {users.map((user) => <UserRow key={user._id} user={user} {...handlers} />)}
        </tbody>
      </table>
    </div>
  );
};
