import {
    createBookingWithTickets,
    updateBooking,
    deleteBooking,
    retrieveBooking,
    retrieveAllBookings,
    retrieveUserBookings,
    retrieveBookingHistory,
    retrieveBookingHistoryForUser,
    cancelBooking,
    retrieveUserBookingById,
} from '../queries/booking.repository.js';
import { getBatchExpectedDelays } from '../services/aiDelay.service.js';
import { clipText, toPositiveInt } from '../utils/validation.js';

// Payment methods accepted by the simulated payment system (S-04)
const VALID_PAYMENT_METHODS = ['credit_card', 'wallet', 'cash'];

const ADMIN_ROLES = ['admin', 'super_admin'];

// true when a value is missing or an empty string (0 is a valid value)
const isBlank = (v) => v === undefined || v === null || v === '';

/**
 * Seats of a booking request. `seats[]` carries a name and national ID per
 * seat; `seat_ids[]` reuses the account holder's details. `seat_id` is a
 * positive integer or null (the handler rejects those).
 */
export const normalizeSeats = (body, user) => {
    const { seats, seat_ids, passenger_name, passenger_national_id } = body;
    const holderName = clipText(passenger_name) || user.full_name;
    const holderId = clipText(passenger_national_id, 50) || user.national_id;

    if (Array.isArray(seats) && seats.length > 0) {
        return seats.map((s, idx) => ({
            seat_id: toPositiveInt(s?.seat_id),
            passenger_name: clipText(s?.passenger_name) || holderName || `Passenger ${idx + 1}`,
            passenger_national_id: clipText(s?.passenger_national_id, 50) || holderId || `ID-AUTO-${user.user_id}-${s?.seat_id}`,
        }));
    }
    if (Array.isArray(seat_ids) && seat_ids.length > 0) {
        return seat_ids.map((seatId, idx) => ({
            seat_id: toPositiveInt(seatId),
            passenger_name: holderName || `Passenger ${idx + 1}`,
            passenger_national_id: holderId || `ID-AUTO-${user.user_id}-${seatId}`,
        }));
    }
    return null;
};

const createBookingHandler = async (req, res) => {
    try {
        const { journey_id, payment_method, payment_transaction_id } = req.body;

        // Validate payment method against the whitelist (S-04)
        if (!VALID_PAYMENT_METHODS.includes(payment_method))
            return res.status(400).json({
                success: false,
                message: `payment_method must be one of: ${VALID_PAYMENT_METHODS.join(', ')}`,
            });

        if (typeof payment_transaction_id !== 'string' ||
            payment_transaction_id.trim() === '' || payment_transaction_id.length > 150)
            return res.status(400).json({
                success: false,
                message: 'payment_transaction_id is required (1 to 150 characters)',
            });

        // S-04: the server calculates the total. total_amount, payment_status
        // and status from the client are ignored, and a booking without seats
        // is not a booking.
        const parsedJourneyId = toPositiveInt(journey_id);
        const seats = normalizeSeats(req.body, req.user);
        if (!parsedJourneyId || !seats)
            return res.status(400).json({
                success: false,
                message: 'journey_id and seats (or seat_ids) are required',
            });
        if (seats.some((s) => s.seat_id === null))
            return res.status(400).json({ success: false, message: 'Every seat_id must be a positive integer' });
        if (new Set(seats.map((s) => s.seat_id)).size !== seats.length)
            return res.status(400).json({ success: false, message: 'The same seat is listed more than once' });

        const id = await createBookingWithTickets({
            user_id:               req.user.user_id,
            journey_id:            parsedJourneyId,
            seats,
            payment_method,
            payment_transaction_id: payment_transaction_id.trim(),
        });

        const newBooking = await retrieveBooking(id);
        return res.status(201).json({
            success: true,
            message: 'Booking created successfully',
            booking: newBooking,
            booking_id: id,
        });
    } catch (error) {
        // 409 seat taken / journey not bookable, 404 journey, 400 seat not on the train
        if (error.code === 'SEAT_ALREADY_BOOKED' || [400, 404, 409].includes(error.statusCode))
            return res.status(error.statusCode || 409).json({
                success: false,
                code: error.code,
                message: error.message,
            });
        console.error({ message: 'Error in createBookingHandler', error });
        return res.status(500).json({ success: false, message: 'Failed to create booking' }); // no leak
    }
}

// Admin only (enforced in the route)
const updateBookingHandler = async (req, res) => {
    try {
        const { bookingId, total_amount, payment_status, payment_method } = req.body;
        if (isBlank(bookingId) || isBlank(total_amount) || isBlank(payment_status) || isBlank(payment_method))
            return res.status(400).json({ success: false, message: "All fields are required" });

        const result = await updateBooking({ bookingId, total_amount, payment_status, payment_method });
        if (result.affectedRows === 0)
            return res.status(404).json({ success: false, message: "Booking not found" });

        const updatedBooking = await retrieveBooking(bookingId);
        return res.status(200).json({ success: true, message: "Booking updated successfully", booking: updatedBooking });
    } catch (error) {
        console.error({ message: "Error happened in updateBookingHandler", error });
        return res.status(500).json({ success: false, message: "Failed to update booking" });
    }
}

const deleteBookingHandler = async (req, res) => {
    try {
        const { id } = req.params;
        if (!id)
            return res.status(400).json({ success: false, message: "Booking ID is required" });
        const result = await deleteBooking(id);
        if (result.affectedRows === 0)
            return res.status(404).json({ success: false, message: "Booking not found" });
        return res.status(200).json({ success: true, message: "Booking deleted successfully" });
    } catch (error) {
        console.error({ message: "Error happened in deleteBookingHandler", error });
        return res.status(500).json({ success: false, message: "Failed to delete booking" });
    }
}

// An empty list is a normal result, so these return 200 + [] instead of 404.
const getAllBookings = async (req, res) => {
    try {
        const bookings = await retrieveAllBookings();
        return res.status(200).json({ success: true, message: "All bookings retrieved successfully", bookings });
    } catch (error) {
        console.error({ message: "Error happened in getAllBookings", error });
        return res.status(500).json({ success: false, message: "Failed to retrieve all bookings" });
    }
}

const getUserBookings = async (req, res) => {
    try {
        const bookings = await retrieveUserBookings(req.user.user_id);
        return res.status(200).json({ success: true, message: "User bookings retrieved successfully", bookings });
    } catch (error) {
        console.error({ message: "Error happened in getUserBookings", error });
        return res.status(500).json({ success: false, message: "Failed to retrieve user bookings" });
    }
}

const getUserBookingById = async (req, res) => {
    try {
        const { user_id } = req.user;
        const { booking_id } = req.params;
        if (!booking_id)
            return res.status(400).json({ success: false, message: "Booking ID is required" });
        const booking = await retrieveUserBookingById(user_id, booking_id);
        if (booking.length === 0)
            return res.status(404).json({ success: false, message: "Booking not found" });
        return res.status(200).json({ success: true, message: "Booking retrieved successfully", booking: booking[0] });
    } catch (error) {
        console.error({ message: "Error happened in getUserBookingById", error });
        return res.status(500).json({ success: false, message: "Failed to retrieve user's booking" });
    }
}

const getBookingHistory = async (req, res) => {
    try {
        const bookingHistory = await retrieveBookingHistory();
        return res.status(200).json({ success: true, message: "Booking history retrieved successfully", bookingHistory });
    } catch (error) {
        console.error({ message: "Error happened in getBookingHistory", error });
        return res.status(500).json({ success: false, message: "Failed to retrieve all booking history" });
    }
}

const getBookingHistoryForUser = async (req, res) => {
    try {
        const rows = await retrieveBookingHistoryForUser(req.user.user_id);

        // Expected delay for the trips that have not left yet, so a delay or a
        // cancellation is visible before travelling. Null for everything else.
        const upcoming = rows.filter(
            (r) => r.journey_status === 'scheduled' && new Date(r.departure_date_time) > new Date()
        );
        let delaySource = null;
        let fallbackReason = null;
        if (upcoming.length > 0) {
            const delays = await getBatchExpectedDelays(upcoming);
            ({ delaySource, fallbackReason } = delays);
            for (const row of upcoming) {
                row.expected_delay_minutes = Number(delays.delaysByJourneyId.get(row.journey_id) ?? 0);
            }
        }

        return res.status(200).json({
            success: true,
            message: 'Booking history retrieved successfully',
            bookingHistory: rows,
            delaySource,
            fallbackReason,
        });
    } catch (error) {
        console.error({ message: "Error happened in getBookingHistoryForUser", error });
        return res.status(500).json({ success: false, message: "Failed to retrieve booking history" });
    }
}

const cancelBookingHandler = async (req, res) => {
    try {
        const { id } = req.params;
        if (!id)
            return res.status(400).json({ success: false, message: "Booking ID is required" });

        // Ownership check: a passenger can only cancel their OWN booking.
        // Admins can cancel any booking.
        const isAdmin = ADMIN_ROLES.includes(req.user.role);
        if (!isAdmin) {
            const mine = await retrieveUserBookingById(req.user.user_id, id);
            if (mine.length === 0)
                return res.status(404).json({ success: false, message: "Booking not found" });
            if (mine[0].booking_status === 'cancelled')
                return res.status(400).json({ success: false, message: "Booking is already cancelled" });
        }

        const result = await cancelBooking(id);
        if (result.affectedRows === 0)
            return res.status(404).json({ success: false, message: "Booking not found" });
        return res.status(200).json({ success: true, message: "Booking cancelled successfully" });
    } catch (error) {
        console.error({ message: "Error happened in cancelBookingHandler", error });
        return res.status(500).json({ success: false, message: "Failed to cancel booking" });
    }
}

export {
    createBookingHandler,
    updateBookingHandler,
    deleteBookingHandler,
    getAllBookings,
    getUserBookings,
    getBookingHistory,
    getBookingHistoryForUser,
    cancelBookingHandler,
    getUserBookingById,
};