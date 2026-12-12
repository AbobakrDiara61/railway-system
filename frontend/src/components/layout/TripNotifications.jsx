import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { getMyBookingHistory } from '../../api/bookings.api';
import { apiError } from '../../utils/apiError';

// A delay worth warning about: the same line the delay heatmap draws between "low" and "medium"
const NOTICE_DELAY_MINUTES = 18;
const CACHE_MS = 60_000;

/**
 * The signed-in passenger's trips to come that need attention: a journey the
 * operator cancelled, or a delay to expect.
 */
export const noticesOf = (bookings, now = new Date()) =>
  (bookings ?? [])
    .filter(
      (b) =>
        b.booking_status !== 'cancelled' &&
        b.departure_date_time &&
        new Date(b.departure_date_time) > now &&
        (b.journey_status === 'cancelled' || Number(b.expected_delay_minutes) >= NOTICE_DELAY_MINUTES)
    )
    .map((b) => ({
      bookingId: b.booking_id,
      route: `${b.origin} to ${b.destination}`,
      when: b.departure_date_time,
      cancelled: b.journey_status === 'cancelled',
      delayMinutes: Number(b.expected_delay_minutes ?? 0),
    }));

// The navbar is on every page, so the list is read at most once a minute; opening
// the panel always reads it again
let cache = { at: 0, bookings: [] };
export const loadNotices = async (force = false) => {
  if (!force && Date.now() - cache.at < CACHE_MS) return cache.bookings;
  const res = await getMyBookingHistory();
  cache = { at: Date.now(), bookings: res.data.bookingHistory ?? [] };
  return cache.bookings;
};

const when = (value) =>
  new Date(value).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * Notifications about the passenger's own trips: the bell, a dot only when there
 * is something to say, and a small panel with the notices.
 */
export function TripNotifications() {
  const [notices, setNotices] = useState([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    let active = true;
    loadNotices()
      .then((list) => {
        if (active) setNotices(noticesOf(list));
      })
      .catch(() => {
        // Without an answer there is nothing to announce, so the dot simply stays off
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!wrapRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (!next) return;
    setError(null);
    try {
      setNotices(noticesOf(await loadNotices(true)));
    } catch (err) {
      setError(apiError(err, 'Could not load your trip notices.'));
    }
  };

  return (
    <div className="relative" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={notices.length > 0 ? `Notifications: ${notices.length} trips need attention` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="true"
        className="relative w-9 h-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 hover:text-white transition-colors"
      >
        <Bell className="w-4 h-4" />
        {notices.length > 0 && (
          <span
            className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#f59e0b]"
            aria-hidden="true"
          />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Trip notifications"
          className="absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] glass rounded-xl border border-[rgba(0,229,255,0.12)] p-3 z-50"
        >
          <h2 className="text-xs font-bold text-white uppercase tracking-widest mb-2">Trip notifications</h2>

          {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
          {!error && notices.length === 0 && (
            <p className="text-xs text-slate-400">No notices for your upcoming trips.</p>
          )}

          {!error && notices.length > 0 && (
            <ul className="space-y-2 mb-3">
              {notices.map((notice) => (
                <li key={notice.bookingId} className="text-xs border-l-2 pl-2" style={{ borderColor: notice.cancelled ? '#ef4444' : '#f59e0b' }}>
                  <span className="block text-white font-semibold">{notice.route}</span>
                  <span className="block text-slate-400">{when(notice.when)}</span>
                  <span className={`block ${notice.cancelled ? 'text-[#f87171]' : 'text-[#fbbf24]'}`}>
                    {notice.cancelled ? 'Journey cancelled by the operator' : `Expected delay about ${notice.delayMinutes} min`}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <Link to="/my-bookings" onClick={() => setOpen(false)} className="btn-cyan px-3 py-1.5 text-xs">
            Open My Trips
          </Link>
          <p className="text-[11px] text-slate-500 mt-2">Expected delays are simulated estimates, not live train information.</p>
        </div>
      )}
    </div>
  );
}
