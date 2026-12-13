import {
    createBookingWithTickets,
    updateBooking,
    deleteBooking,
    retrieveBooking,
    retrieveBookingHistory,
    retrieveBookingHistoryForUser,
    retrieveBookingTickets,
    retrieveBookingDeparture,
    cancelBooking,
} from '../queries/booking.repository.js';
import { retrieveJourneyById } from '../queries/journey.repository.js';
import { pricePerSeat } from '../config/pricing.js';
import { attachExpectedDelays } from '../services/bookingDelay.service.js';
import { PAYMENT_METHODS, PAYMENT_STATUSES, RUNNING_TRAIN_STATUSES } from '../config/constants.js';
import { isAdmin } from '../middlewares/roleMiddleware.js';
import { ok, created } from '../utils/http.js';
import { badRequest, notFound, orNotFound } from '../utils/httpError.js';
import { requireFields, oneOf, positiveNumber, assertNationalId } from '../utils/validate.js';

const MAX_SEATS_PER_BOOKING = 10;

// FR-09 input: seats[] of { seat_id, passenger_name, passenger_national_id }.
// A seat listed twice would be charged twice, so ids are de-duplicated first.
const parseSeats = (seats) => {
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

// POST /api/bookings — FR-09. The price is always computed here (NFR-S05).
export const createBookingHandler = async (req, res) => {
    requireFields(req.body, ['journey_id', 'payment_method', 'payment_transaction_id']);
    const payment_method = oneOf(req.body.payment_method, PAYMENT_METHODS, 'payment_method');
    const seats = parseSeats(req.body.seats);

    const journey = orNotFound(await retrieveJourneyById(req.body.journey_id), 'Journey not found');
    if (journey.status !== 'scheduled' || new Date(journey.departure_date_time) <= new Date())
        throw badRequest('This journey is no longer open for booking');
    if (!RUNNING_TRAIN_STATUSES.includes(journey.train_status))
        throw badRequest('This train is currently out of service');

    const price = pricePerSeat(Number(journey.distance_km), 'economy'); // C-09: flat economy rate
    const total_amount = Number((price * seats.length).toFixed(2));

    const bookingId = await createBookingWithTickets({
        user_id: req.user.user_id,
        journey,
        seats,
        price_per_seat: price,
        total_amount,
        payment_method,
        payment_transaction_id: String(req.body.payment_transaction_id),
        payment_status: payment_method === 'cash' ? 'pending' : 'paid', // simulated payment (C-07)
    });

    return created(res, await retrieveBooking(bookingId), 'Booking created successfully');
};

// GET /api/bookings/history/user — FR-10 (own bookings)
export const getBookingHistoryForUser = async (req, res) =>
    ok(res, (await attachExpectedDelays(await retrieveBookingHistoryForUser(req.user.user_id))).rows);

// GET /api/bookings/history — SF-19 (admin: every booking)
export const getBookingHistory = async (req, res) =>
    ok(res, await retrieveBookingHistory());

// GET /api/bookings/:id — FR-12 ticket: owners see their own, admins any booking.
export const getBookingById = async (req, res) => {
    const ownerFilter = isAdmin(req.user) ? null : req.user.user_id;
    const tickets = await retrieveBookingTickets(req.params.id, ownerFilter);
    return ok(res, orNotFound(tickets, 'Booking not found'));
};

// PUT /api/bookings/:id/cancel — FR-11
export const cancelBookingHandler = async (req, res) => {
    const booking = await retrieveBooking(req.params.id);
    const admin = isAdmin(req.user);
    // Passengers get the same 404 for "missing" and "not yours" (no id probing).
    if (!booking || (!admin && booking.user_id !== req.user.user_id))
        throw notFound('Booking not found');
    if (booking.status === 'cancelled')
        throw badRequest('Booking is already cancelled');

    // UO-10: passengers cancel upcoming trips only; admins may cancel any booking.
    const departure = await retrieveBookingDeparture(booking.booking_id);
    if (!admin && departure && new Date(departure) <= new Date())
        throw badRequest('Cannot cancel a completed journey');

    await cancelBooking(booking.booking_id);
    return ok(res, null, 'Booking cancelled successfully');
};

// PUT /api/bookings/:id — admin correction of amount / payment fields.
export const updateBookingHandler = async (req, res) => {
    requireFields(req.body, ['total_amount', 'payment_status', 'payment_method']);
    const changes = {
        booking_id:     req.params.id,
        total_amount:   positiveNumber(req.body.total_amount, 'total_amount'),
        payment_status: oneOf(req.body.payment_status, PAYMENT_STATUSES, 'payment_status'),
        payment_method: oneOf(req.body.payment_method, PAYMENT_METHODS, 'payment_method'),
    };
    orNotFound(await updateBooking(changes), 'Booking not found');
    return ok(res, await retrieveBooking(req.params.id), 'Booking updated successfully');
};

// DELETE /api/bookings/:id — admin (tickets cascade)
export const deleteBookingHandler = async (req, res) => {
    orNotFound(await deleteBooking(req.params.id), 'Booking not found');
    return ok(res, null, 'Booking deleted successfully');
};
