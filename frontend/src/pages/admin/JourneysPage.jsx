import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, Edit, Trash2, Train } from 'lucide-react';
import { getJourneys, createJourney, updateJourney, deleteJourney } from '../../api/journeys.api';
import { getTrains } from '../../api/trains.api';
import { getRoutesWithDetails } from '../../api/routes.api';
import { errorMessage } from '../../api/axios';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/Badge';
import { Pagination } from '../../components/ui/Pagination';
import { usePagination } from '../../hooks/usePagination';
import { useAuthStore } from '../../store/authStore';
import { formatDateTime, isPast, toDateTimeInput } from '../../utils/formatDate';
import toast from 'react-hot-toast';

const PAGE_SIZE = 20;

const STATUSES = ['scheduled', 'active', 'completed', 'cancelled'];

const BLANK_FORM = {
  train_id:            '',
  route_id:            '',
  departure_date_time: '',
  arrival_date_time:   '',
  status:              'scheduled',
};

const journeyToForm = (journey) => ({
  train_id:            journey.train_id,
  route_id:            journey.route_id,
  departure_date_time: toDateTimeInput(journey.departure_date_time),
  arrival_date_time:   toDateTimeInput(journey.arrival_date_time),
  status:              journey.status,
});

// The server only updates schedule and status, so an edit sends just the fields that changed.
const EDITABLE_FIELDS = ['departure_date_time', 'arrival_date_time', 'status'];
const changedFields = (form, initial) =>
  Object.fromEntries(EDITABLE_FIELDS.filter((key) => form[key] !== initial[key]).map((key) => [key, form[key]]));

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-slate-500 text-xs mb-1.5">{label}</label>
      {children}
    </div>
  );
}

function JourneyModal({ journey, trains, routes, onSaved, onClose }) {
  const isEdit = !!journey?.journey_id;
  const [initial] = useState(() => (isEdit ? journeyToForm(journey) : BLANK_FORM));
  const [form, setForm]     = useState(initial);
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSave = async () => {
    if (!isEdit && !form.train_id) { toast.error('Select a train'); return; }
    if (!isEdit && !form.route_id) { toast.error('Select a route'); return; }
    if (!form.departure_date_time || !form.arrival_date_time) { toast.error('Departure and arrival are required'); return; }

    const changes = isEdit ? changedFields(form, initial) : null;
    if (isEdit && Object.keys(changes).length === 0) { onClose(); return; }

    setSaving(true);
    try {
      if (isEdit) {
        await updateJourney(journey.journey_id, changes);
      } else {
        await createJourney({ ...form, train_id: Number(form.train_id), route_id: Number(form.route_id) });
      }
      toast.success(`Journey ${isEdit ? 'updated' : 'created'}`);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the journey'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={isEdit ? 'Edit Journey' : 'Add Journey'} size="md">
      <div className="space-y-3">
        {isEdit ? (
          // Train and route are fixed once a journey exists; only the schedule and status can change.
          <div className="p-3 rounded-xl bg-white/5 border border-[rgba(0,229,255,0.08)] text-xs text-slate-400 space-y-1">
            <p><span className="text-slate-500">Train:</span> {journey.train_number} <span className="capitalize">({journey.train_type})</span></p>
            <p><span className="text-slate-500">Route:</span> {journey.route_name} — {journey.origin_station_name} → {journey.destination_station_name}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Train">
              <select value={form.train_id} onChange={set('train_id')} className="input-glass">
                <option value="">Select train…</option>
                {trains.map((t) => (
                  <option key={t.train_id} value={t.train_id}>{t.train_number} ({t.status})</option>
                ))}
              </select>
            </Field>
            <Field label="Route">
              <select value={form.route_id} onChange={set('route_id')} className="input-glass">
                <option value="">Select route…</option>
                {routes.map((r) => (
                  <option key={r.route_id} value={r.route_id}>{r.route_name} ({r.origin_station} → {r.destination_station})</option>
                ))}
              </select>
            </Field>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Departure">
            <input type="datetime-local" value={form.departure_date_time} onChange={set('departure_date_time')} className="input-glass" />
          </Field>
          <Field label="Arrival">
            <input type="datetime-local" value={form.arrival_date_time} onChange={set('arrival_date_time')} className="input-glass" />
          </Field>
        </div>

        <Field label="Status">
          <select value={form.status} onChange={set('status')} className="input-glass capitalize">
            {STATUSES.map((s) => (
              <option key={s} value={s} className="capitalize">{s}</option>
            ))}
          </select>
        </Field>
      </div>

      <div className="flex gap-3 mt-6">
        <button onClick={onClose} className="btn-navy flex-1 py-2.5 text-sm rounded-xl">
          Cancel
        </button>
        <button onClick={handleSave} disabled={saving} className="btn-gold flex-1 py-2.5 text-sm rounded-xl font-bold">
          {saving ? 'Saving…' : 'Save Journey'}
        </button>
      </div>
    </Modal>
  );
}

// A scheduled journey keeps that status after it leaves, so the time decides
const displayStatus = (journey) =>
  journey.status === 'scheduled' && isPast(journey.departure_date_time) ? 'departed' : journey.status;

export function JourneysPage() {
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin()); // PDF FR-17: edit/delete are Super Admin only
  const [journeys, setJourneys] = useState([]);
  const [trains, setTrains]     = useState([]);
  const [routes, setRoutes]     = useState([]);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState('');
  const [modal, setModal]       = useState(null); // null | BLANK_FORM | journey row

  const loadJourneys = useCallback(() =>
    getJourneys()
      .then(setJourneys)
      .catch((err) => toast.error(errorMessage(err, 'Could not load journeys')))
      .finally(() => setLoading(false)),
  []);

  useEffect(() => {
    loadJourneys();
    getTrains().then(setTrains).catch((err) => toast.error(errorMessage(err, 'Could not load trains')));
    getRoutesWithDetails().then(setRoutes).catch((err) => toast.error(errorMessage(err, 'Could not load routes')));
  }, [loadJourneys]);

  const handleSaved = () => {
    setModal(null);
    loadJourneys();
  };

  const handleDelete = async (journey) => {
    if (!window.confirm(`Delete journey #${journey.journey_id} (${journey.route_name})? This cannot be undone.`)) return;
    try {
      await deleteJourney(journey.journey_id);
      toast.success('Journey deleted');
      loadJourneys();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the journey'));
    }
  };

  const q = search.toLowerCase();
  const filtered = journeys.filter((j) =>
    [j.train_number, displayStatus(j), j.route_name, j.origin_station_name, j.destination_station_name]
      .some((value) => (value ?? '').toLowerCase().includes(q)));
  const pager = usePagination(filtered, PAGE_SIZE);

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="text-[#00e5ff] text-xs font-bold uppercase tracking-widest mb-1">Admin Panel</div>
          <h1 className="text-3xl font-black text-white">JOURNEY MANAGEMENT</h1>
        </div>
        <button
          onClick={() => setModal(BLANK_FORM)}
          className="btn-gold px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> ADD JOURNEY
        </button>
      </div>

      <div className="glass rounded-2xl p-4 mb-5 border border-[rgba(0,229,255,0.08)] flex gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search by train, route, station or status…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="input-glass pl-10 h-9 text-sm"
          />
        </div>
      </div>

      <div className="glass rounded-2xl border border-[rgba(0,229,255,0.08)] overflow-hidden">
        <table className="w-full table-glass">
          <thead>
            <tr>
              <th className="text-left">TRAIN</th>
              <th className="text-left">ROUTE</th>
              <th className="text-left">DEPARTURE</th>
              <th className="text-left">ARRIVAL</th>
              <th className="text-left">STATUS</th>
              <th className="text-left">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="text-center text-slate-500 py-10">Loading…</td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center text-slate-500 py-10">
                  {journeys.length === 0 ? 'No journeys yet.' : 'No journeys match your search.'}
                </td>
              </tr>
            ) : (
              <AnimatePresence>
                {pager.pageItems.map((j, i) => (
                  <motion.tr
                    key={j.journey_id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                  >
                    <td>
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[rgba(0,229,255,0.08)] border border-[rgba(0,229,255,0.12)] flex items-center justify-center">
                          <Train className="w-4 h-4 text-[#00e5ff]" />
                        </div>
                        <div>
                          <span className="text-white font-semibold block leading-tight">{j.train_number}</span>
                          <span className="text-slate-500 text-xs capitalize">{j.train_type} · train {j.train_status}</span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="text-slate-300 text-sm block">{j.route_name}</span>
                      <span className="text-slate-500 text-xs">{j.origin_station_name} → {j.destination_station_name}</span>
                    </td>

                    <td><span className="text-slate-400 text-sm">{formatDateTime(j.departure_date_time)}</span></td>
                    <td><span className="text-slate-400 text-sm">{formatDateTime(j.arrival_date_time)}</span></td>
                    <td><StatusBadge status={displayStatus(j)} /></td>

                    <td>
                      {isSuperAdmin ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setModal(j)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"
                            style={{ background: 'rgba(0,229,255,0.08)', border: '1px solid rgba(0,229,255,0.2)', color: '#00e5ff' }}
                          >
                            <Edit className="w-3 h-3" /> Edit
                          </button>
                          <button
                            onClick={() => handleDelete(j)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"
                            style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171' }}
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-600 text-xs">View only</span>
                      )}
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            )}
          </tbody>
        </table>
      </div>
      <Pagination {...pager} />

      {modal !== null && (
        <JourneyModal
          journey={modal}
          trains={trains}
          routes={routes}
          onSaved={handleSaved}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
