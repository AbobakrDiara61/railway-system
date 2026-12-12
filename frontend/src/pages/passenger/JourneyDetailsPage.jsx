import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, X, ChevronRight, Armchair, AlertCircle } from 'lucide-react';
import { getJourneyById, getJourneySeats } from '../../api/journeys.api';
import { errorMessage } from '../../api/axios';
import { formatDate, formatTime } from '../../utils/formatDate';
import { MAX_SEATS_PER_BOOKING, bookingClosedReason } from '../../utils/booking';
import { estimateSeatPrice, formatPrice } from '../../utils/formatPrice';
import { StatusBadge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { PageBackground } from '../../components/ui/PageBackground';
import journeyBg from '../../assets/booking_flow_background.png';

function SeatBtn({ seat, selected, disabled, onToggle }) {
  const isBooked = seat.status === 'booked';
  const inactive = isBooked || disabled;
  return (
    <motion.button
      onClick={() => onToggle(seat)}
      disabled={inactive}
      whileHover={!inactive ? { scale: 1.06 } : {}}
      whileTap={!inactive ? { scale: 0.94 } : {}}
      title={isBooked ? 'Already booked' : undefined}
      className={`relative w-12 h-10 rounded-lg flex flex-col items-center justify-center text-xs font-bold transition-all ${
        selected ? 'seat-selected' : isBooked ? 'seat-booked' : 'seat-available'
      } ${disabled && !isBooked ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      <Armchair className="w-4 h-4" />
      <span className="text-[9px] font-semibold mt-0.5">{seat.seat_number}</span>
    </motion.button>
  );
}

const Divider = () => <div className="h-4 w-px bg-white/10" />;

export function JourneyDetailsPage() {
  const { id }   = useParams();
  const navigate = useNavigate();

  const [journey,       setJourney]   = useState(null);
  const [allSeats,      setAllSeats]  = useState([]);
  const [journeyError,  setJourneyError] = useState(null);
  const [seatsError,    setSeatsError] = useState(null);
  const [activeCar,     setActiveCar] = useState(null);
  const [selectedSeats, setSelected]  = useState([]);
  const [loading,       setLoading]   = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    // Loaded independently so a seat-map failure still shows the journey.
    Promise.allSettled([getJourneyById(id), getJourneySeats(id)]).then(([journeyRes, seatsRes]) => {
      if (cancelled) return;
      if (journeyRes.status === 'fulfilled') setJourney(journeyRes.value);
      else setJourneyError(errorMessage(journeyRes.reason, "We couldn't load this journey. It may have been removed."));

      if (seatsRes.status === 'fulfilled') {
        setAllSeats(seatsRes.value);
        setActiveCar(seatsRes.value[0]?.carriage_number ?? null);
      } else {
        setSeatsError(errorMessage(seatsRes.reason, 'Failed to load seat availability'));
      }
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [id]);

  const carriages = useMemo(
    () => [...new Map(allSeats.map(s => [s.carriage_number, s])).values()],
    [allSeats],
  );

  const seatsByRow = useMemo(() => {
    const rows = {};
    allSeats.filter(s => s.carriage_number === activeCar).forEach(s => {
      const row = parseInt(s.seat_number, 10);
      (rows[row] ??= []).push({ ...s, col: s.seat_number.replace(/[0-9]/g, '') });
    });
    return rows;
  }, [allSeats, activeCar]);

  const closedReason = bookingClosedReason(journey);
  const atLimit = selectedSeats.length >= MAX_SEATS_PER_BOOKING;
  const isSelected = (seat) => selectedSeats.some(s => s.seat_id === seat.seat_id);

  const toggle = (seat) => setSelected(prev =>
    prev.some(s => s.seat_id === seat.seat_id)
      ? prev.filter(s => s.seat_id !== seat.seat_id)
      : prev.length < MAX_SEATS_PER_BOOKING ? [...prev, seat] : prev
  );

  const pricePerSeat = journey ? estimateSeatPrice(journey.distance_km) : null;

  if (loading) {
    return (
      <div className="min-h-screen bg-navy relative overflow-hidden">
        <div className="relative z-10 max-w-6xl mx-auto px-4 py-8 space-y-6">
          <Skeleton className="h-14 w-full rounded-2xl" />
          <Skeleton className="h-10 w-1/2 rounded-xl" />
          <Skeleton className="h-96 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!journey) {
    return (
      <div className="min-h-screen bg-navy flex items-center justify-center p-6">
        <div className="glass rounded-2xl p-8 max-w-md text-center">
          <h2 className="text-white font-bold text-xl mb-3">Journey unavailable</h2>
          <p className="text-slate-400 text-sm mb-6">{journeyError}</p>
          <button onClick={() => navigate('/trains/search')} className="btn-gold px-6 py-3 rounded-xl font-bold text-sm">Search journeys</button>
        </div>
      </div>
    );
  }

  const renderSeat = (seat) => (
    <SeatBtn key={seat.seat_id} seat={seat}
      selected={isSelected(seat)}
      disabled={Boolean(closedReason) || (atLimit && !isSelected(seat))}
      onToggle={toggle} />
  );

  return (
    <div className="min-h-screen bg-navy relative overflow-hidden">
      <PageBackground src={journeyBg} opacity={0.2} fixed />
      <div className="relative z-10 max-w-6xl mx-auto px-4 py-8">

        <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }}
          className="glass rounded-2xl px-5 py-3 mb-6 flex flex-wrap items-center gap-4 border border-[rgba(0,229,255,0.10)]">
          <div className="flex items-center gap-2 font-bold text-white">
            <ArrowRight className="w-4 h-4 text-[#00e5ff]" />
            <span>{journey.origin_station_name}</span>
            <span className="text-slate-600">to</span>
            <span>{journey.destination_station_name}</span>
          </div>
          <Divider />
          <span className="text-slate-400 text-sm">Date: {formatDate(journey.departure_date_time)}</span>
          <Divider />
          <span className="text-slate-400 text-sm">
            Time: {formatTime(journey.departure_date_time)} – {formatTime(journey.arrival_date_time)}
          </span>
          <Divider />
          <span className="text-slate-400 text-sm">Train: {journey.train_number}</span>
          <div className="ml-auto">
            <StatusBadge status={journey.status} />
          </div>
        </motion.div>

        {closedReason && (
          <div className="glass rounded-2xl px-5 py-4 mb-6 flex items-center gap-3 border border-[rgba(248,113,113,0.25)]">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
            <p className="text-slate-300 text-sm">{closedReason} Seats can no longer be booked.</p>
          </div>
        )}

        <div className="flex gap-2 mb-5 overflow-x-auto pb-1">
          {carriages.map(car => (
            <button key={car.carriage_number}
              onClick={() => setActiveCar(car.carriage_number)}
              className={`carriage-tab flex-shrink-0 ${activeCar === car.carriage_number ? 'active' : ''}`}>
              Carriage {car.carriage_number}
              <span className="ml-1 text-[10px] opacity-70 capitalize">({car.class})</span>
            </button>
          ))}
        </div>

        <div className="flex flex-col lg:flex-row gap-5 items-start">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            className="flex-1 w-full glass rounded-2xl p-6 border border-[rgba(0,229,255,0.10)]"
            style={{ minHeight: 400 }}>

            <div className="flex gap-4 mb-6 text-xs">
              {[
                { label: 'Available', cls: 'seat-available' },
                { label: 'Selected',  cls: 'seat-selected'  },
                { label: 'Booked',    cls: 'seat-booked'    },
              ].map(({ label, cls }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <div className={`w-5 h-5 rounded-md ${cls}`} />
                  <span className="text-slate-500">{label}</span>
                </div>
              ))}
            </div>

            {seatsError ? (
              <p className="text-red-400 text-sm text-center py-16">{seatsError}</p>
            ) : allSeats.length === 0 ? (
              <p className="text-slate-500 text-sm text-center py-16">This train has no seats configured yet.</p>
            ) : (
              <div className="space-y-3">
                {Object.entries(seatsByRow).map(([row, rowSeats]) => (
                  <motion.div key={row}
                    initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Number(row) * 0.04 }}
                    className="flex items-center gap-3">
                    <div className="flex gap-2">
                      {rowSeats.filter(s => s.col === 'A' || s.col === 'B').map(renderSeat)}
                    </div>
                    <div className="flex-1 flex items-center justify-center">
                      <div className="text-slate-700 text-xs font-mono">{row}</div>
                    </div>
                    <div className="flex gap-2">
                      {rowSeats.filter(s => s.col === 'C' || s.col === 'D').map(renderSeat)}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </motion.div>

          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}
            className="w-full lg:w-64 flex-shrink-0 glass rounded-2xl p-5 border border-[rgba(0,229,255,0.10)] lg:sticky lg:top-24">
            <h3 className="text-white font-bold text-base mb-4">Your Selection</h3>

            {selectedSeats.length === 0 ? (
              <p className="text-slate-600 text-sm text-center py-6">
                {closedReason ? 'Booking is closed for this journey.' : `Click a seat to select it (up to ${MAX_SEATS_PER_BOOKING}).`}
              </p>
            ) : (
              <AnimatePresence>
                {selectedSeats.map(seat => (
                  <motion.div key={seat.seat_id}
                    initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}
                    className="mb-3 p-3 rounded-xl"
                    style={{ background: 'rgba(0,229,255,0.04)', border: '1px solid rgba(0,229,255,0.12)' }}>
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-white font-bold text-sm">Seat {seat.seat_number}</div>
                        <div className="text-slate-400 text-xs capitalize">
                          Carriage {seat.carriage_number} · {seat.seat_type} · {seat.class}
                        </div>
                      </div>
                      <button onClick={() => toggle(seat)}
                        className="text-slate-500 hover:text-red-400 transition-colors mt-0.5">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}

            {atLimit && (
              <p className="text-[#f59e0b] text-xs mb-2">Maximum of {MAX_SEATS_PER_BOOKING} seats per booking.</p>
            )}

            {selectedSeats.length > 0 && (
              <div className="mt-4 pt-4 border-t border-[rgba(255,255,255,0.06)] space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Price per seat:</span>
                  <span className="text-white">{formatPrice(pricePerSeat)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Seats:</span>
                  <span className="text-white">× {selectedSeats.length}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[rgba(255,255,255,0.06)]">
                  <span className="text-white font-bold">Estimated total:</span>
                  <span className="text-[#f59e0b] font-black text-lg">{formatPrice(pricePerSeat * selectedSeats.length)}</span>
                </div>
              </div>
            )}

            {!closedReason && (
              <button
                disabled={!selectedSeats.length}
                onClick={() => navigate(`/booking/${id}`, { state: { seatIds: selectedSeats.map(s => s.seat_id) } })}
                className={`w-full mt-4 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                  selectedSeats.length ? 'btn-gold gold-pulse' : 'bg-white/5 border border-white/10 text-slate-600 cursor-not-allowed'
                }`}>
                Proceed to Book <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
