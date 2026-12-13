import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Clock, Search, SlidersHorizontal,
  ChevronLeft, ChevronRight, Train, MapPin, X
} from 'lucide-react';
import { searchJourneys } from '../../api/journeys.api';
import { errorMessage } from '../../api/axios';
import { formatDate, formatTime, minutesBetween, formatDuration } from '../../utils/formatDate';
import { estimateSeatPrice, formatPrice } from '../../utils/formatPrice';
import { PageBackground } from '../../components/ui/PageBackground';
import searchBg from '../../assets/search_journey_background.png';

// Keys are the DB train.type values.
const TRAIN_TYPES = [
  { key: 'express', label: 'Express', dot: 'bg-[#00e5ff]', badge: 'text-[#00e5ff] border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)]' },
  { key: 'normal',  label: 'Normal',  dot: 'bg-[#4ade80]', badge: 'text-[#4ade80] border-[rgba(74,222,128,0.3)] bg-[rgba(74,222,128,0.08)]' },
];
const TYPE_BY_KEY = Object.fromEntries(TRAIN_TYPES.map(t => [t.key, t]));

// Departure hour ranges [from, to) covering the whole day.
const TIME_SLOTS = [
  { key: 'Night',     from: 0,  to: 5  },
  { key: 'Morning',   from: 5,  to: 12 },
  { key: 'Afternoon', from: 12, to: 17 },
  { key: 'Evening',   from: 17, to: 24 },
];

const SEAT_CLASSES = [
  { key: 'economy',  label: 'Economy' },
  { key: 'business', label: 'Business' },
  { key: 'first',    label: 'First' },
];

const SORTS = {
  departure:    { label: 'Departure time', compare: (a, b) => new Date(a.departure_date_time) - new Date(b.departure_date_time) },
  'price-asc':  { label: 'Price: low to high', compare: (a, b) => a.price - b.price },
  'price-desc': { label: 'Price: high to low', compare: (a, b) => b.price - a.price },
  duration:     { label: 'Shortest duration', compare: (a, b) => a.durationMins - b.durationMins },
};

const PAGE_SIZE = 5;

const withDerived = (journey) => ({
  ...journey,
  price: estimateSeatPrice(journey.distance_km),
  durationMins: minutesBetween(journey.departure_date_time, journey.arrival_date_time),
  classes: journey.seat_classes ? journey.seat_classes.split(',') : [],
});

const includesText = (values, text) => {
  const q = text.trim().toLowerCase();
  return !q || values.some(v => v?.toLowerCase().includes(q));
};

function matchesFilters(j, { searchQuery, filterFrom, filterTo, selectedTypes, selectedClasses, selectedTimes, priceCap }) {
  if (!includesText([j.origin_city, j.origin_station_name, j.destination_city, j.destination_station_name, j.train_number, j.route_name], searchQuery)) return false;
  if (!includesText([j.origin_city, j.origin_station_name], filterFrom)) return false;
  if (!includesText([j.destination_city, j.destination_station_name], filterTo)) return false;
  if (selectedTypes.length && !selectedTypes.includes(j.train_type)) return false;
  if (selectedClasses.length && !selectedClasses.some(c => j.classes.includes(c))) return false;
  if (selectedTimes.length) {
    const h = new Date(j.departure_date_time).getHours();
    const slot = TIME_SLOTS.find(s => h >= s.from && h < s.to)?.key;
    if (!selectedTimes.includes(slot)) return false;
  }
  return priceCap == null || j.price <= priceCap;
}

const toggleIn = (setArr, val) =>
  setArr(prev => prev.includes(val) ? prev.filter(v => v !== val) : [...prev, val]);

function ClearableInput({ icon: Icon, iconClass, value, onChange, placeholder, className }) {
  return (
    <div className={`relative ${className ?? ''}`}>
      <Icon className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none ${iconClass}`} />
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="input-glass w-full pl-9 pr-4 py-2.5 text-sm"
      />
      {value && (
        <button onClick={() => onChange('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white">
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export function SearchResultsPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const urlFrom = params.get('from') ?? '';
  const urlTo   = params.get('to')   ?? '';
  const urlDate = params.get('date') ?? '';

  const [allJourneys, setAllJourneys] = useState([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState(null);

  const [searchQuery,   setSearchQuery]   = useState('');
  const [filterFrom,    setFilterFrom]    = useState(urlFrom);
  const [filterTo,      setFilterTo]      = useState(urlTo);
  const [selectedTypes, setSelectedTypes] = useState([]);
  const [selectedClasses, setSelectedClasses] = useState([]);
  const [selectedTimes, setSelectedTimes] = useState([]);
  const [priceCap,      setPriceCap]      = useState(null);
  const [showFilters,   setShowFilters]   = useState(false);

  const [page,    setPage]    = useState(1);
  const [sortKey, setSortKey] = useState('departure');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    // Every search filter is optional server-side; empty values are simply omitted.
    searchJourneys({ from: urlFrom || undefined, to: urlTo || undefined, date: urlDate || undefined })
      .then(rows => { if (!cancelled) setAllJourneys(rows.map(withDerived)); })
      .catch(err => { if (!cancelled) setError(errorMessage(err, 'Failed to load journeys.')); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [urlFrom, urlTo, urlDate]);

  const [minPrice, maxPrice] = useMemo(() => {
    if (!allJourneys.length) return [0, 0];
    const prices = allJourneys.map(j => j.price);
    return [Math.min(...prices), Math.max(...prices)];
  }, [allJourneys]);

  useEffect(() => { setPriceCap(null); }, [allJourneys]);
  useEffect(() => { setPage(1); }, [searchQuery, filterFrom, filterTo, selectedTypes, selectedClasses, selectedTimes, priceCap, sortKey]);

  const filteredJourneys = useMemo(() => {
    const filterState = { searchQuery, filterFrom, filterTo, selectedTypes, selectedClasses, selectedTimes, priceCap };
    return allJourneys.filter(j => matchesFilters(j, filterState)).sort(SORTS[sortKey].compare);
  }, [allJourneys, searchQuery, filterFrom, filterTo, selectedTypes, selectedClasses, selectedTimes, priceCap, sortKey]);

  const totalPages = Math.max(1, Math.ceil(filteredJourneys.length / PAGE_SIZE));
  const pageJourneys = filteredJourneys.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const hasActiveFilters = Boolean(searchQuery || filterFrom || filterTo ||
    selectedTypes.length || selectedClasses.length || selectedTimes.length || priceCap != null);

  const clearFilters = () => {
    setSearchQuery('');
    setFilterFrom('');
    setFilterTo('');
    setSelectedTypes([]);
    setSelectedClasses([]);
    setSelectedTimes([]);
    setPriceCap(null);
  };

  return (
    <div className="min-h-screen bg-navy relative">
      <PageBackground src={searchBg} opacity={0.4} fixed />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-8">

        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-4 mb-6"
        >
          <button
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full glass border border-white/10 flex items-center justify-center text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-white">Train Search Results</h1>
            <p className="text-slate-500 text-sm">
              {urlFrom || 'All origins'} → {urlTo || 'All destinations'}
              {urlDate && ` · ${formatDate(`${urlDate}T00:00`)}`}
            </p>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="mb-6 flex flex-col sm:flex-row gap-3"
        >
          <ClearableInput icon={Search} iconClass="text-slate-500" className="flex-1"
            placeholder="Search train number, route…" value={searchQuery} onChange={setSearchQuery} />
          <ClearableInput icon={MapPin} iconClass="text-slate-500" className="sm:w-44"
            placeholder="From" value={filterFrom} onChange={setFilterFrom} />
          <ClearableInput icon={MapPin} iconClass="text-[#00e5ff]" className="sm:w-44"
            placeholder="To" value={filterTo} onChange={setFilterTo} />

          <button
            onClick={() => setShowFilters(v => !v)}
            className="md:hidden px-4 py-2.5 rounded-xl glass border border-white/10 text-slate-300 hover:text-white text-sm transition-all flex items-center justify-center gap-2"
          >
            <SlidersHorizontal className="w-4 h-4" /> {showFilters ? 'Hide filters' : 'Filters'}
          </button>

          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="px-4 py-2.5 rounded-xl glass border border-white/10 text-slate-400 hover:text-white text-sm transition-all whitespace-nowrap"
            >
              Clear all
            </button>
          )}
        </motion.div>

        <div className="flex flex-col md:flex-row gap-6">

          <motion.aside
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className={`filter-panel w-full md:w-64 flex-shrink-0 p-5 h-fit ${showFilters ? 'block' : 'hidden'} md:block`}
          >
            <h3 className="text-[#00e5ff] font-bold text-xs uppercase tracking-widest mb-5">
              Filter Results
            </h3>

            <div className="mb-6">
              <p className="text-white text-sm font-semibold mb-3">Train Type</p>
              {TRAIN_TYPES.map(({ key, label, dot }) => (
                <label key={key} className="flex items-center gap-2.5 mb-2.5 cursor-pointer group">
                  <input
                    type="checkbox"
                    className="checkbox-cyan"
                    checked={selectedTypes.includes(key)}
                    onChange={() => toggleIn(setSelectedTypes, key)}
                  />
                  <span className={`w-3 h-3 rounded-full ${dot}`} />
                  <span className="text-slate-300 text-sm group-hover:text-white transition-colors">{label}</span>
                </label>
              ))}
            </div>

            <div className="mb-6">
              <p className="text-white text-sm font-semibold mb-3">Seat Class</p>
              {SEAT_CLASSES.map(({ key, label }) => (
                <label key={key} className="flex items-center gap-2.5 mb-2.5 cursor-pointer group">
                  <input
                    type="checkbox"
                    className="checkbox-cyan"
                    checked={selectedClasses.includes(key)}
                    onChange={() => toggleIn(setSelectedClasses, key)}
                  />
                  <span className="text-slate-300 text-sm group-hover:text-white transition-colors">{label}</span>
                </label>
              ))}
            </div>

            <div className="mb-6">
              <p className="text-white text-sm font-semibold mb-3">Departure Time</p>
              <div className="flex gap-1.5 flex-wrap">
                {TIME_SLOTS.map(({ key, from, to }) => (
                  <button
                    key={key}
                    title={`${String(from).padStart(2, '0')}:00 – ${String(to - 1).padStart(2, '0')}:59`}
                    onClick={() => toggleIn(setSelectedTimes, key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      selectedTimes.includes(key)
                        ? 'bg-[rgba(0,229,255,0.15)] border border-[#00e5ff] text-[#00e5ff]'
                        : 'bg-white/5 border border-white/10 text-slate-400 hover:border-white/20'
                    }`}
                  >
                    {key}
                  </button>
                ))}
              </div>
            </div>

            {maxPrice > minPrice && (
              <div className="mb-6">
                <p className="text-white text-sm font-semibold mb-1">Max Price per Seat</p>
                <p className="text-slate-500 text-xs mb-3">
                  {formatPrice(minPrice)} — {formatPrice(priceCap ?? maxPrice)}
                </p>
                <input
                  type="range"
                  min={minPrice}
                  max={maxPrice}
                  step={0.5}
                  value={priceCap ?? maxPrice}
                  onChange={e => setPriceCap(+e.target.value)}
                  className="w-full"
                />
              </div>
            )}

            <p className="text-slate-500 text-xs text-center">
              {filteredJourneys.length} result{filteredJourneys.length !== 1 ? 's' : ''} found
            </p>
          </motion.aside>

          <div className="flex-1 min-w-0">

            {loading && (
              <div className="space-y-4">
                {[1, 2, 3].map(i => (
                  <div key={i} className="glass h-36 animate-pulse rounded-2xl" />
                ))}
              </div>
            )}

            {!loading && error && (
              <div className="glass rounded-2xl p-8 text-center">
                <p className="text-red-400 font-semibold mb-2">Failed to load journeys</p>
                <p className="text-slate-500 text-sm">{error}</p>
              </div>
            )}

            {!loading && !error && filteredJourneys.length === 0 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="glass rounded-2xl p-12 text-center"
              >
                <Train className="w-10 h-10 text-slate-600 mx-auto mb-3" />
                <p className="text-slate-300 font-semibold mb-1">No journeys found</p>
                <p className="text-slate-500 text-sm">
                  {hasActiveFilters ? 'Try adjusting your filters or search terms.' : 'There are no upcoming scheduled journeys for this search.'}
                </p>
                {hasActiveFilters && (
                  <button onClick={clearFilters} className="mt-4 text-[#00e5ff] text-sm hover:underline">
                    Clear all filters
                  </button>
                )}
              </motion.div>
            )}

            {!loading && !error && pageJourneys.length > 0 && (
              <div className="space-y-4">
                <AnimatePresence mode="popLayout">
                  {pageJourneys.map((r, i) => {
                    const type = TYPE_BY_KEY[r.train_type];
                    return (
                      <motion.div
                        key={r.journey_id}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ delay: i * 0.06 }}
                        className="ticket-card"
                      >
                        <div className="p-5 flex flex-col sm:flex-row gap-4">

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-3 flex-wrap">
                              <span className={`badge text-xs font-bold px-2.5 py-1 rounded-lg border ${type?.badge ?? TRAIN_TYPES[0].badge}`}>
                                {type?.label ?? r.train_type}
                              </span>
                              <span className="text-slate-500 text-sm truncate">
                                {r.origin_city} → {r.destination_city} — {r.train_number}
                              </span>
                              <span className="ml-auto flex items-center gap-1 text-xs text-slate-500 shrink-0">
                                <Clock className="w-3.5 h-3.5" /> {formatDuration(r.durationMins)}
                              </span>
                            </div>

                            <div className="flex items-center gap-4 mb-3">
                              <div>
                                <div className="text-3xl font-black text-white tracking-tight">{formatTime(r.departure_date_time)}</div>
                                <div className="text-xs text-slate-500">{r.origin_station_name}</div>
                              </div>
                              <div className="flex-1 flex items-center">
                                <div className="h-px flex-1 bg-gradient-to-r from-[rgba(0,229,255,0.3)] to-transparent" />
                                <div className="w-1.5 h-1.5 rounded-full bg-[#00e5ff] mx-1" />
                                <div className="h-px flex-1 bg-gradient-to-l from-[rgba(0,229,255,0.3)] to-transparent" />
                              </div>
                              <div className="text-right">
                                <div className="text-3xl font-black text-white tracking-tight">{formatTime(r.arrival_date_time)}</div>
                                <div className="text-xs text-slate-500">{r.destination_station_name}</div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 text-xs text-slate-400 flex-wrap">
                              <span>{formatDate(r.departure_date_time)}</span>
                              <span className="text-slate-600">{r.distance_km} km</span>
                              <span className="text-slate-600 truncate max-w-[140px]">{r.route_name}</span>
                            </div>
                          </div>

                          <div className="hidden sm:block w-px border-r-2 border-dashed border-[rgba(0,229,255,0.15)] mx-2 relative">
                            <div className="absolute -top-5 -left-2 w-4 h-4 rounded-full bg-[#070b14]" />
                            <div className="absolute -bottom-5 -left-2 w-4 h-4 rounded-full bg-[#070b14]" />
                          </div>

                          <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-3 sm:w-36 shrink-0">
                            <div className="text-right">
                              <div className="text-2xl font-black text-[#f59e0b]">{formatPrice(r.price)}</div>
                              <div className="text-slate-500 text-xs">per seat</div>
                            </div>
                            <button
                              onClick={() => navigate(`/journeys/${r.journey_id}`)}
                              className="btn-gold px-6 py-2 text-sm rounded-xl font-bold whitespace-nowrap"
                            >
                              Select Seats
                            </button>
                          </div>

                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>

                <div className="flex items-center justify-between pt-4 flex-wrap gap-3">
                  <button
                    disabled={page === 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    className="w-9 h-9 rounded-full glass border border-white/10 flex items-center justify-center hover:border-[rgba(0,229,255,0.3)] transition-all disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4 text-slate-400" />
                  </button>

                  <div className="flex gap-2">
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      const start = Math.max(1, Math.min(page - 2, totalPages - 4));
                      const n = start + i;
                      return (
                        <button
                          key={n}
                          onClick={() => setPage(n)}
                          className={`w-9 h-9 rounded-full text-sm font-semibold transition-all ${
                            page === n
                              ? 'bg-[rgba(0,229,255,0.15)] border border-[#00e5ff] text-[#00e5ff]'
                              : 'glass border border-white/10 text-slate-400 hover:border-white/20'
                          }`}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-sm text-slate-500">Sort by</span>
                    <select
                      value={sortKey}
                      onChange={e => setSortKey(e.target.value)}
                      className="input-glass py-1.5 text-xs"
                      style={{ minWidth: '140px' }}
                    >
                      {Object.entries(SORTS).map(([key, { label }]) => (
                        <option key={key} value={key}>{label}</option>
                      ))}
                    </select>
                    <button
                      disabled={page === totalPages}
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      className="w-9 h-9 rounded-full glass border border-white/10 flex items-center justify-center hover:border-[rgba(0,229,255,0.3)] transition-all disabled:opacity-40"
                    >
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                  </div>
                </div>

              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
