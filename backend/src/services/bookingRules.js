// Booking business rules (FR-09, FR-11), kept free of HTTP and SQL so they can
// be unit-tested on their own. Each rule throws an HttpError when it fails.
import { pricePerSeat } from '../config/pricing.js';
import { RUNNING_TRAIN_STATUSES } from '../config/constants.js';
import { isAdmin } from '../middlewares/roleMiddleware.js';
import { badRequest, notFound } from '../utils/httpError.js';
import { requireFields, positiveNumber, assertNationalId } from '../utils/validate.js';

export const MAX_SEATS_PER_BOOKING = 10;

/**
 * FR-09 input: seats[] of { seat_id, passenger_name, passenger_national_id }.
 * A seat listed twice would be charged twice, so ids are de-duplicated first.
 */
export const parseSeats = (seats) => {
    if (!Array.isArray(seats) || seats.length === 0)
        throw badRequest('At least one seat is required');

    const unique = [...new Map(seats.map(s => [Number(s?.seat_id), s])).values()];
    if (unique.length > MAX_SEATS_PER_BOOKING)
        throw badRequest(`A booking can hold at most ${MAX_SEATS_PER_BOOKING} seats`);

    return unique.map((seat, i) => {
        requireFields(seat, ['seat_id', 'passenger_name', 'passenger_national_id']);
        assertNationalId(seat.passenger_national_id, `seats[${i}].passenger_national_id`);
        return {
            seat_id:               positiveNumber(seat.seat_id, `seats[${i}].seat_id`, { integer: true }),
            passenger_name:        String(seat.passenger_name).trim(),
            passenger_national_id: String(seat.passenger_national_id).trim(),
        };
    });
};

/** A journey can be booked only while scheduled, before departure, on a running train. */
export const assertJourneyBookable = (journey, now = new Date()) => {
    if (journey.status !== 'scheduled' || new Date(journey.departure_date_time) <= now)
        throw badRequest('This journey is no longer open for booking');
    if (!RUNNING_TRAIN_STATUSES.includes(journey.train_status))
        throw badRequest('This train is currently out of service');
};

/** Server-side price (NFR-S05): flat economy rate per seat (C-09). */
export const quoteBooking = (distanceKm, seatCount) => {
    const price_per_seat = pricePerSeat(Number(distanceKm), 'economy');
    return { price_per_seat, total_amount: Number((price_per_seat * seatCount).toFixed(2)) };
};

/**
 * FR-11 / UO-10: owners cancel their own upcoming bookings; admins may cancel
 * any booking. Passengers get the same 404 for "missing" and "not yours".
 */
export const assertCancellable = ({ booking, user, departure, now = new Date() }) => {
    const admin = isAdmin(user);
    if (!booking || (!admin && booking.user_id !== user.user_id))
        throw notFound('Booking not found');
    if (booking.status === 'cancelled')
        throw badRequest('Booking is already cancelled');
    if (!admin && departure && new Date(departure) <= now)
        throw badRequest('Cannot cancel a completed journey');
};
