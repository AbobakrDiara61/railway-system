import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Train, Clock, Wallet, ShieldAlert, Zap, ArrowRight, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { recommendRoutes, getDelayHeatmap } from '../../api/smartRoute.api';
import { getStations } from '../../api/stations.api';
import { PageBackground } from '../../components/ui/PageBackground';
import smartBg from '../../assets/precision_engineering_background.png';

const PRIORITIES = [
  { key: 'fastest', label: 'Fastest', icon: Zap },
  { key: 'cheapest', label: 'Cheapest', icon: Wallet },
  { key: 'safest', label: 'Safest', icon: ShieldAlert },
];

const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const fmtMins = (m) => (m == null ? '—' : `${Math.floor(m / 60)}h ${Math.round(m % 60)}m`);

function RecommendationCard({ name, rec, onBook }) {
  if (!rec?.found) {
    return (
      <div className="glass rounded-2xl p-5 border border-white/10">
        <h3 className="text-white font-bold capitalize mb-1">{name}</h3>
        <p className="text-slate-500 text-sm">{rec?.explanation || 'No route found.'}</p>
      </div>
    );
  }
  const t = rec.totals || {};
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl p-5 border border-[rgba(0,229,255,0.15)]">
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="text-white font-black capitalize">{name}</h3>
        <span className="text-[#f59e0b] font-black">{Number(t.total_price ?? 0).toLocaleString()} EGP</span>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-slate-400 mb-4">
        <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {fmtMins(t.total_time_minutes)}</span>
        <span>Transfers: {t.transfers ?? 0}</span>
        <span>Expected delay: {t.expected_delay_minutes ?? 0} min</span>
      </div>
      <div className="space-y-2 mb-4">
        {rec.segments.map((s, i) => (
          <div key={i}>
            {s.wait_before_minutes > 0 && (
              <div className="text-center text-amber-400 text-xs py-1">— wait {fmtMins(s.wait_before_minutes)} —</div>
            )}
            <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="flex items-center gap-1.5 text-white font-semibold"><Train className="w-4 h-4 text-[#00e5ff]" />{s.train_number}</span>
              <span className="text-slate-300">{s.from_station} → {s.to_station}</span>
              <span className="text-slate-500 text-xs">{fmtTime(s.departure)} → {fmtTime(s.arrival)}</span>
              <span className="text-slate-400 text-xs">{Number(s.price).toLocaleString()} EGP · {s.available_seats} seats left</span>
            </div>
          </div>
        ))}
      </div>
      {rec.explanation && <p className="text-slate-400 text-xs mb-4">{rec.explanation}</p>}
      {rec.segments[0]?.journey_id && (
        <button onClick={() => onBook(rec.segments[0].journey_id)} className="btn-gold px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2">
          Book first leg <ArrowRight className="w-4 h-4" />
        </button>
      )}
    </motion.div>
  );
}

export function SmartRoutePage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ from: '', to: '', date: '', priority: 'fastest' });
  const [useCustom, setUseCustom] = useState(false);
  const [weights, setWeights] = useState({ time: 1, price: 0, delay: 0, transfers: 15 });
  const [stations, setStations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [heatmap, setHeatmap] = useState(null);

  useEffect(() => {
    getStations()
      .then(r => setStations(r?.data?.stations ?? []))
      .catch(() => setStations([]));
  }, []);

  const cityOptions = [...new Set([
    ...stations.map(s => s.city),
    ...stations.map(s => s.station_name),
  ].filter(Boolean))];

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!form.from.trim() || !form.to.trim()) { toast.error('Enter origin and destination'); return; }
    setLoading(true);
    try {
      const params = {
        from: form.from.trim(),
        to: form.to.trim(),
        ...(form.date ? { date: form.date } : {}),
        priority: form.priority,
        ...(useCustom ? weights : {}),
      };
      const res = await recommendRoutes(params);
      setResult(res.data);
      if (!res.data.found) toast('No route matches those constraints — try another date or priority');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Route search failed');
      setResult(null);
    } finally { setLoading(false); }
  };

  const handleHeatmap = async () => {
    try {
      const res = await getDelayHeatmap({ hour: new Date().getHours() });
      setHeatmap(res.data);
    } catch { toast.error('Could not load delay heatmap'); }
  };

  const stationOptions = (
    <datalist id="station-options">
      {cityOptions.map((c, i) => <option key={i} value={c} />)}
    </datalist>
  );

  return (
    <div className="min-h-screen bg-navy relative">
      <PageBackground src={smartBg} opacity={0.25} fixed />
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <h1 className="text-3xl font-black text-white mb-2">Smart Route Planner</h1>
        <p className="text-slate-400 text-sm mb-6">Finds the best route across Egypt — direct or with transfers — by fastest, cheapest, or safest.</p>

        <form onSubmit={handleSearch} className="glass rounded-2xl p-5 border border-[rgba(0,229,255,0.12)] mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-1 pl-1">From</label>
              <input list="station-options" value={form.from} onChange={e => setForm({ ...form, from: e.target.value })} placeholder="Cairo" className="input-glass" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-1 pl-1">To</label>
              <input list="station-options" value={form.to} onChange={e => setForm({ ...form, to: e.target.value })} placeholder="Aswan" className="input-glass" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-1 pl-1">Date (optional)</label>
              <input type="date" value={form.date} min={new Date().toISOString().slice(0, 10)} onChange={e => setForm({ ...form, date: e.target.value })} className="input-glass" style={{ colorScheme: 'dark' }} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-1 pl-1">Priority</label>
              <select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })} className="input-glass">
                {PRIORITIES.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </div>
          </div>
          {stationOptions}

          <label className="flex items-center gap-2 text-sm text-slate-300 mb-3 cursor-pointer">
            <input type="checkbox" className="checkbox-cyan" checked={useCustom} onChange={e => setUseCustom(e.target.checked)} />
            Custom weights
          </label>
          {useCustom && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4 text-xs text-slate-400">
              {Object.entries(weights).map(([k, v]) => (
                <label key={k} className="capitalize">{k}: {v}
                  <input type="range" min={0} max={k === 'transfers' ? 40 : 5} step={k === 'transfers' ? 5 : 0.25}
                    value={v} onChange={e => setWeights({ ...weights, [k]: Number(e.target.value) })} className="w-full" />
                </label>
              ))}
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-gold px-6 py-3 rounded-xl font-bold text-sm flex items-center gap-2">
            {loading ? <><RefreshCw className="w-4 h-4 animate-spin" /> Planning…</> : <><Zap className="w-4 h-4" /> Find best route</>}
          </button>
        </form>

        {result && (
          <div className="space-y-5 mb-8">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className={`px-3 py-1 rounded-full border font-bold ${result.delaySource === 'model' ? 'text-green-400 border-green-400/40 bg-green-400/10' : 'text-amber-400 border-amber-400/40 bg-amber-400/10'}`}>
                Delays: {result.delaySource === 'model' ? 'AI model prediction' : 'historical average (AI offline)'}
              </span>
              {result.fallbackReason && <span className="text-slate-500">Fallback reason: {result.fallbackReason}</span>}
            </div>
            {Object.entries(result.recommendations || {}).map(([name, rec]) => (
              <RecommendationCard key={name} name={name} rec={rec} onBook={(journeyId) => navigate(`/journeys/${journeyId}`)} />
            ))}
          </div>
        )}

        <div className="glass rounded-2xl p-5 border border-white/10">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-white font-bold">Expected delays by route (this hour)</h2>
            <button onClick={handleHeatmap} className="btn-cyan px-4 py-2 rounded-lg text-xs font-semibold">Load heatmap</button>
          </div>
          {!heatmap && <p className="text-slate-500 text-sm">Shows how late trains usually are on each route right now.</p>}
          {heatmap && (
            <div className="space-y-1.5">
              {heatmap.routes.map((r, i) => (
                <div key={i} className="flex items-center justify-between text-sm rounded-lg bg-white/5 border border-white/5 px-3 py-2">
                  <span className="text-slate-300">{r.route_name}</span>
                  <span className={`font-bold ${r.expected_delay_minutes >= 30 ? 'text-red-400' : r.expected_delay_minutes >= 15 ? 'text-amber-400' : 'text-green-400'}`}>
                    ~{Math.round(r.expected_delay_minutes)} min ({r.severity})
                  </span>
                </div>
              ))}
              <p className="text-slate-600 text-xs pt-1">Source: {heatmap.delaySource === 'model' ? 'AI model' : 'historical average'}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
