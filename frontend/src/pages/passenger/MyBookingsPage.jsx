import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, X, Clock, Train } from 'lucide-react';
import toast from 'react-hot-toast';
import { cancelBooking, getMyBookingHistory } from '../../api/bookings.api';
import { errorMessage } from '../../api/axios';
import { PageBackground } from '../../components/ui/PageBackground';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { formatDateLong, formatTime, isPast } from '../../utils/formatDate';
import { formatPrice } from '../../utils/formatPrice';
import myBookingsBg from '../../assets/profile_history_background.png';

// Trip status is derived (FR-10), not stored: cancelled bookings, else past vs. future departure.
const TRIP_STATUS = {
  upcoming:  { label: 'Upcoming',  variant: 'gold' },
  completed: { label: 'Completed', variant: 'info' },
  cancelled: { label: 'Cancelled', variant: 'error' },
};

const TABS = [{ key: 'all', label: 'All' }, ...Object.entries(TRIP_STATUS).map(([key, s]) => ({ key, label: s.label }))];

function tripStatus(booking) {
  if (booking.status === 'cancelled' || ['cancelled', 'refunded'].includes(booking.payment_status)) return 'cancelled';
  return isPast(booking.departure_date_time) ? 'completed' : 'upcoming';
}

export function MyBookingsPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('all');
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchBookings = () =>
    getMyBookingHistory()
      .then(setBookings)
      .catch((err) => toast.error(errorMessage(err, 'Failed to load your bookings.')))
      .finally(() => setLoading(false));

  useEffect(() => { fetchBookings(); }, []);

  const filtered = bookings
    .map((b) => ({ ...b, trip: tripStatus(b) }))
    .filter((b) => tab === 'all' || b.trip === tab);

  const handleCancel = async (bookingId) => {
    if (!window.confirm('Cancel this booking? The seats will be released.')) return;
    try {
      await cancelBooking(bookingId);
      toast.success('Booking cancelled');
      fetchBookings();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not cancel the booking.'));
    }
  };

  const emptyTitle = tab === 'all' ? 'No bookings yet' : `No ${TRIP_STATUS[tab].label.toLowerCase()} bookings`;

  return (
    <div className="min-h-screen bg-navy relative overflow-hidden">
      <PageBackground src={myBookingsBg} opacity={0.9} fixed />

      <div className="relative z-10 max-w-3xl mx-auto px-4 py-12">
        <motion.h1
          initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}
          className="text-3xl font-black text-white text-center mb-8"
        >
          My Bookings History
        </motion.h1>

        <div className="flex items-center justify-center gap-2 mb-8">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className="px-4 py-1.5 rounded-full text-sm font-semibold transition-all"
              style={tab === t.key ? {
                background: 'rgba(0,229,255,0.12)',
                border: '1px solid rgba(0,229,255,0.4)',
                color: '#00e5ff',
                boxShadow: '0 0 12px rgba(0,229,255,0.2)',
              } : {
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
                color: '#4a6080',
              }}>
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => <SkeletonCard key={i} />)}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="train"
            title={emptyTitle}
            description={tab === 'all' ? 'Your booked trips will appear here.' : 'Nothing in this category.'}
            action={tab === 'all' ? () => navigate('/') : undefined}
            actionLabel="Find a train"
          />
        ) : (
          <div className="space-y-3">
            <AnimatePresence mode="popLayout">
              {filtered.map((b, i) => {
                const trip = TRIP_STATUS[b.trip];
                return (
                  <motion.div key={`${b.booking_id}-${b.journey_id}`}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ delay: i * 0.06 }}
                    className="rounded-2xl overflow-hidden"
                    style={{
                      background: 'rgba(10,18,35,0.80)',
                      backdropFilter: 'blur(20px)',
                      border: '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 px-5 py-2 border-b border-white/5">
                      <Badge variant={trip.variant} dot>{trip.label}</Badge>
                      <span className="text-xs text-slate-500 font-mono">#{b.booking_id}</span>
                    </div>

                    <div className="p-5">
                      <div className="flex items-start justify-between gap-3 mb-1">
                        <h3 className="text-white font-black text-sm">{b.route_name}</h3>
                        <span className="text-[#f59e0b] font-bold text-sm">{formatPrice(b.total_amount)}</span>
                      </div>
                      <p className="text-slate-400 text-sm mb-1">{b.origin} → {b.destination}</p>
                      <p className="text-slate-500 text-xs flex items-center gap-1.5 mb-1">
                        <Clock className="w-3 h-3" />
                        {formatDateLong(b.departure_date_time)} • {formatTime(b.departure_date_time)} – {formatTime(b.arrival_date_time)}
                      </p>
                      <p className="text-slate-500 text-xs flex items-center gap-1.5 mb-1">
                        <Train className="w-3 h-3" />
                        {b.train_number} • {b.seat_count} {Number(b.seat_count) === 1 ? 'seat' : 'seats'} ({b.seats})
                        <span className="ml-1"><StatusBadge status={b.payment_status} dot={false} /></span>
                      </p>
                      {/* FR-10: a journey the operator cancelled, or the delay to expect */}
                      {b.trip === 'upcoming' && b.journey_status === 'cancelled' && (
                        <p className="text-xs font-semibold text-[#f87171] mb-1">This journey was cancelled by the operator.</p>
                      )}
                      {b.trip === 'upcoming' && b.journey_status !== 'cancelled' && b.expected_delay_minutes != null && (
                        <p className={`text-xs mb-1 ${b.expected_delay_minutes >= 18 ? 'text-[#fbbf24]' : 'text-[#4ade80]'}`}>
                          Expected delay about {b.expected_delay_minutes} min
                          {b.expected_delay_minutes >= 18 ? ' — allow extra time' : ''}
                        </p>
                      )}
                      <div className="mb-3" />

                      <div className="flex gap-2">
                        <button
                          onClick={() => navigate(`/my-bookings/${b.booking_id}`)}
                          className="btn-cyan px-4 py-2 text-xs rounded-lg font-semibold flex items-center gap-1.5">
                          <Eye className="w-3.5 h-3.5" /> View Ticket
                        </button>
                        {b.trip === 'upcoming' && (
                          <button
                            onClick={() => handleCancel(b.booking_id)}
                            className="px-4 py-2 text-xs rounded-lg font-semibold flex items-center gap-1.5 transition-all"
                            style={{
                              background: 'rgba(239,68,68,0.06)',
                              border: '1px solid rgba(239,68,68,0.25)',
                              color: '#f87171',
                            }}>
                            <X className="w-3.5 h-3.5" /> Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
