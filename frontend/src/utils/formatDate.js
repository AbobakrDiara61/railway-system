import { format, differenceInMinutes, isValid } from 'date-fns';

// One place for every date/time shown in the app: 24-hour times, "12 Dec 2026" dates,
// always in the user's local time zone.

const toDate = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  return isValid(d) ? d : null;
};

const safeFormat = (value, pattern) => {
  const d = toDate(value);
  return d ? format(d, pattern) : '—';
};

export const formatDate     = (value) => safeFormat(value, 'dd MMM yyyy');
export const formatDateLong = (value) => safeFormat(value, 'EEE, dd MMM yyyy');
export const formatTime     = (value) => safeFormat(value, 'HH:mm');
export const formatDateTime = (value) => safeFormat(value, 'dd MMM yyyy, HH:mm');

/** Minutes between two date values (0 when either is missing). */
export const minutesBetween = (start, end) => {
  const a = toDate(start);
  const b = toDate(end);
  return a && b ? Math.max(0, differenceInMinutes(b, a)) : 0;
};

/** "3h 25m" style duration. */
export function formatDuration(minutes) {
  if (!minutes) return '—';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** Today's date as yyyy-MM-dd in local time (for <input type="date">). */
export const todayISO = () => format(new Date(), 'yyyy-MM-dd');

/** Local "yyyy-MM-ddTHH:mm" value for <input type="datetime-local">. */
export const toDateTimeInput = (value) => {
  const d = toDate(value);
  return d ? format(d, "yyyy-MM-dd'T'HH:mm") : '';
};

/** Has this date already passed? */
export const isPast = (value) => {
  const d = toDate(value);
  return Boolean(d) && d <= new Date();
};
