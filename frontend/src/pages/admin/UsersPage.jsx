import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Trash2, User, RefreshCw, MapPin, Phone, CreditCard, Calendar, Mail, Globe } from 'lucide-react';
import { deleteUserById, getUsers } from '../../api/users.api';
import { errorMessage } from '../../api/axios';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/Badge';
import { useAuthStore } from '../../store/authStore';
import { formatDate } from '../../utils/formatDate';
import toast from 'react-hot-toast';

const ROLE_FILTERS = [
  { value: 'all',         label: 'All Roles' },
  { value: 'passenger',   label: 'Passenger' },
  { value: 'admin',       label: 'Admin' },
  { value: 'super_admin', label: 'Super Admin' },
];

const displayName = (u) => u.full_name || `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || 'Unknown';

function UserAvatar({ name, size = 'md' }) {
  const dim = size === 'md' ? 'w-8 h-8 text-sm' : 'w-14 h-14 text-xl';
  const initial = name?.trim()?.[0]?.toUpperCase();

  return (
    <div
      className={`${dim} rounded-full flex items-center justify-center font-bold flex-shrink-0`}
      style={{
        background: 'rgba(0,229,255,0.10)',
        color: '#00e5ff',
        border: '1px solid rgba(0,229,255,0.20)',
      }}
    >
      {initial ?? <User className="w-4 h-4" />}
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-white/5 last:border-0">
      <div className="mt-0.5 text-[#00e5ff] opacity-70">
        <Icon className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-0.5">{label}</div>
        <div className="text-slate-200 text-sm break-words">{value}</div>
      </div>
    </div>
  );
}

function DeleteButton({ onClick, className = '', children }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-lg font-semibold flex items-center gap-1 transition-all hover:brightness-125 ${className}`}
      style={{
        background: 'rgba(239,68,68,0.08)',
        border: '1px solid rgba(239,68,68,0.2)',
        color: '#f87171',
      }}
    >
      <Trash2 className="w-3 h-3" /> {children}
    </button>
  );
}

function UserDetailModal({ user, canDelete, onClose, onDelete }) {
  const fullAddress = [user.street, user.building, user.city].filter(Boolean).join(', ');

  return (
    <Modal isOpen onClose={onClose} title="User Details" size="md">
      <div className="flex items-center gap-4 mb-6 pb-5 border-b border-white/8">
        <UserAvatar name={displayName(user)} size="lg" />
        <div className="min-w-0">
          <h3 className="text-white font-bold text-lg leading-tight">{displayName(user)}</h3>
          <div className="flex items-center gap-2 mt-1">
            <StatusBadge status={user.role} />
          </div>
        </div>
      </div>

      <div className="space-y-0 mb-6">
        <InfoRow icon={Mail}       label="Email"         value={user.email} />
        <InfoRow icon={Phone}      label="Phone"         value={user.phone} />
        <InfoRow icon={Calendar}   label="Date of Birth" value={user.birth_date && formatDate(user.birth_date)} />
        <InfoRow icon={CreditCard} label="National ID"   value={user.national_id} />
        <InfoRow icon={Globe}      label="Passport"      value={user.passport_number} />
        <InfoRow icon={MapPin}     label="Address"       value={fullAddress} />
        <InfoRow icon={Calendar}   label="Member Since"  value={user.created_at && formatDate(user.created_at)} />
      </div>

      {canDelete && (
        <DeleteButton onClick={() => onDelete(user)} className="w-full justify-center gap-2 py-2.5 text-sm rounded-xl">
          Delete Account
        </DeleteButton>
      )}
    </Modal>
  );
}

export function UsersPage() {
  const currentUser  = useAuthStore((s) => s.user);
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin());
  const [users,    setUsers]    = useState([]);
  const [search,   setSearch]   = useState('');
  const [roleF,    setRoleF]    = useState('all');
  const [loading,  setLoading]  = useState(true);
  const [selected, setSelected] = useState(null);

  const fetchUsers = useCallback(() => {
    setLoading(true);
    getUsers()
      .then(setUsers)
      .catch((err) => toast.error(errorMessage(err, 'Could not load users')))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  // Mirrors the server rules: nobody deletes themselves here, and only a
  // Super Admin may delete another admin account.
  const canDelete = (u) =>
    u.user_id !== currentUser?.user_id && (u.role === 'passenger' || isSuperAdmin);

  const q = search.toLowerCase();
  const filtered = users.filter((u) => {
    const matchSearch = displayName(u).toLowerCase().includes(q) || (u.email ?? '').toLowerCase().includes(q);
    const matchRole = roleF === 'all' || u.role === roleF;
    return matchSearch && matchRole;
  });

  const handleDelete = async (user) => {
    if (!window.confirm(`Delete ${displayName(user)} (${user.email})? Their bookings are deleted too. This cannot be undone.`)) return;
    try {
      await deleteUserById(user.user_id);
      toast.success('User deleted');
      setSelected(null);
      fetchUsers();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the user'));
    }
  };

  const countRole = (role) => users.filter((u) => u.role === role).length;
  const STATS = [
    { label: 'Total Users',  value: users.length,              color: '#00e5ff' },
    { label: 'Admins',       value: countRole('admin'),        color: '#f59e0b' },
    { label: 'Passengers',   value: countRole('passenger'),    color: '#4ade80' },
    { label: 'Super Admins', value: countRole('super_admin'),  color: '#a78bfa' },
  ];

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="text-[#00e5ff] text-xs font-bold uppercase tracking-widest mb-1">Admin Panel</div>
          <h1 className="text-3xl font-black text-white">USER MANAGEMENT</h1>
        </div>
        <button
          onClick={fetchUsers}
          className="btn-cyan px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {STATS.map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.07 }}
            className="glass rounded-xl p-4 border border-[rgba(0,229,255,0.08)]"
          >
            <div className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-1">{s.label}</div>
            <div className="text-3xl font-black" style={{ color: s.color }}>{s.value}</div>
          </motion.div>
        ))}
      </div>

      <div className="glass rounded-2xl p-4 mb-5 border border-[rgba(0,229,255,0.08)] flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search by name or email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="input-glass pl-10 h-9 text-sm"
          />
        </div>
        <select
          value={roleF}
          onChange={e => setRoleF(e.target.value)}
          className="input-glass h-9 text-sm w-40"
        >
          {ROLE_FILTERS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>

      <div className="glass rounded-2xl border border-[rgba(0,229,255,0.08)] overflow-hidden">
        <table className="w-full table-glass">
          <thead>
            <tr>
              <th className="text-left">USER</th>
              <th className="text-left">EMAIL</th>
              <th className="text-left">PHONE</th>
              <th className="text-left">ROLE</th>
              <th className="text-left">CITY</th>
              <th className="text-left">JOINED</th>
              <th className="text-left">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {loading && users.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-12 text-slate-600">Loading…</td></tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-12 text-slate-600">
                  {users.length === 0 ? 'No users yet' : 'No users match your filters'}
                </td>
              </tr>
            ) : (
              <AnimatePresence>
                {filtered.map((u, i) => (
                  <motion.tr
                    key={u.user_id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className="cursor-pointer hover:bg-white/[0.02] transition-colors"
                    onClick={() => setSelected(u)}
                  >
                    <td>
                      <div className="flex items-center gap-2.5">
                        <UserAvatar name={displayName(u)} />
                        <span className="text-white font-semibold">{displayName(u)}</span>
                      </div>
                    </td>
                    <td><span className="text-slate-400 text-sm">{u.email}</span></td>
                    <td><span className="text-slate-400 text-sm">{u.phone || '—'}</span></td>
                    <td><StatusBadge status={u.role} /></td>
                    <td><span className="text-slate-300 text-sm">{u.city || '—'}</span></td>
                    <td><span className="text-slate-500 text-sm">{formatDate(u.created_at)}</span></td>
                    <td onClick={e => e.stopPropagation()}>
                      {canDelete(u) ? (
                        <DeleteButton onClick={() => handleDelete(u)} className="px-3 py-1.5 text-xs">
                          Delete
                        </DeleteButton>
                      ) : (
                        <span className="text-slate-600 text-xs">
                          {u.user_id === currentUser?.user_id ? 'You' : 'Super Admin only'}
                        </span>
                      )}
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <UserDetailModal
          user={selected}
          canDelete={canDelete(selected)}
          onClose={() => setSelected(null)}
          onDelete={handleDelete}
        />
      )}
    </div>
  );
}
