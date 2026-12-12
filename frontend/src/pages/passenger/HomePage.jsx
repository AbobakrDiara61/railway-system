import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MapPin, Calendar, ArrowLeftRight, Train, Shield, Ticket, ChevronRight } from 'lucide-react';
import { todayISO } from '../../utils/formatDate';
import { estimateSeatPrice, formatPrice } from '../../utils/formatPrice';
import { PageBackground } from '../../components/ui/PageBackground';
import homeBg from '../../assets/railway_home_screen.png';
import { getStations } from '../../api/stations.api';
import { searchJourneys } from '../../api/journeys.api';
import { useAuthStore } from '../../store/authStore';

const features = [
  { icon: Train,  title: 'Futuristic Fleet',    desc: 'Experience our high-speed, eco-friendly trains with luxury amenities.',      color: 'text-cyan-400', glow: 'rgba(0,229,255,0.2)' },
  { icon: Ticket, title: 'Seamless Booking',    desc: 'Effortlessly plan and manage your journeys with our intuitive platform.',    color: 'text-yellow-400', glow: 'rgba(245,158,11,0.2)' },
  { icon: Shield, title: 'Premium Service',     desc: 'Enjoy personalized service, dedicated lounges, and onboard comfort.',       color: 'text-purple-400', glow: 'rgba(168,85,247,0.2)' },
];

const searchUrl = ({ from = '', to = '', date = '' }) =>
  `/trains/search?${new URLSearchParams({ from, to, date })}`;

// Up to three routes with the most upcoming departures.
const topRoutes = (journeys) => {
  const byRoute = new Map();
  for (const j of journeys) {
    const route = byRoute.get(j.route_id) ?? { ...j, departures: 0 };
    route.departures += 1;
    byRoute.set(j.route_id, route);
  }
  return [...byRoute.values()].sort((a, b) => b.departures - a.departures).slice(0, 3);
};

export function HomePage() {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [from, setFrom] = useState('');
  const [to, setTo]     = useState('');
  const [date, setDate] = useState(todayISO());
  const [cities, setCities] = useState([]);
  const [upcoming, setUpcoming] = useState([]);

  useEffect(() => {
    getStations()
      .then(stations => setCities([...new Set(stations.map(s => s.city))].sort()))
      .catch(() => setCities([]));
  }, []);

  // Journeys need a login (FR-20), so guests simply don't see this section.
  useEffect(() => {
    if (!isAuthenticated) return;
    searchJourneys().then(setUpcoming).catch(() => setUpcoming([]));
  }, [isAuthenticated]);

  const popularRoutes = useMemo(() => topRoutes(upcoming), [upcoming]);

  const swap = () => { setFrom(to); setTo(from); };

  const handleSearch = (e) => {
    e.preventDefault();
    navigate(searchUrl({ from, to, date }));
  };

  return (
    <div className="bg-navy">
      {/* ── HERO ── */}
      <section className="relative min-h-screen flex flex-col justify-center overflow-hidden">
        <PageBackground src={homeBg} opacity={0.4} />

        {/* Content */}
        <div className="relative z-10 max-w-6xl mx-auto px-6 py-24 w-full">
          {/* Navbar brand */}
          <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 mb-16">
            <div className="w-10 h-10 rounded-xl gradient-gold flex items-center justify-center">
              <Train className="w-5 h-5 text-black" />
            </div>
            <div>
              <span className="text-white font-black text-xl tracking-widest">RAIL</span>
              <span className="text-[#f59e0b] font-black text-xl tracking-widest"> EGYPT</span>
            </div>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-5xl sm:text-7xl font-black leading-tight mb-6"
          >
            <span className="text-white">Travel Across Egypt,</span>{' '}
            <span className="text-[#f59e0b]">Effortlessly</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="text-slate-400 text-lg mb-10 max-w-xl"
          >
            Book premium train tickets across Egypt's extensive rail network. Fast, safe, and comfortable.
          </motion.p>

          {/* Search box */}
          <motion.form
            onSubmit={handleSearch}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="glass p-5 rounded-2xl max-w-2xl"
            style={{ border: '1px solid rgba(245,158,11,0.2)' }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
              {/* From */}
              <div className="relative">
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-1 pl-1">From</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#f59e0b]" />
                  <select value={from} onChange={e => setFrom(e.target.value)} className="input-glass pl-10" aria-label="Origin city">
                    <option value="">Any city</option>
                    {cities.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              {/* Swap + To */}
              <div className="relative">
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-1 pl-1">To</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#f59e0b]" />
                  <select value={to} onChange={e => setTo(e.target.value)} className="input-glass pl-10" aria-label="Destination city">
                    <option value="">Any city</option>
                    {cities.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <motion.button
                    type="button" onClick={swap}
                    whileHover={{ rotate: 180 }} transition={{ duration: 0.3 }}
                    className="absolute -left-5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#0a1220] border border-[rgba(245,158,11,0.3)] flex items-center justify-center z-10 hidden sm:flex"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#f59e0b]" />
                  </motion.button>
                </div>
              </div>

              {/* Date */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-1 pl-1">Date</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#f59e0b]" />
                  <input
                    type="date" value={date}
                    onChange={e => setDate(e.target.value)}
                    min={todayISO()}
                    className="input-glass pl-10"
                    style={{ colorScheme: 'dark' }}
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="btn-gold w-full py-3 rounded-xl flex items-center justify-center gap-2 font-bold text-sm gold-pulse"
            >
              <Train className="w-4 h-4" />
              Search Trains
            </button>
          </motion.form>
        </div>
      </section>

      {/* ── POPULAR ROUTES ── (signed-in users only: journeys require login, FR-20) */}
      {popularRoutes.length > 0 && (
      <section className="max-w-6xl mx-auto px-6 pb-20">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-bold text-white">Popular Routes</h2>
            <p className="text-slate-500 text-sm mt-1">Routes with the most upcoming departures</p>
          </div>
          <button
            onClick={() => navigate('/trains/search')}
            className="flex items-center gap-1 text-[#f59e0b] text-sm hover:opacity-80 transition-opacity"
          >
            View all <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {popularRoutes.map((r, i) => (
            <motion.div
              key={r.route_id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="ticket-card cursor-pointer group"
              onClick={() => navigate(searchUrl({ from: r.origin_city, to: r.destination_city }))}
            >
              {/* Content */}
              <div className="p-5">
                <div className="text-white font-bold text-lg mb-1">{r.origin_city} to {r.destination_city}</div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs text-slate-500">{r.origin_station_name}</span>
                  <span className="text-slate-600">→</span>
                  <span className="text-xs text-slate-500">{r.destination_station_name}</span>
                </div>
                <div className="text-xs text-slate-500 mb-4">{r.departures} upcoming departure{r.departures === 1 ? '' : 's'}</div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-500 mb-0.5">Per seat</div>
                    <span className="text-[#f59e0b] font-bold text-xl">{formatPrice(estimateSeatPrice(r.distance_km))}</span>
                  </div>
                  <button className="btn-gold px-4 py-2 text-xs rounded-lg font-bold">
                    Book Now
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>
      )}

      {/* ── WHY CHOOSE US ── */}
      <section className="max-w-6xl mx-auto px-6 pb-24">
        <h2 className="text-2xl font-bold text-white mb-8">Why Choose Us</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {features.map(({ icon: Icon, title, desc, color, glow }, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.12 }}
              className="glass glass-hover p-6 rounded-2xl"
            >
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center mb-5"
                style={{ background: glow, border: `1px solid ${glow}` }}
              >
                <Icon className={`w-6 h-6 ${color}`} />
              </div>
              <h3 className="text-white font-semibold text-base mb-2">{title}</h3>
              <p className="text-slate-500 text-sm leading-relaxed">{desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

    </div>
  );
}
