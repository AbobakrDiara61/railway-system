import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Train, Navigation, Ticket, Users, Plus, Route } from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';
import { format, startOfMonth, subMonths } from 'date-fns';
import { getTrainCounts, getTrainCapacity } from '../../api/trains.api';
import { getJourneys, getJourneyReports } from '../../api/journeys.api';
import { getAllBookings } from '../../api/bookings.api';
import { getUsers } from '../../api/users.api';
import { formatDate } from '../../utils/formatDate';
import { StatusBadge } from '../../components/ui/Badge';

const TRAIN_STATUS_COLORS = { active: '#00e5ff', maintenance: '#22d3ee', delayed: '#f59e0b', inactive: '#a855f7' };
const TREND_MONTHS = 6;

// What the "+" in the header offers: the page where each kind of record is added
const QUICK_ADD = [
  { label: 'Train',    path: '/admin/trains' },
  { label: 'Carriage', path: '/admin/carriages' },
  { label: 'Station',  path: '/admin/stations' },
  { label: 'Route',    path: '/admin/routes' },
  { label: 'Journey',  path: '/admin/journeys' },
];

/** "3 active, 1 maintenance" from the rows of a list, counted by one field. */
const breakdown = (rows, key, labels) =>
  labels.map(([value, label]) => `${rows.filter((row) => row[key] === value).length} ${label}`).join(', ');

// Each section loads independently: `null` = still loading, `false` = failed.
const SOURCES = {
  trainCounts: getTrainCounts,
  journeys:    getJourneys,
  bookings:    getAllBookings,
  users:       getUsers,
  capacity:    getTrainCapacity,
  report:      getJourneyReports,
};

/** Real booking counts for each of the last TREND_MONTHS months (empty months included). */
function bookingsPerMonth(bookings) {
  const months = Array.from({ length: TREND_MONTHS }, (_, i) =>
    startOfMonth(subMonths(new Date(), TREND_MONTHS - 1 - i)));
  const counts = Object.fromEntries(months.map((m) => [format(m, 'yyyy-MM'), 0]));
  bookings.forEach((b) => {
    const key = b.booking_date && format(new Date(b.booking_date), 'yyyy-MM');
    if (key in counts) counts[key] += 1;
  });
  return months.map((m) => ({ month: format(m, 'MMM'), bookings: counts[format(m, 'yyyy-MM')] }));
}

const sectionMessage = (value, empty) =>
  value === null ? 'Loading…' : value === false ? 'Could not load this section' : empty;

const cardClass = 'glass p-5 rounded-2xl border border-[rgba(0,229,255,0.10)]';
const headingClass = 'text-xs font-bold text-[#00e5ff] uppercase tracking-widest';

export function DashboardPage() {
  const navigate = useNavigate();
  const [addOpen, setAddOpen] = useState(false);
  const addRef = useRef(null);
  const [data, setData] = useState(() =>
    Object.fromEntries(Object.keys(SOURCES).map((key) => [key, null])));

  useEffect(() => {
    const keys = Object.keys(SOURCES);
    Promise.allSettled(keys.map((key) => SOURCES[key]())).then((results) => {
      setData(Object.fromEntries(results.map((r, i) =>
        [keys[i], r.status === 'fulfilled' ? (r.value ?? []) : false])));
    });
  }, []);

  // The "+" menu closes on a choice, a click elsewhere or Escape
  useEffect(() => {
    if (!addOpen) return undefined;
    const onPointerDown = (event) => { if (!addRef.current?.contains(event.target)) setAddOpen(false); };
    const onKeyDown = (event) => { if (event.key === 'Escape') setAddOpen(false); };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [addOpen]);

  const { trainCounts, journeys, bookings, users, capacity, report } = data;
  const list = (value) => (Array.isArray(value) ? value : []);

  const trainStatus = (trainCounts?.trainsStatusCounts ?? []).map((t) => ({
    name:  t.status,
    value: Number(t.count),
    color: TRAIN_STATUS_COLORS[t.status] ?? '#94a3b8',
  }));
  const totalTrains = trainStatus.reduce((sum, t) => sum + t.value, 0);
  const totalSeats = list(capacity).reduce((sum, c) => sum + Number(c.total_capacity || 0), 0);
  const recentBookings = list(bookings).slice(0, 4); // the API returns newest first
  const bookingTrend = bookingsPerMonth(list(bookings));

  const kpiValue = (value, count) => (value ? count.toLocaleString() : '—');
  // Each figure has a one-line breakdown, counted from the same rows
  const trainOf = (status) => trainStatus.find((t) => t.name === status)?.value ?? 0;
  const KPI = [
    { label:'Total Trains',   icon:Train,      color:'#00e5ff', bg:'rgba(0,229,255,0.1)',  border:'rgba(0,229,255,0.2)',  val:kpiValue(trainCounts, totalTrains),
      note: trainCounts && `${trainOf('active')} active, ${trainOf('delayed')} delayed, ${trainOf('maintenance')} in maintenance` },
    { label:'Total Journeys', icon:Navigation, color:'#4ade80', bg:'rgba(74,222,128,0.1)', border:'rgba(74,222,128,0.2)', val:kpiValue(journeys, list(journeys).length),
      note: journeys && breakdown(list(journeys), 'status', [['scheduled', 'scheduled'], ['completed', 'completed'], ['cancelled', 'cancelled']]) },
    { label:'Bookings',       icon:Ticket,     color:'#a855f7', bg:'rgba(168,85,247,0.1)', border:'rgba(168,85,247,0.2)', val:kpiValue(bookings, list(bookings).length),
      note: bookings && breakdown(list(bookings), 'payment_status', [['pending', 'pending'], ['paid', 'paid'], ['cancelled', 'cancelled']]) },
    { label:'Users',          icon:Users,      color:'#f59e0b', bg:'rgba(245,158,11,0.1)', border:'rgba(245,158,11,0.2)', val:kpiValue(users, list(users).length),
      note: users && breakdown(list(users), 'role', [['passenger', 'passengers'], ['admin', 'admins'], ['super_admin', 'super admins']]) },
  ];

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="text-slate-500 text-sm mt-0.5">Welcome back — here's what's happening today</p>
        </div>
        <div className="relative" ref={addRef}>
          <button onClick={() => setAddOpen((open) => !open)} aria-haspopup="menu" aria-expanded={addOpen}
            title="Add new" className="w-10 h-10 rounded-xl gradient-gold flex items-center justify-center">
            <Plus className="w-4 h-4 text-black" />
          </button>
          {addOpen && (
            <div role="menu" className="absolute right-0 mt-2 w-44 glass rounded-xl border border-[rgba(0,229,255,0.15)] py-1 z-20">
              <p className="px-3 py-1.5 text-[11px] uppercase tracking-wide text-slate-500">Add new</p>
              {QUICK_ADD.map(({ label, path }) => (
                <button key={label} role="menuitem" onClick={() => { setAddOpen(false); navigate(path); }}
                  className="w-full text-left px-3 py-2 text-sm text-slate-300 hover:bg-white/5 hover:text-[#00e5ff]">
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {KPI.map(({ label, icon: Icon, color, bg, border, val, note }, i) => (
          <motion.div key={label}
            initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
            transition={{ delay: i * 0.08 }}
            className="kpi-card" style={{ borderColor: border }}>
            <div className="flex items-start justify-between mb-4">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center"
                style={{ background: bg, border:`1px solid ${border}` }}>
                <Icon className="w-5 h-5" style={{ color }} />
              </div>
            </div>
            <div className="text-2xl font-black text-white mb-1">{val}</div>
            <div className="text-slate-500 text-sm">{label}</div>
            {note && <div className="text-slate-600 text-xs mt-1">{note}</div>}
          </motion.div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
          transition={{ delay: 0.35 }}
          className={`lg:col-span-2 ${cardClass}`}>
          <h3 className={`${headingClass} mb-4`}>Bookings Over Last {TREND_MONTHS} Months</h3>
          {bookings ? (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={bookingTrend} margin={{ top:5, right:10, bottom:5, left:0 }}>
                <XAxis dataKey="month" tick={{ fill:'#4a6080', fontSize:11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill:'#4a6080', fontSize:11 }} axisLine={false} tickLine={false} width={30} />
                <Tooltip
                  contentStyle={{ background:'rgba(10,18,35,0.95)', border:'1px solid rgba(0,229,255,0.2)', borderRadius:'10px', fontSize:'12px' }}
                  labelStyle={{ color:'#00e5ff' }} itemStyle={{ color:'#e2eaf4' }} />
                <Line type="monotone" dataKey="bookings" stroke="#00e5ff" strokeWidth={2}
                  dot={{ r:4, fill:'#00e5ff', strokeWidth:0 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-slate-500 text-sm">{sectionMessage(bookings)}</p>
          )}
        </motion.div>

        <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
          transition={{ delay: 0.4 }}
          className={cardClass}>
          <h3 className={`${headingClass} mb-4`}>Train Status Distribution</h3>
          {trainStatus.length === 0 ? (
            <p className="text-slate-500 text-sm">{sectionMessage(trainCounts, 'No trains yet')}</p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={trainStatus} cx="50%" cy="50%" innerRadius={50} outerRadius={75}
                    paddingAngle={3} dataKey="value">
                    {trainStatus.map((s) => <Cell key={s.name} fill={s.color} opacity={0.85} />)}
                  </Pie>
                  <Legend iconType="circle" iconSize={8}
                    formatter={v => <span style={{ color:'#94a3b8', fontSize:'12px' }}>{v}</span>} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 mt-2">
                {trainStatus.map(s => (
                  <div key={s.name} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-slate-400 capitalize">
                      <span className="w-2 h-2 rounded-full" style={{ background: s.color }} />
                      {s.name}
                    </span>
                    <span className="font-bold text-white">{s.value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </motion.div>
      </div>

      {/* Fleet capacity + journeys by route (PDF FR-19) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.42 }}
          className={cardClass}>
          <h3 className={`${headingClass} mb-4`}>Fleet Capacity</h3>
          {list(capacity).length === 0 ? (
            <p className="text-slate-500 text-sm">{sectionMessage(capacity, 'No capacity data')}</p>
          ) : (
            <>
              <div className="text-2xl font-black text-white mb-3">
                {totalSeats.toLocaleString()}
                <span className="text-sm text-slate-500 font-semibold"> total seats</span>
              </div>
              <div className="space-y-1.5">
                {capacity.map((c) => (
                  <div key={c.train_id} className="flex items-center justify-between text-sm">
                    <span className="text-slate-400">{c.train_number} · {c.carriage_count} carriage{Number(c.carriage_count) === 1 ? '' : 's'}</span>
                    <span className="font-bold text-white">{Number(c.total_capacity || 0).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </motion.div>

        <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.44 }}
          className="lg:col-span-2 glass rounded-2xl border border-[rgba(0,229,255,0.10)] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/5">
            <h3 className={headingClass}>Journeys by Route</h3>
          </div>
          <table className="w-full table-glass">
            <thead>
              <tr>
                <th className="text-left">Route</th>
                <th className="text-left">From → To</th>
                <th className="text-left">Trains</th>
                <th className="text-left">Scheduled</th>
                <th className="text-left">Completed</th>
                <th className="text-left">Total</th>
              </tr>
            </thead>
            <tbody>
              {list(report).length === 0 ? (
                <tr><td colSpan={6} className="text-center text-slate-500 py-6">{sectionMessage(report, 'No journey data')}</td></tr>
              ) : report.map((r) => (
                <tr key={r.route_id}>
                  <td className="text-white font-medium">{r.route_name}</td>
                  <td className="text-slate-400">{r.origin} → {r.destination}</td>
                  <td className="text-slate-400">{r.train_count}</td>
                  <td className="text-slate-400">{r.scheduled_count}</td>
                  <td className="text-slate-400">{r.completed_count}</td>
                  <td className="text-white font-bold">{r.journey_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </motion.div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
          transition={{ delay: 0.45 }}
          className="lg:col-span-2 glass rounded-2xl border border-[rgba(0,229,255,0.10)] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/5">
            <h3 className={headingClass}>Recent Bookings</h3>
          </div>
          <table className="w-full table-glass">
            <thead>
              <tr>
                <th className="text-left">ID</th>
                <th className="text-left">Passenger</th>
                <th className="text-left">Method</th>
                <th className="text-left">Status</th>
                <th className="text-left">Date</th>
              </tr>
            </thead>
            <tbody>
              {recentBookings.length === 0 ? (
                <tr><td colSpan={5} className="text-center text-slate-500 py-6">{sectionMessage(bookings, 'No bookings found')}</td></tr>
              ) : recentBookings.map(b => (
                <tr key={b.booking_id}>
                  <td className="text-slate-500 font-mono text-xs">#{b.booking_id}</td>
                  <td className="text-white font-medium">{b.full_name}</td>
                  <td className="text-slate-400 capitalize">{b.payment_method?.replace('_', ' ') ?? '—'}</td>
                  <td><StatusBadge status={b.status} /></td>
                  <td className="text-slate-500 text-xs">{formatDate(b.booking_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </motion.div>

        <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
          transition={{ delay: 0.5 }}
          className={cardClass}>
          <h3 className={`${headingClass} mb-5`}>Quick Actions</h3>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label:'Add New Train',   icon:Train,      path:'/admin/trains'   },
              { label:'Manage Users',    icon:Users,      path:'/admin/users'    },
              { label:'Manage Schedule', icon:Navigation, path:'/admin/journeys' },
              { label:'Manage Routes',   icon:Route,      path:'/admin/routes'   },
            ].map(({ label, icon: Icon, path }) => (
              <button key={label}
                onClick={() => navigate(path)}
                className="btn-cyan p-4 rounded-xl flex flex-col items-center gap-2 text-center text-xs font-semibold h-20">
                <Icon className="w-5 h-5" />
                {label}
              </button>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
