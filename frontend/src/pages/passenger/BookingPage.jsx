import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { CreditCard, CheckCircle, ChevronRight, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { createBooking } from '../../api/bookings.api';
import { getJourneyById, getJourneySeats } from '../../api/journeys.api';
import { errorMessage } from '../../api/axios';
import { useAuthStore } from '../../store/authStore';
import { formatDateTime } from '../../utils/formatDate';
import { estimateSeatPrice, formatPrice } from '../../utils/formatPrice';
import { StatusBadge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { PageBackground } from '../../components/ui/PageBackground';
import { MAX_SEATS_PER_BOOKING, bookingClosedReason } from '../../utils/booking';
import bookingBg from '../../assets/booking_flow_background.png';

const STEPS = ['Route Selection', 'Passenger Details', 'Payment', 'Confirmation'];

const PAYMENT_METHODS = [
  { id:'credit_card', label:'CREDIT CARD', sub:'Pay with Visa, Mastercard...', icon:'💳',
    iconBg:'linear-gradient(135deg,rgba(0,229,255,0.15),rgba(0,100,200,0.15))',
    border:'rgba(0,229,255,0.4)', glow:'rgba(0,229,255,0.15)' },
  { id:'wallet', label:'WALLET', sub:'Digital wallets, NilePay...', icon:'⊕',
    iconBg:'linear-gradient(135deg,rgba(168,85,247,0.12),rgba(100,50,200,0.12))',
    border:'rgba(168,85,247,0.25)', glow:'rgba(168,85,247,0.1)' },
  { id:'cash', label:'CASH', sub:'Pay at station...', icon:'👑',
    iconBg:'linear-gradient(135deg,rgba(245,158,11,0.12),rgba(160,100,0,0.12))',
    border:'rgba(245,158,11,0.25)', glow:'rgba(245,158,11,0.1)' },
];

const NATIONAL_ID_PATTERN = /^\d{14}$/;
const EXPIRY_YEARS_AHEAD = 10;

// "MM/YYYY" options from the current month onwards, so an expired card can't be picked.
const expiryOptions = () => {
  const now = new Date();
  return Array.from({ length: EXPIRY_YEARS_AHEAD * 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    return `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  });
};

// Card details are a payment mock: validated for format only and never sent to the server.
const cardError = (card) => {
  if (!/^\d{13,19}$/.test(card.number.replace(/\s/g, ''))) return 'Enter a valid card number';
  if (!card.expiry) return 'Select card expiry';
  if (!/^\d{3,4}$/.test(card.cvv)) return 'Enter valid CVV (3-4 digits)';
  if (!card.name.trim()) return 'Enter cardholder name';
  return null;
};

const passengerError = (seat, p) => {
  if (!p?.name?.trim()) return `Please enter passenger name for seat ${seat.seat_number}`;
  if (!NATIONAL_ID_PATTERN.test(p?.national_id?.trim() ?? '')) return `National ID for seat ${seat.seat_number} must be 14 digits`;
  return null;
};

const SummaryRows = ({ rows, separator = '' }) => (
  <div className="space-y-3">
    {rows.map(([k, v]) => (
      <div key={k} className="flex justify-between text-sm">
        <span className="text-slate-500">{k}{separator}</span>
        <span className="text-white font-medium text-right max-w-[55%]">{v}</span>
      </div>
    ))}
  </div>
);

function Notice({ title, message, action, onAction }) {
  return (
    <div className="min-h-screen bg-navy flex items-center justify-center p-6">
      <div className="glass rounded-2xl p-8 max-w-md text-center">
        <h2 className="text-white font-bold text-xl mb-3">{title}</h2>
        <p className="text-slate-400 text-sm mb-6">{message}</p>
        <button onClick={onAction} className="btn-gold px-6 py-3 rounded-xl font-bold text-sm">{action}</button>
      </div>
    </div>
  );
}

export function BookingPage() {
  const navigate = useNavigate();
  const { id }   = useParams();
  const location = useLocation();
  const { user } = useAuthStore();

  const seatIds = useMemo(() => location.state?.seatIds ?? [], [location.state]);

  const [journey,   setJourney]   = useState(null);
  const [seats,     setSeats]     = useState([]);
  const [loading,   setLoading]   = useState(seatIds.length > 0);
  const [loadError, setLoadError] = useState(null);

  const [step,      setStep]      = useState(1);
  const [payMethod, setPayMethod] = useState('credit_card');
  const [submitting, setSubmitting] = useState(false);
  const [card,      setCard]      = useState({ number:'', expiry:'', cvv:'', name:'' });
  const [booking,   setBooking]   = useState(null);

  const [passengers, setPassengers] = useState(() => Object.fromEntries(
    seatIds.map((seatId, idx) => [seatId, {
      name:        idx === 0 ? (user?.full_name ?? '') : '',
      national_id: idx === 0 ? (user?.national_id ?? '') : '',
    }])
  ));

  const expiries = useMemo(expiryOptions, []);

  useEffect(() => {
    if (!seatIds.length) return;
    let cancelled = false;
    Promise.all([getJourneyById(id), getJourneySeats(id)])
      .then(([j, s]) => { if (!cancelled) { setJourney(j); setSeats(s); } })
      .catch(err => { if (!cancelled) setLoadError(errorMessage(err, 'Failed to load this journey.')); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, seatIds]);

  const selectedSeats = useMemo(
    () => seats.filter(s => seatIds.includes(s.seat_id)),
    [seats, seatIds],
  );
  const backToSeats = () => navigate(`/journeys/${id}`);

  // A refresh or direct URL loses the router state that carries the seat selection.
  if (!seatIds.length) {
    return <Notice title="No seats selected" action="Back to seat selection" onAction={backToSeats}
      message="Your seat selection was lost (page refreshed or opened directly). Please pick your seats again." />;
  }
  if (seatIds.length > MAX_SEATS_PER_BOOKING) {
    return <Notice title="Too many seats" action="Back to seat selection" onAction={backToSeats}
      message={`A booking can hold at most ${MAX_SEATS_PER_BOOKING} seats.`} />;
  }
  if (loading) {
    return (
      <div className="min-h-screen bg-navy">
        <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
          <Skeleton className="h-14 w-full rounded-2xl" />
          <Skeleton className="h-80 w-full rounded-2xl" />
        </div>
      </div>
    );
  }
  if (loadError) {
    return <Notice title="Journey unavailable" message={loadError} action="Back to seat selection" onAction={backToSeats} />;
  }

  const closedReason = bookingClosedReason(journey);
  const takenSeats = selectedSeats.filter(s => s.status === 'booked');
  if (!booking && closedReason) {
    return <Notice title="Booking closed" message={closedReason} action="Search other journeys" onAction={() => navigate('/trains/search')} />;
  }
  if (!booking && (takenSeats.length || selectedSeats.length !== seatIds.length)) {
    const which = takenSeats.length ? `Seat(s) ${takenSeats.map(s => s.seat_number).join(', ')} were` : 'Some selected seats are';
    return <Notice title="Seats no longer available" action="Choose seats again" onAction={backToSeats}
      message={`${which} no longer available. Please pick your seats again.`} />;
  }

  const pricePerSeat = estimateSeatPrice(journey.distance_km);
  const estimatedTotal = pricePerSeat * selectedSeats.length;
  const seatList = selectedSeats.map(s => s.seat_number).join(', ');
  const journeyRows = [
    ['Train', journey.train_number],
    ['From',  journey.origin_station_name],
    ['To',    journey.destination_station_name],
    ['Departs', formatDateTime(journey.departure_date_time)],
    ['Seats', seatList],
  ];

  const updatePassenger = (seatId, field, value) =>
    setPassengers(prev => ({ ...prev, [seatId]: { ...prev[seatId], [field]: value } }));

  const handleContinue = () => {
    if (step === 2) {
      const error = selectedSeats.map(s => passengerError(s, passengers[s.seat_id])).find(Boolean);
      if (error) { toast.error(error); return; }
    }
    setStep(s => s + 1);
  };

  const handleConfirm = async () => {
    if (payMethod === 'credit_card') {
      const error = cardError(card);
      if (error) { toast.error(error); return; }
    }
    setSubmitting(true);
    try {
      // The server computes the price and payment status — only seats and the method are sent.
      const created = await createBooking({
        journey_id: Number(id),
        seats: selectedSeats.map(s => ({
          seat_id:               s.seat_id,
          passenger_name:        passengers[s.seat_id].name.trim(),
          passenger_national_id: passengers[s.seat_id].national_id.trim(),
        })),
        payment_method: payMethod,
        payment_transaction_id: `TXN-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      });
      setBooking(created);
      setStep(4);
    } catch (err) {
      toast.error(errorMessage(err, 'Booking failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const isPaid = booking?.payment_status === 'paid';

  return (
    <div className="min-h-screen bg-navy relative">
      <PageBackground src={bookingBg} opacity={0.15} fixed />
      <div className="relative z-10 max-w-6xl mx-auto px-4 py-8">

        {step < 4 && (
          <button onClick={() => (step > 1 ? setStep(s => s - 1) : backToSeats())}
            className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors mb-6 text-sm">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
        )}

        <div className="glass mb-8 rounded-2xl overflow-hidden border border-[rgba(245,158,11,0.15)]">
          <div className="flex">
            {STEPS.map((s, i) => {
              const n = i + 1;
              const isActive = step === n;
              const isDone   = step > n;
              return (
                <div key={s} className="flex-1 relative">
                  <div className={`flex items-center justify-center gap-2 py-4 text-sm font-semibold transition-all ${
                    isActive ? 'text-black' : isDone ? 'text-[#4ade80]' : 'text-slate-600'
                  }`} style={isActive ? {
                    background:'linear-gradient(135deg,#f59e0b,#d97706)',
                  } : isDone ? { background:'rgba(34,197,94,0.08)' } : {}}>
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${
                      isActive ? 'bg-black/20' : isDone ? 'bg-[#4ade80] text-black' : 'bg-white/8 text-slate-600'
                    }`}>
                      {isDone ? '✓' : n}
                    </span>
                    <span className="hidden sm:block">{n}. {s}</span>
                  </div>
                  {i < STEPS.length - 1 && (
                    <div className="absolute right-0 top-0 bottom-0 w-px bg-[rgba(255,255,255,0.06)]" />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {step === 4 && booking ? (
          <motion.div initial={{ opacity:0, scale:0.95 }} animate={{ opacity:1, scale:1 }}
            className="max-w-lg mx-auto text-center glass p-12 rounded-2xl border border-[rgba(74,222,128,0.2)]">
            <div className="w-20 h-20 rounded-full bg-[rgba(74,222,128,0.12)] border border-[rgba(74,222,128,0.3)] flex items-center justify-center mx-auto mb-6">
              <CheckCircle className="w-10 h-10 text-[#4ade80]" />
            </div>
            <h2 className="text-2xl font-black text-white mb-2">{isPaid ? 'Booking Confirmed!' : 'Booking Reserved'}</h2>
            <p className="text-slate-400 mb-8">
              {isPaid
                ? 'Your payment was received and your tickets are booked.'
                : 'Your seats are reserved. Please pay at the station before departure.'}
            </p>
            <div className="glass-sm p-4 rounded-xl mb-8 text-left space-y-3">
              <SummaryRows rows={[
                ['Booking', `#${booking.booking_id}`],
                ['Train',   journey.train_number],
                ['From',    journey.origin_station_name],
                ['To',      journey.destination_station_name],
                ['Seats',   seatList],
              ]} />
              <div className="flex justify-between items-center text-sm">
                <span className="text-slate-500">Payment</span>
                <StatusBadge status={booking.payment_status} />
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">{isPaid ? 'Total Paid' : 'Amount Due'}</span>
                <span className="text-[#f59e0b] font-bold">{formatPrice(booking.total_amount)}</span>
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => navigate(`/my-bookings/${booking.booking_id}`)} className="btn-navy flex-1 py-3 text-sm rounded-xl font-semibold">View Ticket</button>
              <button onClick={() => navigate('/')} className="btn-gold flex-1 py-3 text-sm rounded-xl font-bold">Back to Home</button>
            </div>
          </motion.div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <AnimatePresence mode="wait">
                {step === 1 && (
                  <motion.div key="route"
                    initial={{ opacity:0, x:20 }} animate={{ opacity:1, x:0 }}
                    className="glass p-6 rounded-2xl border border-[rgba(0,229,255,0.12)]">
                    <h3 className="text-white font-semibold mb-4">Route Summary</h3>
                    <SummaryRows rows={[
                      ...journeyRows,
                      ['Arrives', formatDateTime(journey.arrival_date_time)],
                      ['Distance', `${journey.distance_km} km`],
                    ]} />
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.div key="passenger"
                    initial={{ opacity:0, x:20 }} animate={{ opacity:1, x:0 }}
                    className="glass p-6 rounded-2xl border border-[rgba(0,229,255,0.12)] space-y-4">
                    <h3 className="text-white font-semibold text-lg mb-1">Passenger Details</h3>
                    <p className="text-slate-400 text-xs mb-4">Please enter the details for each passenger. Tickets will be issued accordingly.</p>
                    <div className="space-y-4">
                      {selectedSeats.map((seat, idx) => (
                        <div key={seat.seat_id} className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3">
                          <div className="flex items-center justify-between pb-2 border-b border-white/5">
                            <span className="text-[#00e5ff] font-bold text-sm">
                              Passenger {idx + 1} — Seat {seat.seat_number}
                            </span>
                            <span className="text-xs uppercase px-2 py-0.5 rounded bg-white/10 text-slate-300">
                              Carriage {seat.carriage_number} ({seat.class})
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="text-xs text-slate-400 mb-1 block">Full Name *</label>
                              <input
                                className="input-glass w-full"
                                placeholder="e.g. Ahmed Hassan"
                                value={passengers[seat.seat_id]?.name ?? ''}
                                onChange={e => updatePassenger(seat.seat_id, 'name', e.target.value)}
                              />
                            </div>
                            <div>
                              <label className="text-xs text-slate-400 mb-1 block">National ID *</label>
                              <input
                                className="input-glass w-full"
                                placeholder="14-digit National ID"
                                inputMode="numeric"
                                maxLength={14}
                                value={passengers[seat.seat_id]?.national_id ?? ''}
                                onChange={e => updatePassenger(seat.seat_id, 'national_id', e.target.value.replace(/\D/g, ''))}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}

                {step === 3 && (
                  <motion.div key="payment"
                    initial={{ opacity:0, x:20 }} animate={{ opacity:1, x:0 }} exit={{ opacity:0, x:-20 }}>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                      {PAYMENT_METHODS.map(pm => (
                        <button key={pm.id} onClick={() => setPayMethod(pm.id)}
                          className="rounded-2xl p-5 text-center transition-all flex flex-col items-center gap-3"
                          style={{
                            background: payMethod === pm.id ? pm.iconBg : 'rgba(10,18,35,0.6)',
                            border: `2px solid ${payMethod === pm.id ? pm.border : 'rgba(255,255,255,0.06)'}`,
                            boxShadow: payMethod === pm.id ? `0 0 20px ${pm.glow}` : 'none',
                          }}>
                          <div className="w-14 h-14 rounded-full flex items-center justify-center text-2xl"
                            style={{ background: pm.iconBg, border:`1px solid ${pm.border}` }}>
                            {pm.icon}
                          </div>
                          <div className="w-4 h-4 rounded-full border-2 flex items-center justify-center"
                            style={{ borderColor: payMethod === pm.id ? pm.border : 'rgba(255,255,255,0.15)' }}>
                            {payMethod === pm.id && <div className="w-2 h-2 rounded-full" style={{ background: pm.border }} />}
                          </div>
                          <div>
                            <div className="text-white font-bold text-sm tracking-wider">{pm.label}</div>
                            <div className="text-slate-500 text-xs mt-0.5">{pm.sub}</div>
                          </div>
                        </button>
                      ))}
                    </div>

                    {payMethod === 'credit_card' && (
                      <motion.div initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }}
                        className="glass rounded-2xl p-6 border border-[rgba(0,229,255,0.12)]">
                        <p className="text-slate-500 text-xs mb-4">Demo payment — card details are checked for format only and are not sent or stored.</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          <div className="md:col-span-2 space-y-2">
                            <label className="text-sm text-slate-400 font-medium">Card Number</label>
                            <input type="text" inputMode="numeric" placeholder="0000 0000 0000 0000"
                              value={card.number} onChange={e => setCard({ ...card, number: e.target.value })}
                              maxLength={23} className="input-glass font-mono text-lg tracking-widest" />
                          </div>
                          <div className="space-y-2">
                            <label className="text-sm text-slate-400 font-medium">Expiry Date</label>
                            <select className="input-glass" value={card.expiry}
                              onChange={e => setCard({ ...card, expiry: e.target.value })}>
                              <option value="">MM/YYYY</option>
                              {expiries.map(v => <option key={v} value={v}>{v}</option>)}
                            </select>
                          </div>
                          <div className="space-y-2">
                            <label className="text-sm text-slate-400 font-medium">CVV</label>
                            <input type="password" inputMode="numeric" placeholder="123" maxLength={4}
                              value={card.cvv} onChange={e => setCard({ ...card, cvv: e.target.value })}
                              className="input-glass" />
                          </div>
                          <div className="md:col-span-2 space-y-2">
                            <label className="text-sm text-slate-400 font-medium">Cardholder Name</label>
                            <input type="text" placeholder="A. Hassan"
                              value={card.name} onChange={e => setCard({ ...card, name: e.target.value })}
                              className="input-glass" />
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {payMethod === 'cash' && (
                      <p className="text-slate-400 text-sm glass rounded-2xl p-5 border border-[rgba(245,158,11,0.15)]">
                        Your seats will be reserved now; payment stays pending until you pay at the station.
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex gap-3 mt-6">
                {step > 1 && (
                  <button onClick={() => setStep(s => s - 1)}
                    className="btn-navy flex-1 py-3 text-sm rounded-xl font-semibold flex items-center justify-center gap-2">
                    <ArrowLeft className="w-4 h-4" /> Previous
                  </button>
                )}
                {step < 3 ? (
                  <button onClick={handleContinue}
                    className="btn-gold flex-1 py-3 text-sm rounded-xl font-bold flex items-center justify-center gap-2">
                    Continue <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button onClick={handleConfirm} disabled={submitting}
                    className="btn-gold flex-1 py-3 text-sm rounded-xl font-bold gold-pulse flex items-center justify-center gap-2">
                    {submitting
                      ? <><span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" /> Processing...</>
                      : <><CreditCard className="w-4 h-4" /> {payMethod === 'cash' ? 'RESERVE SEATS' : 'CONFIRM PAYMENT'}</>
                    }
                  </button>
                )}
              </div>
            </div>

            <div className="glass rounded-2xl p-5 border border-[rgba(245,158,11,0.15)] h-fit">
              <h3 className="text-white font-bold text-base mb-5">Journey Summary</h3>
              <div className="mb-5">
                <SummaryRows rows={journeyRows} separator=":" />
              </div>
              <div className="border-t border-[rgba(245,158,11,0.2)] pt-4">
                <div className="text-slate-400 text-sm mb-1">
                  Estimated total ({selectedSeats.length} × {formatPrice(pricePerSeat)}):
                </div>
                <div className="text-3xl font-black"
                  style={{ color:'#f59e0b', textShadow:'0 0 20px rgba(245,158,11,0.4)' }}>
                  {formatPrice(estimatedTotal)}
                </div>
                <p className="text-slate-600 text-xs mt-2">The final price is confirmed by the server when you book.</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
