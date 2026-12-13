import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Printer, ArrowLeft, Train } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { getBookingById } from '../../api/bookings.api';
import { errorMessage } from '../../api/axios';
import { PageBackground } from '../../components/ui/PageBackground';
import { StatusBadge } from '../../components/ui/Badge';
import { formatDate, formatTime } from '../../utils/formatDate';
import { formatPrice } from '../../utils/formatPrice';
import ticketBg from '../../assets/profile_history_background.png';

// What a gate checker needs without looking anything up (FR-12): the booking,
// the journey and train, the departure, and each valid seat as carriage-seat.
const qrPayload = (rows) => {
  const first = rows[0];
  const seats = rows
    .filter((r) => r.ticket_status !== 'cancelled')
    .map((r) => `C${r.carriage_number}-${r.seat_number}`)
    .join(',');
  return [
    'RAIL-EGYPT',
    `booking:${first.booking_id}`,
    `journey:${first.journey_id}`,
    `train:${first.train_number}`,
    `departs:${new Date(first.departure_date_time).toISOString()}`,
    `seats:${seats || 'none'}`,
  ].join('|');
};

function Field({ label, children }) {
  return (
    <div>
      <div className="text-slate-600 text-[10px] uppercase tracking-widest mb-0.5">{label}</div>
      <div className="text-white text-sm font-semibold">{children}</div>
    </div>
  );
}

export function BookingDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    getBookingById(id)
      .then(setRows)
      .catch((err) => setError(errorMessage(err, 'Failed to load booking.')))
      .finally(() => setLoading(false));
  }, [id]);

  const booking = rows[0];

  return (
    <div className="min-h-screen bg-navy relative overflow-hidden">
      <PageBackground src={ticketBg} opacity={0.85} fixed className="print:hidden" />
      <div className="relative z-10 max-w-lg mx-auto px-4 py-10">
        <button
          onClick={() => navigate(-1)}
          className="print:hidden flex items-center gap-2 text-slate-400 hover:text-white transition-colors mb-8 text-sm"
        >
          <ArrowLeft className="w-4 h-4" /> Back to My Bookings
        </button>

        {loading && <div className="text-center text-slate-400 py-20">Loading ticket…</div>}

        {!loading && error && <div className="text-center text-red-400 py-20">{error}</div>}

        {!loading && !error && booking && (
          <>
            <motion.div
              initial={{ opacity: 0, y: 30, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.4 }}
              className="rounded-2xl overflow-hidden"
              style={{
                background: 'linear-gradient(160deg,rgba(15,25,45,0.95) 0%,rgba(8,14,28,0.98) 100%)',
                border: '1px solid rgba(0,229,255,0.15)',
                boxShadow: '0 30px 80px rgba(0,0,0,0.7), 0 0 60px rgba(0,229,255,0.05)',
              }}
            >
              <div className="px-8 pt-8 pb-6 text-center border-b border-dashed border-[rgba(255,255,255,0.10)]">
                <div className="flex items-center justify-center gap-3 mb-3">
                  <div
                    className="w-12 h-12 rounded-full flex items-center justify-center"
                    style={{
                      background: 'radial-gradient(circle,rgba(245,158,11,0.15) 0%,transparent 70%)',
                      border: '1px solid rgba(245,158,11,0.25)',
                    }}
                  >
                    <Train className="w-6 h-6 text-[#f59e0b]" />
                  </div>
                  <div>
                    <div className="text-white font-black text-xl tracking-[0.2em]">
                      TRAIN {booking.train_number}
                    </div>
                    <div className="text-[#f59e0b] text-[10px] uppercase tracking-[0.3em] font-bold">
                      {booking.train_type} · Official Ticket
                    </div>
                  </div>
                </div>
                <div className="mt-2">
                  <StatusBadge status={booking.payment_status} />
                </div>
              </div>

              <div className="relative h-5 flex items-center">
                <div className="absolute -left-3 w-6 h-6 rounded-full bg-[#070b14]" />
                <div className="absolute -right-3 w-6 h-6 rounded-full bg-[#070b14]" />
                <div className="w-full border-t-2 border-dashed border-[rgba(255,255,255,0.08)]" />
              </div>

              <div className="px-8 py-6">
                <div className="text-[#00e5ff] text-[10px] font-bold uppercase tracking-widest mb-3">
                  {booking.route_name}
                </div>
                <div className="text-white font-semibold text-sm mb-4">
                  {booking.origin} → {booking.destination}
                </div>

                <div className="grid grid-cols-3 gap-3 mb-4">
                  <Field label="Date">{formatDate(booking.departure_date_time)}</Field>
                  <Field label="Departs">{formatTime(booking.departure_date_time)}</Field>
                  <Field label="Arrives">{formatTime(booking.arrival_date_time)}</Field>
                </div>

                <div className="mb-4 space-y-2">
                  <div className="text-slate-600 text-[10px] uppercase tracking-widest mb-0.5">
                    {rows.length > 1 ? `Passengers (${rows.length})` : 'Passenger'}
                  </div>
                  {rows.map((t) => (
                    <div key={t.ticket_id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-white font-semibold">{t.passenger_name}</span>
                      <span className="flex items-center gap-2 text-slate-400 text-xs">
                        Carriage {t.carriage_number} · Seat {t.seat_number} · <span className="capitalize">{t.class}</span> · {formatPrice(t.price_paid)}
                        <StatusBadge status={t.ticket_status} dot={false} />
                      </span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3 mb-4">
                  <Field label="Booking ID">
                    <span className="text-[#f59e0b] font-mono font-bold">#{booking.booking_id}</span>
                  </Field>
                  <Field label="Total">{formatPrice(booking.total_amount)}</Field>
                </div>

                <div className="flex gap-4 items-center mt-5 pt-4 border-t border-[rgba(255,255,255,0.06)]">
                  <div className="flex-1 text-slate-500 text-xs italic">
                    Present this QR code at the gate
                  </div>
                  <div className="rounded-xl overflow-hidden bg-white p-2">
                    <QRCodeSVG value={qrPayload(rows)} size={96} level="M" />
                  </div>
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="mt-5 print:hidden"
            >
              <button
                onClick={() => window.print()}
                className="w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2"
                style={{
                  background: 'rgba(245,158,11,0.10)',
                  border: '1px solid rgba(245,158,11,0.30)',
                  color: '#f59e0b',
                }}
              >
                <Printer className="w-4 h-4" /> Print / Save as PDF
              </button>
            </motion.div>
          </>
        )}
      </div>
    </div>
  );
}
