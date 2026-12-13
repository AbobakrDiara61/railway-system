import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, Edit, Trash2, MapPin } from 'lucide-react';
import { getStations, createStation, updateStation, deleteStation } from '../../api/stations.api';
import { errorMessage } from '../../api/axios';
import { Modal } from '../../components/ui/Modal';
import toast from 'react-hot-toast';

const BLANK = { station_name: '', city: '', state: '' };

function StationModal({ station, onSaved, onClose }) {
  const isEdit = !!station?.station_id;
  const [form, setForm] = useState({
    station_name: station.station_name ?? '',
    city:         station.city ?? '',
    state:        station.state ?? '',
  });
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSave = async () => {
    if (!form.station_name.trim() || !form.city.trim() || !form.state.trim()) {
      toast.error('Name, city and governorate are required');
      return;
    }
    setSaving(true);
    try {
      if (isEdit) await updateStation(station.station_id, form);
      else        await createStation(form);
      toast.success(`Station ${isEdit ? 'updated' : 'created'}`);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the station'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={isEdit ? 'Edit Station' : 'Add Station'} size="sm">
      <div className="space-y-3">
        <div>
          <label className="block text-slate-500 text-xs mb-1.5">Station Name</label>
          <input value={form.station_name} onChange={set('station_name')} placeholder="e.g. Cairo Ramses" className="input-glass" />
        </div>
        <div>
          <label className="block text-slate-500 text-xs mb-1.5">City</label>
          <input value={form.city} onChange={set('city')} placeholder="Cairo" className="input-glass" />
        </div>
        <div>
          <label className="block text-slate-500 text-xs mb-1.5">State / Governorate</label>
          <input value={form.state} onChange={set('state')} placeholder="Cairo Governorate" className="input-glass" />
        </div>
      </div>
      <div className="flex gap-3 mt-6">
        <button onClick={onClose} className="btn-navy flex-1 py-2.5 text-sm rounded-xl">Cancel</button>
        <button onClick={handleSave} disabled={saving} className="btn-gold flex-1 py-2.5 text-sm rounded-xl font-bold">
          {saving ? 'Saving...' : 'Save Station'}
        </button>
      </div>
    </Modal>
  );
}

export function StationsPage() {
  const [stations, setStations] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState('');
  const [modal,    setModal]    = useState(null);

  const loadStations = useCallback(() =>
    getStations()
      .then(setStations)
      .catch((err) => toast.error(errorMessage(err, 'Could not load stations')))
      .finally(() => setLoading(false)),
  []);

  useEffect(() => { loadStations(); }, [loadStations]);

  const q = search.toLowerCase();
  const filtered = stations.filter((s) =>
    [s.station_name, s.city, s.state].some((value) => (value ?? '').toLowerCase().includes(q)));

  const handleSaved = () => {
    setModal(null);
    loadStations();
  };

  const handleDelete = async (station) => {
    if (!window.confirm(`Delete station ${station.station_name}?`)) return;
    try {
      await deleteStation(station.station_id);
      toast.success('Station deleted');
      loadStations();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the station'));
    }
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="text-[#00e5ff] text-xs font-bold uppercase tracking-widest mb-1">Admin Panel</div>
          <h1 className="text-3xl font-black text-white">STATION MANAGEMENT</h1>
        </div>
        <button onClick={() => setModal(BLANK)} className="btn-gold px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2">
          <Plus className="w-4 h-4" /> ADD STATION
        </button>
      </div>

      <div className="glass rounded-2xl p-4 mb-5 border border-[rgba(0,229,255,0.08)] flex gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input type="text" placeholder="Search by name, city or governorate..." value={search} onChange={e => setSearch(e.target.value)}
            className="input-glass pl-10 h-9 text-sm" />
        </div>
      </div>

      <div className="glass rounded-2xl border border-[rgba(0,229,255,0.08)] overflow-hidden">
        <table className="w-full table-glass">
          <thead>
            <tr>
              <th className="text-left">STATION</th>
              <th className="text-left">CITY</th>
              <th className="text-left">STATE</th>
              <th className="text-left">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4} className="text-center text-slate-500 py-10">Loading stations…</td></tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="text-center text-slate-600 py-10">
                  {stations.length === 0 ? 'No stations yet' : 'No stations match your search'}
                </td>
              </tr>
            ) : (
              <AnimatePresence>
                {filtered.map((s, i) => (
                  <motion.tr key={s.station_id} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:i*0.04}}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[rgba(245,158,11,0.08)] border border-[rgba(245,158,11,0.15)] flex items-center justify-center">
                          <MapPin className="w-4 h-4 text-[#f59e0b]" />
                        </div>
                        <span className="text-white font-semibold">{s.station_name}</span>
                      </div>
                    </td>
                    <td><span className="text-slate-400 text-sm">{s.city}</span></td>
                    <td><span className="text-slate-500 text-sm">{s.state || '—'}</span></td>
                    <td>
                      <div className="flex items-center gap-2">
                        <button onClick={() => setModal(s)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"
                          style={{background:'rgba(0,229,255,0.08)', border:'1px solid rgba(0,229,255,0.2)', color:'#00e5ff'}}>
                          <Edit className="w-3 h-3" /> Edit
                        </button>
                        <button onClick={() => handleDelete(s)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"
                          style={{background:'rgba(239,68,68,0.08)', border:'1px solid rgba(239,68,68,0.2)', color:'#f87171'}}>
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            )}
          </tbody>
        </table>
      </div>

      {modal !== null && <StationModal station={modal} onSaved={handleSaved} onClose={() => setModal(null)} />}
    </div>
  );
}
