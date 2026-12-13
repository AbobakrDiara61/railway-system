import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, Trash2, Train, Armchair, Edit } from 'lucide-react';
import { getCarriages, createCarriage, updateCarriage, deleteCarriage } from '../../api/carriages.api';
import { getTrains } from '../../api/trains.api';
import { errorMessage } from '../../api/axios';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';
import toast from 'react-hot-toast';

// PDF FR-14 classes (DB values lowercase) and their badge colours.
const CLASSES = [
  { value: 'economy',  label: 'Economy',  variant: 'default' },
  { value: 'business', label: 'Business', variant: 'success' },
  { value: 'first',    label: 'First',    variant: 'gold' },
];
const classInfo = (value) => CLASSES.find((c) => c.value === value) ?? { label: value ?? '—', variant: 'default' };

const MAX_CAPACITY = 500; // backend MAX_CARRIAGE_CAPACITY

const BLANK_FORM = {
  carriage_number: '',
  train_id: '',
  class: 'economy',
  capacity: 48,
};

// `carriage` is null for a new one. When editing, the train and capacity stay as they
// are: the seats were generated from the capacity and may already be booked.
function CarriageModal({ carriage, trains, onSaved, onClose }) {
  const isEdit = Boolean(carriage);
  const [form, setForm]     = useState(() => (isEdit
    ? { carriage_number: carriage.carriage_number, train_id: String(carriage.train_id), class: carriage.class, capacity: carriage.capacity }
    : BLANK_FORM));
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSave = async () => {
    const capacity = Number(form.capacity);
    if (!form.carriage_number.trim()) { toast.error('Carriage number is required'); return; }
    if (!form.train_id)               { toast.error('Select a train'); return; }
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_CAPACITY) {
      toast.error(`Capacity must be a whole number between 1 and ${MAX_CAPACITY}`);
      return;
    }

    setSaving(true);
    try {
      if (isEdit) {
        await updateCarriage(carriage.carriage_id, { carriage_number: form.carriage_number.trim(), class: form.class });
        toast.success('Carriage updated');
      } else {
        await createCarriage({ ...form, train_id: Number(form.train_id), capacity });
        toast.success('Carriage created');
      }
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, isEdit ? 'Could not update the carriage' : 'Could not create the carriage'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={isEdit ? 'Edit Carriage' : 'Add Carriage'} size="sm">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-slate-500 text-xs mb-1.5">Carriage No.</label>
            <input
              value={form.carriage_number}
              onChange={set('carriage_number')}
              placeholder="e.g. A1"
              className="input-glass font-mono"
            />
          </div>
          <div>
            <label className="block text-slate-500 text-xs mb-1.5">Capacity</label>
            <input
              type="number"
              min={1}
              max={MAX_CAPACITY}
              value={form.capacity}
              onChange={set('capacity')}
              disabled={isEdit}
              title={isEdit ? 'Seats were generated from the capacity, so it cannot change' : undefined}
              className="input-glass disabled:opacity-50"
            />
          </div>
        </div>

        <div>
          <label className="block text-slate-500 text-xs mb-1.5">Train</label>
          <select value={form.train_id} onChange={set('train_id')} disabled={isEdit}
            title={isEdit ? 'A carriage stays with its train' : undefined} className="input-glass disabled:opacity-50">
            <option value="">Select a train…</option>
            {trains.map((t) => (
              <option key={t.train_id} value={t.train_id}>{t.train_number}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-slate-500 text-xs mb-1.5">Class</label>
          <select value={form.class} onChange={set('class')} className="input-glass">
            {CLASSES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex gap-3 mt-6">
        <button onClick={onClose} className="btn-navy flex-1 py-2.5 text-sm rounded-xl">
          Cancel
        </button>
        <button onClick={handleSave} disabled={saving} className="btn-gold flex-1 py-2.5 text-sm rounded-xl font-bold">
          {saving ? 'Saving…' : 'Save Carriage'}
        </button>
      </div>
    </Modal>
  );
}

export function CarriagesPage() {
  const [carriages, setCarriages] = useState([]);
  const [trains,    setTrains]    = useState([]);
  const [search,    setSearch]    = useState('');
  const [classF,    setClassF]    = useState('all');
  const [modal,     setModal]     = useState(null); // null | 'new' | the carriage being edited
  const [loading,   setLoading]   = useState(true);

  const loadCarriages = useCallback(() =>
    getCarriages()
      .then(setCarriages)
      .catch((err) => toast.error(errorMessage(err, 'Could not load carriages')))
      .finally(() => setLoading(false)),
  []);

  useEffect(() => {
    loadCarriages();
    getTrains().then(setTrains).catch((err) => toast.error(errorMessage(err, 'Could not load trains')));
  }, [loadCarriages]);

  const query = search.toLowerCase();
  const filtered = carriages.filter((c) => {
    const matchSearch =
      (c.train_number ?? '').toLowerCase().includes(query) ||
      (c.carriage_number ?? '').toLowerCase().includes(query);
    const matchClass = classF === 'all' || c.class === classF;
    return matchSearch && matchClass;
  });

  const handleSaved = () => {
    setModal(null);
    loadCarriages();
  };

  const handleDelete = async (carriage) => {
    if (!window.confirm(`Delete carriage ${carriage.carriage_number} of train ${carriage.train_number}? Its seats are removed too.`)) return;
    try {
      await deleteCarriage(carriage.carriage_id);
      toast.success('Carriage deleted');
      loadCarriages();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the carriage'));
    }
  };

  const totalSeats    = carriages.reduce((s, c) => s + (Number(c.capacity) || 0), 0);
  const trainsCovered = new Set(carriages.map((c) => c.train_id)).size;

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="text-[#00e5ff] text-xs font-bold uppercase tracking-widest mb-1">
            Admin Panel
          </div>
          <h1 className="text-3xl font-black text-white">CARRIAGE MANAGEMENT</h1>
        </div>
        <button
          onClick={() => setModal('new')}
          className="btn-gold px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> ADD CARRIAGE
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4 mb-6">
        {[
          { label: 'Total Carriages',   value: carriages.length,            color: '#00e5ff' },
          { label: 'Total Seats',       value: totalSeats.toLocaleString(), color: '#f59e0b' },
          { label: 'Trains Configured', value: trainsCovered,               color: '#4ade80' },
        ].map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.07 }}
            className="glass rounded-xl p-4 border border-[rgba(0,229,255,0.08)]"
          >
            <div className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-1">
              {s.label}
            </div>
            <div className="text-3xl font-black" style={{ color: s.color }}>
              {s.value}
            </div>
          </motion.div>
        ))}
      </div>

      <div className="glass rounded-2xl p-4 mb-5 border border-[rgba(0,229,255,0.08)] flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-40">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search by carriage or train…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-glass pl-10 h-9 text-sm"
          />
        </div>
        <select
          value={classF}
          onChange={(e) => setClassF(e.target.value)}
          className="input-glass h-9 text-sm w-44"
        >
          <option value="all">All Classes</option>
          {CLASSES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </div>

      <div className="glass rounded-2xl border border-[rgba(0,229,255,0.08)] overflow-hidden">
        <table className="w-full table-glass">
          <thead>
            <tr>
              <th className="text-left">CARRIAGE</th>
              <th className="text-left">TRAIN</th>
              <th className="text-left">CLASS</th>
              <th className="text-left">CAPACITY</th>
              <th className="text-left">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="text-center py-12 text-slate-500">
                  Loading carriages…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center py-12 text-slate-600">
                  {carriages.length === 0 ? 'No carriages yet' : 'No carriages match your filters'}
                </td>
              </tr>
            ) : (
              <AnimatePresence>
                {filtered.map((c, i) => {
                  const cls = classInfo(c.class);
                  return (
                    <motion.tr
                      key={c.carriage_id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ delay: i * 0.04 }}
                    >
                      <td>
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-[rgba(168,85,247,0.10)] border border-[rgba(168,85,247,0.20)] flex items-center justify-center">
                            <Armchair className="w-4 h-4 text-[#c084fc]" />
                          </div>
                          <span className="text-white font-mono font-bold">{c.carriage_number}</span>
                        </div>
                      </td>

                      <td>
                        <div className="flex items-center gap-1.5 text-slate-300 text-sm">
                          <Train className="w-3.5 h-3.5 text-[#00e5ff]" />
                          {c.train_number}
                        </div>
                      </td>

                      <td><Badge variant={cls.variant}>{cls.label}</Badge></td>

                      <td>
                        <div className="flex items-center gap-1.5">
                          <span className="text-white font-bold">{c.capacity}</span>
                          <span className="text-slate-600 text-xs">seats</span>
                        </div>
                      </td>

                      <td className="flex gap-2">
                        <button
                          onClick={() => setModal(c)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all"
                          style={{ background: 'rgba(0,229,255,0.08)', border: '1px solid rgba(0,229,255,0.2)', color: '#00e5ff' }}
                        >
                          <Edit className="w-3 h-3" /> Edit
                        </button>
                        <button
                          onClick={() => handleDelete(c)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all"
                          style={{
                            background: 'rgba(239,68,68,0.08)',
                            border:     '1px solid rgba(239,68,68,0.2)',
                            color:      '#f87171',
                          }}
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            )}
          </tbody>
        </table>
      </div>

      {modal && (
        <CarriageModal
          carriage={modal === 'new' ? null : modal}
          trains={trains}
          onSaved={handleSaved}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
