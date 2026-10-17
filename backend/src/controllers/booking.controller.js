import {
    createBooking,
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

const ADMIN_ROLES = ['admin', 'super_admin'];

// true when a value is missing or an empty string (0 is a valid value)
const isBlank = (v) => v === undefined || v === null || v === '';

const createBookingHandler = async (req, res) => {
    try {
        const {
            journey_id,
            seats,
            seat_ids,
            passenger_name,
            passenger_national_id,
            total_amount,
            payment_status,
            payment_method,
            payment_transaction_id,
            status
        } = req.body;

        if (
            isBlank(total_amount) ||
            isBlank(payment_status) ||
            isBlank(payment_method) ||
            isBlank(payment_transaction_id) ||
            isBlank(status)
        )
            return res.status(400).json({ success: false, message: "All fields are required" });

        const amount = Number(total_amount);
        if (!Number.isFinite(amount) || amount <= 0)
            return res.status(400).json({ success: false, message: "total_amount must be a positive number" });

        // Normalize seats if provided
        let normalizedSeats = null;
        if (Array.isArray(seats) && seats.length > 0) {
            normalizedSeats = seats.map((s, idx) => ({
                seat_id: s.seat_id,
                passenger_name: s.passenger_name || passenger_name || req.user.full_name || `Passenger ${idx + 1}`,
                passenger_national_id: s.passenger_national_id || passenger_national_id || `ID-${req.user.user_id}-${s.seat_id}-${Date.now()}`
            }));
        } else if (Array.isArray(seat_ids) && seat_ids.length > 0) {
            normalizedSeats = seat_ids.map((seatId, idx) => ({
                seat_id: seatId,
                passenger_name: passenger_name || req.user.full_name || `Passenger ${idx + 1}`,
                passenger_national_id: passenger_national_id || `ID-${req.user.user_id}-${seatId}-${Date.now()}`
            }));
        }

        let id;
        if (journey_id && normalizedSeats && normalizedSeats.length > 0) {
            id = await createBookingWithTickets({
                user_id: req.user.user_id,
                journey_id: Number(journey_id),
                seats: normalizedSeats,
                total_amount: amount,
                payment_status,
                payment_method,
                payment_transaction_id,
                status,
            });
        } else {
            id = await createBooking({
                user_id: req.user.user_id,
                total_amount: amount,
                payment_status,
                payment_method,
                payment_transaction_id,
                status,
            });
        }

        const newBooking = await retrieveBooking(id);
        return res.status(201).json({
            success: true,
            message: "Booking created successfully",
            booking: newBooking,
            booking_id: id
        });
    } catch (error) {
        if (error.code === 'SEAT_ALREADY_BOOKED' || error.statusCode === 409) {
            return res.status(409).json({ success: false, message: error.message });
        }
        if (error.code === 'ER_DUP_ENTRY') {
            const msg = String(error.sqlMessage || '');
            if (msg.includes('uq_seat_journey')) {
                return res.status(409).json({ success: false, message: "Seat already reserved for this journey" });
            }
            return res.status(409).json({ success: false, message: "Duplicate passenger national ID or seat entry" });
        }
        console.error({ message: "Error happened in createBookingHandler", error });
        return res.status(500).json({ success: false, message: error.message || "Failed to create booking" });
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
        const bookingHistory = await retrieveBookingHistoryForUser(req.user.user_id);
        return res.status(200).json({ success: true, message: "Booking history retrieved successfully", bookingHistory });
    } catch (error) {
        console.error({ message: "Error happened in getBookingHistoryForUser", error });
        return res.status(500).json({ success: false, message: "Failed to retrieve booking history for user" });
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
            if (mine[0].status === 'cancelled')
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