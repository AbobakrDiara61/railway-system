import { isPast } from './formatDate';

// Same rules the server enforces in booking.controller.js.
export const MAX_SEATS_PER_BOOKING = 10;

const CLOSED_REASONS = {
  active:    'This journey is already under way.',
  completed: 'This journey has already been completed.',
  cancelled: 'This journey was cancelled.',
};

/** Why a journey cannot be booked, or null when it can. */
export const bookingClosedReason = (journey) => {
  if (!journey) return null;
  if (journey.status !== 'scheduled') return CLOSED_REASONS[journey.status] ?? 'This journey is not open for booking.';
  if (isPast(journey.departure_date_time)) return 'This journey has already departed.';
  return null;
};
