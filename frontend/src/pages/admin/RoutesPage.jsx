import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, Trash2, MapPin, ArrowRight, Edit } from 'lucide-react';
import { getRoutesWithDetails, createRoute, updateRoute, deleteRoute } from '../../api/routes.api';
import { getStations } from '../../api/stations.api';
import { errorMessage } from '../../api/axios';
import { Modal } from '../../components/ui/Modal';
import toast from 'react-hot-toast';

const BLANK = { route_name: '', origin_station_id: '', destination_station_id: '', distance_km: '' };

function StationSelect({ label, value, onChange, stations, excludeId, disabled }) {
  return (
    <div>
      <label className="block text-slate-500 text-xs mb-1.5">{label}</label>
      <select value={value} onChange={onChange} disabled={disabled}
        title={disabled ? 'Journeys and tickets refer to these stations, so they stay fixed' : undefined}
        className="input-glass disabled:opacity-50">
        <option value="">Select station…</option>
        {stations
          .filter((s) => String(s.station_id) !== String(excludeId))
          .map((s) => (
            <option key={s.station_id} value={s.station_id}>{s.station_name} ({s.city})</option>
          ))}
      </select>
    </div>
  );
}

// `route` is null for a new one. When editing, only the name and the distance change:
// the stations stay fixed because journeys and their tickets refer to them.
function RouteModal({ route, stations, onSaved, onClose }) {
  const isEdit = Boolean(route);
  const [form, setForm]     = useState(() => (isEdit
    ? { route_name: route.route_name, origin_station_id: String(route.origin_station_id),
        destination_station_id: String(route.destination_station_id), distance_km: String(Number(route.distance_km)) }
    : BLANK));
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSave = async () => {
    const distance = Number(form.distance_km);
    if (!form.route_name.trim()) { toast.error('Route name is required'); return; }
    if (!form.origin_station_id || !form.destination_station_id) { toast.error('Select origin and destination'); return; }
    if (form.origin_station_id === form.destination_station_id) { toast.error('Origin and destination must be different'); return; }
    if (!(distance > 0)) { toast.error('Distance must be a positive number'); return; }

    setSaving(true);
    try {
      if (isEdit) {
        await updateRoute(route.route_id, { route_name: form.route_name.trim(), distance_km: distance });
        toast.success('Route updated');
      } else {
        await createRoute({
          route_name:             form.route_name.trim(),
          origin_station_id:      Number(form.origin_station_id),
          destination_station_id: Number(form.destination_station_id),
          distance_km:            distance,
        });
        toast.success('Route created');
      }
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, isEdit ? 'Could not update the route' : 'Could not create the route'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={isEdit ? 'Edit Route' : 'Add New Route'} size="md">
      <div className="space-y-3">
        <div>
          <label className="block text-slate-500 text-xs mb-1.5">Route Name</label>
          <input value={form.route_name} onChange={set('route_name')} placeholder="e.g. Cairo–Alexandria Main" className="input-glass" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <StationSelect label="Origin Station" value={form.origin_station_id} onChange={set('origin_station_id')}
            stations={stations} excludeId={form.destination_station_id} disabled={isEdit} />
          <StationSelect label="Destination Station" value={form.destination_station_id} onChange={set('destination_station_id')}
            stations={stations} excludeId={form.origin_station_id} disabled={isEdit} />
        </div>
        <div>
          <label className="block text-slate-500 text-xs mb-1.5">Distance (km)</label>
          <input type="number" min="1" step="any" value={form.distance_km} onChange={set('distance_km')}
            placeholder="e.g. 218" className="input-glass" />
          {isEdit && <p className="text-slate-600 text-xs mt-1">Prices of new bookings follow the distance; sold tickets keep their price.</p>}
        </div>
      </div>
      <div className="flex gap-3 mt-6">
        <button onClick={onClose} className="btn-navy flex-1 py-2.5 text-sm rounded-xl">Cancel</button>
        <button onClick={handleSave} disabled={saving} className="btn-gold flex-1 py-2.5 text-sm rounded-xl font-bold">
          {saving ? 'Saving...' : 'Save Route'}
        </button>
      </div>
    </Modal>
  );
}

function StationEnd({ station, city, iconClass }) {
  return (
    <div className="flex flex-col min-w-0">
      <div className="flex items-center gap-1.5 text-sm">
        <MapPin className={`w-3.5 h-3.5 flex-shrink-0 ${iconClass}`} />
        <span className="text-slate-300 truncate">{station}</span>
      </div>
      <span className="text-slate-500 text-xs ml-5">{city}</span>
    </div>
  );
}

export function RoutesPage() {
  const [routes,   setRoutes]   = useState([]);
  const [stations, setStations] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState('');
  const [modal,    setModal]    = useState(null); // null | 'new' | the route being edited

  const loadRoutes = useCallback(() =>
    getRoutesWithDetails()
      .then(setRoutes)
      .catch((err) => toast.error(errorMessage(err, 'Could not load routes')))
      .finally(() => setLoading(false)),
  []);

  useEffect(() => {
    loadRoutes();
    getStations().then(setStations).catch((err) => toast.error(errorMessage(err, 'Could not load stations')));
  }, [loadRoutes]);

  const q = search.toLowerCase();
  const filtered = routes.filter((r) =>
    [r.route_name, r.origin_station, r.origin_city, r.destination_station, r.destination_city]
      .some((value) => (value ?? '').toLowerCase().includes(q)));

  const handleSaved = () => {
    setModal(null);
    loadRoutes();
  };

  const handleDelete = async (route) => {
    if (!window.confirm(`Delete route ${route.route_name}?`)) return;
    try {
      await deleteRoute(route.route_id);
      toast.success('Route deleted');
      loadRoutes();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the route'));
    }
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="text-[#00e5ff] text-xs font-bold uppercase tracking-widest mb-1">Admin Panel</div>
          <h1 className="text-3xl font-black text-white">ROUTE MANAGEMENT</h1>
        </div>
        <button onClick={() => setModal('new')} className="btn-gold px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2">
          <Plus className="w-4 h-4" /> ADD ROUTE
        </button>
      </div>

      <div className="glass rounded-2xl p-4 mb-5 border border-[rgba(0,229,255,0.08)] flex gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input type="text" placeholder="Search routes..." value={search} onChange={e => setSearch(e.target.value)}
            className="input-glass pl-10 h-9 text-sm" />
        </div>
      </div>

      {loading ? (
        <p className="text-center text-slate-500 py-10">Loading routes…</p>
      ) : filtered.length === 0 ? (
        <p className="text-center text-slate-600 py-10">
          {routes.length === 0 ? 'No routes yet' : 'No routes match your search'}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <AnimatePresence>
            {filtered.map((r, i) => (
              <motion.div key={r.route_id} initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} exit={{opacity:0,scale:0.95}}
                transition={{delay:i*0.05}}
                className="glass rounded-2xl p-5 border border-[rgba(0,229,255,0.08)] hover:border-[rgba(0,229,255,0.20)] transition-all group">

                <h3 className="text-white font-bold mb-3">{r.route_name}</h3>

                <div className="flex items-center gap-2 mb-3">
                  <StationEnd station={r.origin_station} city={r.origin_city} iconClass="text-[#f59e0b]" />
                  <ArrowRight className="w-4 h-4 text-[#00e5ff] flex-shrink-0 mx-1" />
                  <StationEnd station={r.destination_station} city={r.destination_city} iconClass="text-[#4ade80]" />
                </div>

                <div className="flex items-center gap-3 mb-4">
                  <div className="px-2.5 py-1 rounded-lg text-xs font-semibold"
                    style={{background:'rgba(0,229,255,0.08)',border:'1px solid rgba(0,229,255,0.15)',color:'#00e5ff'}}>
                    {Number(r.distance_km)} km
                  </div>
                </div>

                <div className="flex gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                  <button onClick={() => setModal(r)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 flex-1 justify-center"
                    style={{background:'rgba(0,229,255,0.08)',border:'1px solid rgba(0,229,255,0.2)',color:'#00e5ff'}}>
                    <Edit className="w-3 h-3" /> Edit
                  </button>
                  <button onClick={() => handleDelete(r)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 flex-1 justify-center"
                    style={{background:'rgba(239,68,68,0.08)',border:'1px solid rgba(239,68,68,0.2)',color:'#f87171'}}>
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {modal && <RouteModal route={modal === 'new' ? null : modal} stations={stations} onSaved={handleSaved} onClose={() => setModal(null)} />}
    </div>
  );
}
