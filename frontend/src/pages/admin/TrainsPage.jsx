import { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Search, Filter, Edit, Trash2, Train,
  Users, BarChart3, Activity, ChevronRight,
} from 'lucide-react';
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from 'recharts';
import {
  getTrains,
  getTrainCapacity,
  getTrainCounts,
  createTrain,
  updateTrain,
  deleteTrain,
} from '../../api/trains.api';
import { getJourneys } from '../../api/journeys.api';
import { errorMessage } from '../../api/axios';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/Badge';
import { useAuthStore } from '../../store/authStore';
import { formatDate, formatDateTime, isPast } from '../../utils/formatDate';
import toast from 'react-hot-toast';

// ─── Constants ────────────────────────────────────────────────────────────────
const TYPE_OPTS   = [{ value: 'express', label: 'Express' }, { value: 'normal', label: 'Normal' }]; // PDF FR-13 types (DB values lowercase)
const STATUS_OPTS = [
  { value: 'active',      label: 'Active' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'delayed',     label: 'Delayed' },
  { value: 'inactive',    label: 'Inactive' },
];
const statusLabel = (status) => STATUS_OPTS.find((s) => s.value === status)?.label ?? status;

const TYPE_COLORS  = ['#00e5ff', '#f59e0b', '#a78bfa', '#34d399'];
const STATUS_COLORS = { active: '#34d399', maintenance: '#f59e0b', delayed: '#fb923c', inactive: '#f87171' };

const BLANK = { train_number: '', type: 'express', status: 'active', driver_name: '' };
const UPCOMING_LIMIT = 5;

const safeStr = (v) => (v == null || v === '' ? '—' : String(v));

// ─── Edit / Create Modal ──────────────────────────────────────────────────────
function TrainFormModal({ train, onSaved, onClose }) {
  const isEdit = !!train?.train_id;
  const [form, setForm] = useState({
    train_number: train.train_number ?? '',
    type:         train.type ?? BLANK.type,
    status:       train.status ?? BLANK.status,
    driver_name:  train.driver_name ?? '',
  });
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target.value }));

  const handleSave = async () => {
    if (!form.train_number.trim()) { toast.error('Train number is required'); return; }
    if (!form.driver_name.trim())  { toast.error('Driver name is required'); return; }
    setSaving(true);
    try {
      if (isEdit) await updateTrain(train.train_id, form);
      else        await createTrain(form);
      toast.success(`Train ${isEdit ? 'updated' : 'created'}`);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the train'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={isEdit ? 'Edit Train' : 'Add New Train'} size="md">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className="block text-slate-500 text-xs mb-1.5">Train Number</label>
          <input value={form.train_number} onChange={set('train_number')} placeholder="e.g. TR-101" className="input-glass w-full" />
        </div>

        <div>
          <label className="block text-slate-500 text-xs mb-1.5">Type</label>
          <select value={form.type} onChange={set('type')} className="input-glass w-full">
            {TYPE_OPTS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-slate-500 text-xs mb-1.5">Status</label>
          <select value={form.status} onChange={set('status')} className="input-glass w-full">
            {STATUS_OPTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>

        <div className="col-span-2">
          <label className="block text-slate-500 text-xs mb-1.5">Driver Name</label>
          <input value={form.driver_name} onChange={set('driver_name')} placeholder="e.g. Ahmed Kamal" className="input-glass w-full" />
        </div>
      </div>

      <div className="flex gap-3 mt-6">
        <button onClick={onClose} className="btn-navy flex-1 py-2.5 text-sm rounded-xl font-semibold">
          Cancel
        </button>
        <button onClick={handleSave} disabled={saving} className="btn-gold flex-1 py-2.5 text-sm rounded-xl font-bold">
          {saving ? 'Saving…' : 'SAVE TRAIN'}
        </button>
      </div>
    </Modal>
  );
}

// ─── Train Detail Modal ───────────────────────────────────────────────────────
function TrainDetailModal({ train, upcoming, capacity, onClose }) {
  const infoRow = (label, value) => (
    <div className="flex items-start justify-between py-2.5 border-b border-white/5 last:border-0">
      <span className="text-slate-500 text-xs uppercase tracking-wide">{label}</span>
      <span className="text-slate-200 text-sm font-medium text-right max-w-[55%]">{value}</span>
    </div>
  );

  return (
    <Modal isOpen onClose={onClose} title="Train Details" size="lg">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">

        <div>
          <div className="flex items-center gap-3 mb-5">
            <div className="w-12 h-12 rounded-xl bg-[rgba(0,229,255,0.08)] border border-[rgba(0,229,255,0.15)] flex items-center justify-center">
              <Train className="w-6 h-6 text-[#00e5ff]" />
            </div>
            <div>
              <div className="text-white font-bold text-lg leading-tight">{safeStr(train.train_number)}</div>
              <StatusBadge status={train.status} />
            </div>
          </div>

          <div className="bg-white/3 rounded-xl p-4 mb-4 border border-white/5">
            <p className="text-slate-500 text-xs uppercase tracking-widest mb-3">Train Info</p>
            {infoRow('Train ID',   safeStr(train.train_id))}
            {infoRow('Type',       <span className="capitalize">{safeStr(train.type)}</span>)}
            {infoRow('Driver',     safeStr(train.driver_name))}
            {infoRow('Created At', formatDate(train.created_at))}
          </div>

          <div className="bg-white/3 rounded-xl p-4 border border-white/5">
            <p className="text-slate-500 text-xs uppercase tracking-widest mb-3">Capacity</p>
            {infoRow('Carriages',   safeStr(capacity?.carriage_count))}
            {infoRow('Total Seats', safeStr(capacity?.total_capacity))}
          </div>
        </div>

        <div className="bg-white/3 rounded-xl p-4 border border-white/5 h-full">
          <p className="text-slate-500 text-xs uppercase tracking-widest mb-3">Upcoming Journeys</p>
          {upcoming.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-slate-600">
              <Activity className="w-8 h-8" />
              <p className="text-sm">No upcoming journeys</p>
            </div>
          ) : (
            <div className="space-y-3">
              {upcoming.slice(0, UPCOMING_LIMIT).map((j) => (
                <div key={j.journey_id} className="py-2.5 border-b border-white/5 last:border-0">
                  <div className="flex items-center gap-2 text-sm text-white font-semibold">
                    <span>{j.origin_station_name}</span>
                    <ChevronRight className="w-4 h-4 text-slate-600 flex-shrink-0" />
                    <span>{j.destination_station_name}</span>
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-slate-500 text-xs">{formatDateTime(j.departure_date_time)}</span>
                    <StatusBadge status={j.status} />
                  </div>
                </div>
              ))}
              {upcoming.length > UPCOMING_LIMIT && (
                <p className="text-slate-500 text-xs">+{upcoming.length - UPCOMING_LIMIT} more</p>
              )}
            </div>
          )}
        </div>

      </div>
    </Modal>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
function StatCard({ icon: Icon, label, value, accent = '#00e5ff' }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl p-4 border border-[rgba(0,229,255,0.08)] flex items-center gap-4"
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: `${accent}14`, border: `1px solid ${accent}30` }}
      >
        <Icon className="w-5 h-5" style={{ color: accent }} />
      </div>
      <div>
        <div className="text-slate-500 text-xs">{label}</div>
        <div className="text-white font-bold text-xl leading-tight">{value ?? '—'}</div>
      </div>
    </motion.div>
  );
}

const ChartTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass rounded-lg px-3 py-2 text-xs text-white border border-white/10" style={{ boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }}>
      <span className="font-semibold">{payload[0].payload.name}</span>: {payload[0].value}
    </div>
  );
};

// ─── Main Page ────────────────────────────────────────────────────────────────
export function TrainsPage() {
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin()); // PDF FR-13: train delete is Super-Admin only
  const [trains,    setTrains]    = useState([]);
  const [journeys,  setJourneys]  = useState([]);
  const [capacity,  setCapacity]  = useState([]);
  const [counts,    setCounts]    = useState(null);
  const [search,    setSearch]    = useState('');
  const [typeF,     setTypeF]     = useState('All');
  const [statusF,   setStatusF]   = useState('All');
  const [loading,   setLoading]   = useState(true);

  const [editModal,   setEditModal]   = useState(null);   // null | train obj
  const [detailModal, setDetailModal] = useState(null);   // null | train obj

  // Trains, stats and capacity all change together, so every mutation reloads them.
  const load = useCallback(() =>
    Promise.allSettled([getTrains(), getJourneys(), getTrainCapacity(), getTrainCounts()])
      .then(([tr, jr, cap, cnt]) => {
        if (tr.status === 'fulfilled') setTrains(tr.value);
        else toast.error(errorMessage(tr.reason, 'Could not load trains'));
        if (jr.status  === 'fulfilled') setJourneys(jr.value);
        if (cap.status === 'fulfilled') setCapacity(cap.value);
        if (cnt.status === 'fulfilled') setCounts(cnt.value);
      })
      .finally(() => setLoading(false)),
  []);

  useEffect(() => { load(); }, [load]);

  const capacityMap = useMemo(
    () => Object.fromEntries(capacity.map((c) => [c.train_id, c])),
    [capacity]
  );

  const upcomingFor = (trainId) =>
    journeys.filter((j) => j.train_id === trainId && j.status === 'scheduled' && !isPast(j.departure_date_time));

  const totalSeats = useMemo(
    () => capacity.reduce((s, c) => s + Number(c.total_capacity || 0), 0),
    [capacity]
  );

  const typePieData = useMemo(() =>
    (counts?.trainsTypeCounts ?? []).map((t, i) => ({
      name:  TYPE_OPTS.find((o) => o.value === t.type)?.label ?? t.type,
      value: Number(t.count),
      color: TYPE_COLORS[i % TYPE_COLORS.length],
    })),
  [counts]);

  const statusBarData = useMemo(() =>
    (counts?.trainsStatusCounts ?? []).map(s => ({
      name:  statusLabel(s.status),
      value: Number(s.count),
      fill:  STATUS_COLORS[s.status] ?? '#94a3b8',
    })),
  [counts]);

  const capacityBarData = useMemo(() =>
    capacity.slice(0, 10).map(c => ({
      name:  c.train_number,
      seats: Number(c.total_capacity || 0),
    })),
  [capacity]);

  const activeCount = counts?.trainsStatusCounts?.find((s) => s.status === 'active')?.count ?? 0;

  const filtered = useMemo(() => trains.filter(t => {
    const q  = search.toLowerCase();
    const matchS = !q || (t.train_number ?? '').toLowerCase().includes(q) || (t.driver_name ?? '').toLowerCase().includes(q);
    const matchT = typeF   === 'All' || t.type   === typeF;
    const matchSt = statusF === 'All' || t.status === statusF;
    return matchS && matchT && matchSt;
  }), [trains, search, typeF, statusF]);

  const handleSaved = () => {
    setEditModal(null);
    load();
  };

  const handleDelete = async (train) => {
    if (!window.confirm(`Delete train ${train.train_number}? This cannot be undone.`)) return;
    try {
      await deleteTrain(train.train_id);
      toast.success('Train deleted');
      load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the train'));
    }
  };

  return (
    <div className="p-6 space-y-6">

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[#00e5ff] text-xs font-bold uppercase tracking-widest mb-1">
            Egyptian Railways Admin
          </div>
          <h1 className="text-3xl font-black text-white" style={{ textShadow: '0 0 30px rgba(245,158,11,0.3)' }}>
            TRAIN MANAGEMENT
          </h1>
        </div>
        <button
          onClick={() => setEditModal(BLANK)}
          className="btn-gold px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> ADD TRAIN
        </button>
      </div>

      {/* ── Stat Cards ── */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard icon={Train}     label="Total Trains" value={trains.length}                 accent="#00e5ff" />
        <StatCard icon={Activity}  label="Active"       value={counts ? activeCount : '—'}    accent="#34d399" />
        <StatCard icon={Users}     label="Total Seats"  value={totalSeats.toLocaleString()}   accent="#f59e0b" />
        <StatCard icon={BarChart3} label="Fleet Types"  value={counts?.trainsTypeCounts?.length ?? '—'} accent="#a78bfa" />
      </div>

      {/* ── Charts row ── */}
      {!loading && (typePieData.length > 0 || capacityBarData.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">

          <div className="glass rounded-2xl p-5 border border-[rgba(0,229,255,0.08)]">
            <p className="text-slate-400 text-xs uppercase tracking-widest mb-4">Fleet by Type</p>
            <ResponsiveContainer width="100%" height={180}>
              <PieChart>
                <Pie data={typePieData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={75} paddingAngle={3}>
                  {typePieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} stroke="transparent" />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
              {typePieData.map((d) => (
                <span key={d.name} className="flex items-center gap-1.5 text-xs text-slate-400">
                  <span className="w-2 h-2 rounded-full" style={{ background: d.color }} />
                  {d.name} ({d.value})
                </span>
              ))}
            </div>
          </div>

          <div className="glass rounded-2xl p-5 border border-[rgba(0,229,255,0.08)]">
            <p className="text-slate-400 text-xs uppercase tracking-widest mb-4">Fleet by Status</p>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={statusBarData} barSize={28}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} width={24} />
                <Tooltip cursor={{ fill: 'rgba(255,255,255,0.03)' }} content={<ChartTooltip />} />
                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                  {statusBarData.map((d) => (
                    <Cell key={d.name} fill={d.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="glass rounded-2xl p-5 border border-[rgba(0,229,255,0.08)]">
            <p className="text-slate-400 text-xs uppercase tracking-widest mb-4">Seats per Train</p>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={capacityBarData} barSize={14}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 9 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} width={28} />
                <Tooltip cursor={{ fill: 'rgba(255,255,255,0.03)' }} content={<ChartTooltip />} />
                <Bar dataKey="seats" fill="#00e5ff" radius={[4, 4, 0, 0]} fillOpacity={0.85} />
              </BarChart>
            </ResponsiveContainer>
          </div>

        </div>
      )}

      {/* ── Filters ── */}
      <div className="glass rounded-2xl p-4 border border-[rgba(0,229,255,0.08)] flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search by number or driver…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="input-glass pl-10 h-9 text-sm w-full"
          />
        </div>

        <select value={typeF} onChange={e => setTypeF(e.target.value)} className="input-glass h-9 text-sm w-36">
          <option value="All">All Types</option>
          {TYPE_OPTS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>

        <select value={statusF} onChange={e => setStatusF(e.target.value)} className="input-glass h-9 text-sm w-40">
          <option value="All">All Status</option>
          {STATUS_OPTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>

        <button
          onClick={() => { setSearch(''); setTypeF('All'); setStatusF('All'); }}
          className="btn-cyan h-9 px-4 text-sm rounded-xl flex items-center gap-2"
        >
          <Filter className="w-4 h-4" /> Reset
        </button>
      </div>

      {/* ── Table ── */}
      <div className="glass rounded-2xl border border-[rgba(0,229,255,0.08)] overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-slate-600 text-sm animate-pulse">Loading trains…</div>
        ) : (
          <table className="w-full table-glass">
            <thead>
              <tr>
                <th className="text-left">TRAIN NO.</th>
                <th className="text-left">TYPE</th>
                <th className="text-left">STATUS</th>
                <th className="text-left">DRIVER</th>
                <th className="text-left">CAPACITY</th>
                <th className="text-left">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence>
                {filtered.map((t, i) => {
                  const cap = capacityMap[t.train_id];
                  const seats = Number(cap?.total_capacity || 0);

                  return (
                    <motion.tr
                      key={t.train_id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.03 }}
                    >
                      <td>
                        <button onClick={() => setDetailModal(t)} className="flex items-center gap-2.5 group">
                          <div className="w-8 h-8 rounded-lg bg-[rgba(0,229,255,0.08)] border border-[rgba(0,229,255,0.12)] flex items-center justify-center">
                            <Train className="w-4 h-4 text-[#00e5ff]" />
                          </div>
                          <span className="text-white font-semibold group-hover:text-[#00e5ff] transition-colors">
                            {safeStr(t.train_number)}
                          </span>
                        </button>
                      </td>

                      <td><span className="text-slate-400 text-sm capitalize">{safeStr(t.type)}</span></td>

                      <td><StatusBadge status={t.status} /></td>

                      <td><span className="text-slate-300 text-sm">{safeStr(t.driver_name)}</span></td>

                      <td>
                        {seats > 0 ? (
                          <div>
                            <span className="text-slate-300 text-sm">{seats} seats</span>
                            <span className="text-slate-600 text-xs ml-1.5">· {cap.carriage_count} cars</span>
                          </div>
                        ) : (
                          <span className="text-slate-600 text-xs">—</span>
                        )}
                      </td>

                      <td>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setEditModal(t)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all"
                            style={{ background: 'rgba(0,229,255,0.08)', border: '1px solid rgba(0,229,255,0.2)', color: '#00e5ff' }}
                          >
                            <Edit className="w-3 h-3" /> Edit
                          </button>
                          {isSuperAdmin && (
                            <button
                              onClick={() => handleDelete(t)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all"
                              style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171' }}
                            >
                              <Trash2 className="w-3 h-3" /> Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-16 text-slate-600">
                    {trains.length === 0 ? 'No trains yet' : 'No trains match your filters'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {editModal !== null && (
        <TrainFormModal
          train={editModal}
          onSaved={handleSaved}
          onClose={() => setEditModal(null)}
        />
      )}

      {detailModal !== null && (
        <TrainDetailModal
          train={detailModal}
          upcoming={upcomingFor(detailModal.train_id)}
          capacity={capacityMap[detailModal.train_id]}
          onClose={() => setDetailModal(null)}
        />
      )}
    </div>
  );
}
