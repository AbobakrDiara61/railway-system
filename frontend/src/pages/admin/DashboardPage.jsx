import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Train, Navigation, Ticket, Users, Plus, Bell, TrendingUp } from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';
import { getTrainCounts } from '../../api/trains.api';
import { getJourneyStatusCounts } from '../../api/journeys.api';
import { getAllBookings } from '../../api/bookings.api';
import { getUsers } from '../../api/users.api';
import { formatDate } from '../../utils/formatDate';
import { TripNotifications } from '../../components/layout/TripNotifications';

// What the "+" in the header offers: the pages where each kind of record is added
const QUICK_ADD = [
  { label: 'Train',    path: '/admin/trains' },
  { label: 'Carriage', path: '/admin/carriages' },
  { label: 'Route',    path: '/admin/routes' },
  { label: 'Station',  path: '/admin/stations' },
  { label: 'Journey',  path: '/admin/journeys' },
];

const STATUS_COLORS = {
  confirmed: 'text-[#00e5ff] bg-[rgba(0,229,255,0.1)] border-[rgba(0,229,255,0.25)]',
  pending:   'text-[#a855f7] bg-[rgba(168,85,247,0.1)] border-[rgba(168,85,247,0.25)]',
  cancelled: 'text-[#ef4444] bg-[rgba(239,68,68,0.1)] border-[rgba(239,68,68,0.25)]',
  paid:      'text-[#4ade80] bg-[rgba(74,222,128,0.1)] border-[rgba(74,222,128,0.25)]',
};

export function DashboardPage() {
  const navigate = useNavigate();

  // The "+" opens a small menu; it closes on a choice, a click elsewhere or Escape
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuRef = useRef(null);
  useEffect(() => {
    if (!addMenuOpen) return undefined;
    const onPointerDown = (event) => {
      if (!addMenuRef.current?.contains(event.target)) setAddMenuOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setAddMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [addMenuOpen]);
  const [bookings,     setBookings]     = useState([]);
  const [bookingTrend, setBookingTrend] = useState([]);
  const [trainStatus,  setTrainStatus]  = useState([]);
  const [kpi, setKpi] = useState({ trains: '—', trainNote: '', journeys: '—', journeyNote: '', bookings: '—', bookingNote: '', users: '—', userNote: '' });

  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    const fetchAll = async () => {
      // Each figure stands on its own: one failed request must not blank the others
      const [trainsRes, journeysRes, bookingsRes, usersRes] = await Promise.allSettled([
        getTrainCounts(),
        getJourneyStatusCounts(),
        getAllBookings(),
        getUsers(),
      ]);
      const value = (result) => (result.status === 'fulfilled' ? result.value : null);
      const failed = [trainsRes, journeysRes, bookingsRes, usersRes].filter((r) => r.status === 'rejected').length;
      setLoadError(failed ? `${failed} of 4 figure groups could not be loaded.` : null);
      const count = (rows, key, wanted) => rows.filter((row) => row[key] === wanted).length;

      // ── KPI: counts from the database ──────────────────────
      const trainsStatusCounts = value(trainsRes)?.data?.data?.trainsStatusCounts ?? [];
      const trainTotal = (status) => trainsStatusCounts.filter((t) => t.status === status).reduce((sum, t) => sum + Number(t.Number), 0);
      const totalTrains = trainsStatusCounts.reduce((sum, t) => sum + Number(t.Number), 0);

      const journeyCounts = value(journeysRes)?.data?.data ?? [];
      const journeyTotal = (status) => journeyCounts.filter((j) => j.status === status).reduce((sum, j) => sum + Number(j.count), 0);
      const totalJourneys = journeyCounts.reduce((sum, j) => sum + Number(j.count), 0);

      const allBookings = value(bookingsRes)?.data?.bookings ?? [];
      const allUsers = value(usersRes)?.data?.data ?? [];

      setKpi({
        trains: totalTrains,
        trainNote: `${trainTotal('active')} active, ${trainTotal('maintenance')} in maintenance`,
        journeys: totalJourneys,
        journeyNote: `${journeyTotal('scheduled')} scheduled, ${journeyTotal('cancelled')} cancelled, ${journeyTotal('completed')} completed`,
        bookings: allBookings.length,
        bookingNote: `${count(allBookings, 'payment_status', 'pending')} pending, ${count(allBookings, 'payment_status', 'paid')} paid, ${count(allBookings, 'payment_status', 'cancelled')} cancelled`,
        users: allUsers.length,
        userNote: `${count(allUsers, 'role', 'passenger')} passengers, ${count(allUsers, 'role', 'admin')} admins, ${count(allUsers, 'role', 'super_admin')} super admins`,
      });

        const COLORS = { active:'#00e5ff', inactive:'#a855f7', maintenance:'#22d3ee' };
        const statusData = trainsStatusCounts.map(t => ({
          name:  t.status,
          value: Number(t.Number),
          color: COLORS[t.status] ?? '#94a3b8',
        }));
        setTrainStatus(statusData);

        // ── Recent bookings ────────────────────────────────────
        const recent = [...allBookings]
          .sort((a, b) => new Date(b.booking_date) - new Date(a.booking_date))
          .slice(0, 4)
          .map(b => ({
            id:       b.booking_id,
            passenger:`User #${b.user_id}`,
            method:   b.payment_method ?? '—',
            status:   b.status ?? '—',
            date:     formatDate(b.booking_date),
          }));
        setBookings(recent);

        // ── Booking trend ──────────────────────────────────────
        const monthNames = ['Jan','Feb','Mar','Apr','May','Jun',
                            'Jul','Aug','Sep','Oct','Nov','Dec'];
        const counts = {};
        allBookings.forEach(b => {
          const key = monthNames[new Date(b.booking_date).getMonth()];
          counts[key] = (counts[key] ?? 0) + 1;
        });
        setBookingTrend(Object.entries(counts).map(([month, bookings]) => ({ month, bookings })));

    };
    fetchAll();
  }, []);

  // Every figure and its breakdown come from the database
  const KPI = [
    { label:'Trains',   icon:Train,      color:'#00e5ff', bg:'rgba(0,229,255,0.1)',  border:'rgba(0,229,255,0.2)',  val:kpi.trains,   note:kpi.trainNote   },
    { label:'Journeys', icon:Navigation, color:'#4ade80', bg:'rgba(74,222,128,0.1)', border:'rgba(74,222,128,0.2)', val:kpi.journeys, note:kpi.journeyNote },
    { label:'Bookings', icon:Ticket,     color:'#a855f7', bg:'rgba(168,85,247,0.1)', border:'rgba(168,85,247,0.2)', val:kpi.bookings, note:kpi.bookingNote },
    { label:'Users',    icon:Users,      color:'#f59e0b', bg:'rgba(245,158,11,0.1)', border:'rgba(245,158,11,0.2)', val:kpi.users,    note:kpi.userNote    },
  ];

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="text-slate-500 text-sm mt-0.5">Welcome back — here's what's happening today</p>
        </div>
        <div className="flex items-center gap-2">
          <TripNotifications />
          <div className="relative" ref={addMenuRef}>
            <button
              type="button"
              onClick={() => setAddMenuOpen((open) => !open)}
              aria-label="Add new"
              aria-haspopup="true"
              aria-expanded={addMenuOpen}
              className="w-10 h-10 rounded-xl gradient-gold flex items-center justify-center"
            >
              <Plus className="w-4 h-4 text-black" />
            </button>
            {addMenuOpen && (
              <div
                role="menu"
                aria-label="Add new"
                className="absolute right-0 top-full mt-2 w-44 glass rounded-xl border border-[rgba(0,229,255,0.12)] p-1 z-50"
              >
                <p className="px-3 py-1.5 text-[11px] uppercase tracking-widest text-slate-500">Add new</p>
                {QUICK_ADD.map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAddMenuOpen(false);
                      navigate(item.path);
                    }}
                    className="block w-full text-left px-3 py-2 text-sm text-slate-300 hover:text-white hover:bg-white/5 rounded-lg"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {loadError && <p role="alert" className="text-sm text-[#fbbf24]">{loadError}</p>}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {KPI.map(({ label, icon: Icon, color, bg, border, val, note }, i) => (
          <motion.div key={i}
            initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
            transition={{ delay: i * 0.08 }}
            className="kpi-card" style={{ borderColor: border }}>
            <div className="flex items-start justify-between mb-4">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center"
                style={{ background: bg, border:`1px solid ${border}` }}>
                <Icon className="w-5 h-5" style={{ color }} />
              </div>
              <span className="text-xs text-slate-500 text-right max-w-[60%]">{note}</span>
            </div>
            <div className="text-2xl font-black text-white mb-1">{val}</div>
            <div className="text-slate-500 text-sm">{label}</div>
          </motion.div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
          transition={{ delay: 0.35 }}
          className="lg:col-span-2 glass p-5 rounded-2xl border border-[rgba(0,229,255,0.10)]">
          <h3 className="text-xs font-bold text-[#00e5ff] uppercase tracking-widest mb-4">
            Bookings Over Last 6 Months
          </h3>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={bookingTrend} margin={{ top:5, right:10, bottom:5, left:0 }}>
              <XAxis dataKey="month" tick={{ fill:'#4a6080', fontSize:11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill:'#4a6080', fontSize:11 }} axisLine={false} tickLine={false} width={30} />
              <Tooltip
                contentStyle={{ background:'rgba(10,18,35,0.95)', border:'1px solid rgba(0,229,255,0.2)', borderRadius:'10px', fontSize:'12px' }}
                labelStyle={{ color:'#00e5ff' }} itemStyle={{ color:'#e2eaf4' }} />
              <Line type="monotone" dataKey="bookings" stroke="#00e5ff" strokeWidth={2}
                dot={{ r:4, fill:'#00e5ff', strokeWidth:0 }} />
            </LineChart>
          </ResponsiveContainer>
        </motion.div>

        <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
          transition={{ delay: 0.4 }}
          className="glass p-5 rounded-2xl border border-[rgba(0,229,255,0.10)]">
          <h3 className="text-xs font-bold text-[#00e5ff] uppercase tracking-widest mb-4">
            Train Status Distribution
          </h3>
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie data={trainStatus} cx="50%" cy="50%" innerRadius={50} outerRadius={75}
                paddingAngle={3} dataKey="value">
                {trainStatus.map((s, i) => <Cell key={i} fill={s.color} opacity={0.85} />)}
              </Pie>
              <Legend iconType="circle" iconSize={8}
                formatter={v => <span style={{ color:'#94a3b8', fontSize:'12px' }}>{v}</span>} />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-2 mt-2">
            {trainStatus.map(s => (
              <div key={s.name} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-slate-400">
                  <span className="w-2 h-2 rounded-full" style={{ background: s.color }} />
                  {s.name}
                </span>
                <span className="font-bold text-white">{s.value}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
          transition={{ delay: 0.45 }}
          className="lg:col-span-2 glass rounded-2xl border border-[rgba(0,229,255,0.10)] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/5">
            <h3 className="text-xs font-bold text-[#00e5ff] uppercase tracking-widest">Recent Bookings</h3>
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
              {bookings.length === 0 ? (
                <tr><td colSpan={5} className="text-center text-slate-500 py-6">No bookings found</td></tr>
              ) : bookings.map(b => (
                <tr key={b.id}>
                  <td className="text-slate-500 font-mono text-xs">#{b.id}</td>
                  <td className="text-white font-medium">{b.passenger}</td>
                  <td className="text-slate-400 capitalize">{b.method}</td>
                  <td>
                    <span className={`badge border text-xs capitalize ${STATUS_COLORS[b.status] ?? 'text-slate-400'}`}>
                      {b.status}
                    </span>
                  </td>
                  <td className="text-slate-500 text-xs">{b.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </motion.div>

        <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
          transition={{ delay: 0.5 }}
          className="glass p-5 rounded-2xl border border-[rgba(0,229,255,0.10)]">
          <h3 className="text-xs font-bold text-[#00e5ff] uppercase tracking-widest mb-5">Quick Actions</h3>
          <div className="grid grid-cols-2 gap-3">
           {[
  { label:'Add New Train',   icon:Train,      path:'/admin/trains'   },
  { label:'Generate Report', icon:TrendingUp, path:'/admin/users'    },
  { label:'Manage Schedule', icon:Navigation, path:'/admin/journeys' },
  { label:'View Alerts',     icon:Bell,       path:'/my-bookings'},
].map(({ label, icon: Icon, path }, i) => (
  <button key={i}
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