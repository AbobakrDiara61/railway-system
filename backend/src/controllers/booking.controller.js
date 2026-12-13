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
import { attachExpectedDelays } from '../services/bookingDelay.service.js';
import { PAYMENT_METHODS, PAYMENT_STATUSES } from '../config/constants.js';
import { parseSeats, assertJourneyBookable, quoteBooking, assertCancellable } from '../services/bookingRules.js';
import { isAdmin } from '../middlewares/roleMiddleware.js';
import { ok, created } from '../utils/http.js';
import { orNotFound } from '../utils/httpError.js';
import { requireFields, oneOf, positiveNumber } from '../utils/validate.js';

// POST /api/bookings — FR-09. The price is always computed here (NFR-S05).
export const createBookingHandler = async (req, res) => {
    requireFields(req.body, ['journey_id', 'payment_method', 'payment_transaction_id']);
    const payment_method = oneOf(req.body.payment_method, PAYMENT_METHODS, 'payment_method');
    const seats = parseSeats(req.body.seats);

    const journey = orNotFound(await retrieveJourneyById(req.body.journey_id), 'Journey not found');
    assertJourneyBookable(journey);
    const { price_per_seat, total_amount } = quoteBooking(journey.distance_km, seats.length);

    const bookingId = await createBookingWithTickets({
        user_id: req.user.user_id,
        journey,
        seats,
        price_per_seat,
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
    const departure = booking && await retrieveBookingDeparture(booking.booking_id);
    assertCancellable({ booking, user: req.user, departure });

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
