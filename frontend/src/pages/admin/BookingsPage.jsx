import { useState, useEffect, useCallback } from 'react';
import { Search, RefreshCw, Eye, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { getAllBookings, getBookingById, cancelBooking } from '../../api/bookings.api';
import { errorMessage } from '../../api/axios';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/Badge';
import { Pagination } from '../../components/ui/Pagination';
import { usePagination } from '../../hooks/usePagination';
import { formatDateTime } from '../../utils/formatDate';
import { formatPrice } from '../../utils/formatPrice';

const PAGE_SIZE = 20;

const PAYMENT_STATUSES = ['pending', 'paid', 'cancelled', 'refunded'];
const PAYMENT_METHODS = ['credit_card', 'wallet', 'cash'];
const label = (value) => value?.replace('_', ' ') ?? '—';

const isCancelled = (b) => b.status === 'cancelled' || ['cancelled', 'refunded'].includes(b.payment_status);

function matchesSearch(b, term) {
  if (!term) return true;
  return [b.full_name, b.email, b.train_number, String(b.booking_id)]
    .some((field) => field?.toLowerCase().includes(term));
}

function BookingModal({ booking, onClose }) {
  const [tickets, setTickets] = useState(null);

  useEffect(() => {
    if (!booking) return;
    setTickets(null);
    getBookingById(booking.booking_id)
      .then(setTickets)
      .catch((err) => { toast.error(errorMessage(err, 'Failed to load booking details.')); onClose(); });
  }, [booking, onClose]);

  return (
    <Modal isOpen={!!booking} onClose={onClose} title={booking ? `Booking #${booking.booking_id}` : ''} size="lg">
      {booking && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div><div className="text-slate-500 text-xs uppercase mb-0.5">Customer</div><div className="text-white">{booking.full_name}</div><div className="text-slate-400 text-xs">{booking.email}</div></div>
            <div><div className="text-slate-500 text-xs uppercase mb-0.5">Trip</div><div className="text-white">{booking.origin} → {booking.destination}</div><div className="text-slate-400 text-xs">Train {booking.train_number} · {formatDateTime(booking.departure_date_time)}</div></div>
            <div><div className="text-slate-500 text-xs uppercase mb-0.5">Payment</div><div className="text-white capitalize">{label(booking.payment_method)} · {formatPrice(booking.total_amount)}</div></div>
            <div><div className="text-slate-500 text-xs uppercase mb-0.5">Booked</div><div className="text-white">{formatDateTime(booking.booking_date)}</div></div>
          </div>

          <table className="w-full table-glass">
            <thead>
              <tr>
                <th className="text-left">PASSENGER</th>
                <th className="text-left">SEAT</th>
                <th className="text-left">CLASS</th>
                <th className="text-left">PRICE</th>
                <th className="text-left">TICKET</th>
              </tr>
            </thead>
            <tbody>
              {!tickets && (
                <tr><td colSpan={5} className="text-center py-6 text-slate-600">Loading…</td></tr>
              )}
              {tickets?.map((t) => (
                <tr key={t.ticket_id}>
                  <td className="text-white">{t.passenger_name}</td>
                  <td className="text-slate-300 text-sm">Carriage {t.carriage_number} · {t.seat_number}</td>
                  <td className="text-slate-300 text-sm capitalize">{t.class}</td>
                  <td className="text-slate-300 text-sm">{formatPrice(t.price_paid)}</td>
                  <td><StatusBadge status={t.ticket_status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

export function BookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusF, setStatusF] = useState('all');
  const [methodF, setMethodF] = useState('all');
  const [selected, setSelected] = useState(null);
  const closeModal = useCallback(() => setSelected(null), []);

  const fetchBookings = () => {
    setLoading(true);
    getAllBookings()
      .then(setBookings)
      .catch((err) => toast.error(errorMessage(err, 'Failed to load bookings.')))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchBookings(); }, []);

  const term = search.trim().toLowerCase();
  const filtered = bookings.filter((b) =>
    matchesSearch(b, term) &&
    (statusF === 'all' || b.payment_status === statusF) &&
    (methodF === 'all' || b.payment_method === methodF));
  const pager = usePagination(filtered, PAGE_SIZE);

  const handleCancel = async (b) => {
    if (!window.confirm(`Cancel booking #${b.booking_id} for ${b.full_name}? Its seats will be released.`)) return;
    try {
      await cancelBooking(b.booking_id);
      toast.success('Booking cancelled');
      fetchBookings();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not cancel the booking.'));
    }
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="text-[#00e5ff] text-xs font-bold uppercase tracking-widest mb-1">Admin Panel</div>
          <h1 className="text-3xl font-black text-white">BOOKINGS</h1>
        </div>
        <button onClick={fetchBookings} className="btn-cyan px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="glass rounded-2xl p-4 mb-5 border border-[rgba(0,229,255,0.08)] flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search by name, email, booking ID or train..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-glass pl-10 h-9 text-sm"
          />
        </div>
        <select value={statusF} onChange={(e) => setStatusF(e.target.value)} className="input-glass h-9 text-sm w-40 capitalize">
          <option value="all">All statuses</option>
          {PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={methodF} onChange={(e) => setMethodF(e.target.value)} className="input-glass h-9 text-sm w-40 capitalize">
          <option value="all">All methods</option>
          {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{label(m)}</option>)}
        </select>
      </div>

      <div className="glass rounded-2xl border border-[rgba(0,229,255,0.08)] overflow-x-auto">
        <table className="w-full table-glass">
          <thead>
            <tr>
              <th className="text-left">BOOKING</th>
              <th className="text-left">CUSTOMER</th>
              <th className="text-left">TRAIN</th>
              <th className="text-left">DEPARTURE</th>
              <th className="text-left">SEATS</th>
              <th className="text-left">AMOUNT</th>
              <th className="text-left">STATUS</th>
              <th className="text-left">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {!loading && pager.pageItems.map((b) => (
              <tr key={`${b.booking_id}-${b.journey_id}`} className="cursor-pointer hover:bg-white/[0.02] transition-colors" onClick={() => setSelected(b)}>
                <td><span className="text-[#f59e0b] font-mono font-bold">#{b.booking_id}</span></td>
                <td>
                  <div className="text-white font-semibold">{b.full_name}</div>
                  <div className="text-slate-500 text-xs">{b.email}</div>
                </td>
                <td><span className="text-slate-300 text-sm">{b.train_number}</span></td>
                <td><span className="text-slate-400 text-sm">{formatDateTime(b.departure_date_time)}</span></td>
                <td><span className="text-slate-300 text-sm">{b.seat_count} ({b.seats})</span></td>
                <td>
                  <div className="text-white text-sm">{formatPrice(b.total_amount)}</div>
                  <div className="text-slate-500 text-xs capitalize">{label(b.payment_method)}</div>
                </td>
                <td><StatusBadge status={b.payment_status} /></td>
                <td onClick={(e) => e.stopPropagation()}>
                  <div className="flex gap-2">
                    <button onClick={() => setSelected(b)} className="btn-cyan px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1">
                      <Eye className="w-3 h-3" /> View
                    </button>
                    {!isCancelled(b) && (
                      <button
                        onClick={() => handleCancel(b)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all"
                        style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171' }}
                      >
                        <X className="w-3 h-3" /> Cancel
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}

            {(loading || filtered.length === 0) && (
              <tr>
                <td colSpan={8} className="text-center py-12 text-slate-600">
                  {loading ? 'Loading…' : 'No bookings found'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination {...pager} />

      <BookingModal booking={selected} onClose={closeModal} />
    </div>
  );
}
