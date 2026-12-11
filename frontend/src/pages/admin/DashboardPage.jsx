import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Train, Navigation, Ticket, Users, Plus, Bell, Mail,
         TrendingUp, TrendingDown } from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';
import { getTrainCounts, getTrainCapacity } from '../../api/trains.api';
import { getJourneyCount, getJourneyReports } from '../../api/journeys.api';
import { getAllBookings } from '../../api/bookings.api';
import { getUsers } from '../../api/users.api';
import { formatDate } from '../../utils/formatDate';

const STATUS_COLORS = {
  confirmed: 'text-[#00e5ff] bg-[rgba(0,229,255,0.1)] border-[rgba(0,229,255,0.25)]',
  pending:   'text-[#a855f7] bg-[rgba(168,85,247,0.1)] border-[rgba(168,85,247,0.25)]',
  cancelled: 'text-[#ef4444] bg-[rgba(239,68,68,0.1)] border-[rgba(239,68,68,0.25)]',
  paid:      'text-[#4ade80] bg-[rgba(74,222,128,0.1)] border-[rgba(74,222,128,0.25)]',
};

export function DashboardPage() {
  const navigate = useNavigate();
  const [bookings,     setBookings]     = useState([]);
  const [bookingTrend, setBookingTrend] = useState([]);
  const [trainStatus,  setTrainStatus]  = useState([]);
  const [kpi,          setKpi]          = useState({
    trains: '—', journeys: '—', bookings: '—', users: '—'
  });
  const [fleetCapacity, setFleetCapacity] = useState([]);
  const [journeyReport, setJourneyReport] = useState([]);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [trainsRes, journeysRes, bookingsRes, usersRes, capacityRes, reportRes] = await Promise.all([
          getTrainCounts(),
          getJourneyCount(),
          getAllBookings(),
          getUsers(),
          getTrainCapacity(),
          getJourneyReports(),
        ]);
        setFleetCapacity(capacityRes?.data?.data ?? []);
        setJourneyReport(reportRes?.data?.data ?? []);

        // ── KPI ────────────────────────────────────────────────
        const trainsStatusCounts = trainsRes?.data?.data?.trainsStatusCounts ?? [];
        const totalTrains = trainsStatusCounts.reduce((sum, t) => sum + Number(t.Number), 0);

        const journeyCounts = journeysRes?.data?.data ?? [];
const totalJourneys = journeyCounts.reduce((sum, j) => sum + Number(j.number_of_journeys ?? 0), 0);

        const allBookings = bookingsRes?.data?.bookings ?? [];
        const allUsers    = usersRes?.data?.data ?? [];

        setKpi({
          trains:   totalTrains   || '—',
          journeys: totalJourneys || '—',
          bookings: allBookings.length || '—',
          users:    allUsers.length    || '—',
        });

        // ── Train status donut ─────────────────────────────────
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

      } catch (err) {
        console.error("Dashboard fetch error", err);
      }
    };
    fetchAll();
  }, []);

  const KPI = [
    { label:'Total Trains',   icon:Train,      color:'#00e5ff', bg:'rgba(0,229,255,0.1)',  border:'rgba(0,229,255,0.2)',  val:kpi.trains },
    { label:'Total Journeys', icon:Navigation, color:'#4ade80', bg:'rgba(74,222,128,0.1)', border:'rgba(74,222,128,0.2)', val:kpi.journeys },
    { label:'Bookings',       icon:Ticket,     color:'#a855f7', bg:'rgba(168,85,247,0.1)', border:'rgba(168,85,247,0.2)', val:kpi.bookings },
    { label:'Users',          icon:Users,      color:'#f59e0b', bg:'rgba(245,158,11,0.1)', border:'rgba(245,158,11,0.2)', val:kpi.users },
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
          <button className="w-10 h-10 rounded-xl glass border border-[rgba(0,229,255,0.12)] flex items-center justify-center text-slate-400 hover:text-[#00e5ff] transition-colors relative">
            <Bell className="w-4 h-4" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500" />
          </button>
          <button className="w-10 h-10 rounded-xl glass border border-[rgba(0,229,255,0.12)] flex items-center justify-center text-slate-400 hover:text-[#00e5ff] transition-colors">
            <Mail className="w-4 h-4" />
          </button>
          <button className="w-10 h-10 rounded-xl gradient-gold flex items-center justify-center">
            <Plus className="w-4 h-4 text-black" />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {KPI.map(({ label, icon: Icon, color, bg, border, val }, i) => (
          <motion.div key={i}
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

      {/* Fleet capacity + journeys by route (PDF FR-19) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.42 }}
          className="glass p-5 rounded-2xl border border-[rgba(0,229,255,0.10)]">
          <h3 className="text-xs font-bold text-[#00e5ff] uppercase tracking-widest mb-4">Fleet Capacity</h3>
          <div className="text-2xl font-black text-white mb-3">
            {fleetCapacity.reduce((sum, c) => sum + (Number(c['Total Seats (MAX Capacity) per train']) || 0), 0).toLocaleString()}
            <span className="text-sm text-slate-500 font-semibold"> total seats</span>
          </div>
          <div className="space-y-1.5">
            {fleetCapacity.map((c, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Train #{c.train_id} · {c['Number of Carriages']} carriages</span>
                <span className="font-bold text-white">{Number(c['Total Seats (MAX Capacity) per train'] || 0).toLocaleString()}</span>
              </div>
            ))}
            {fleetCapacity.length === 0 && <p className="text-slate-500 text-sm">No capacity data</p>}
          </div>
        </motion.div>

        <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.44 }}
          className="lg:col-span-2 glass rounded-2xl border border-[rgba(0,229,255,0.10)] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/5">
            <h3 className="text-xs font-bold text-[#00e5ff] uppercase tracking-widest">Journeys by Route</h3>
          </div>
          <table className="w-full table-glass">
            <thead>
              <tr>
                <th className="text-left">Route</th>
                <th className="text-left">From → To</th>
                <th className="text-left">Train</th>
                <th className="text-left">Journeys</th>
              </tr>
            </thead>
            <tbody>
              {journeyReport.length === 0 ? (
                <tr><td colSpan={4} className="text-center text-slate-500 py-6">No journey data</td></tr>
              ) : journeyReport.map((r, i) => (
                <tr key={i}>
                  <td className="text-white font-medium">{r.route_name}</td>
                  <td className="text-slate-400">{r.origin} → {r.destination}</td>
                  <td className="text-slate-400 font-mono text-xs">{r.train_number}</td>
                  <td className="text-white font-bold">{r['Number of Journeies']}</td>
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
  { label:'View Alerts',     icon:Bell,       path:'/admin/dashboard'},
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