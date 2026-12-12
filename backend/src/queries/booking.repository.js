import pool from "../config/db.js";

// NOTE: every function logs AND re-throws. Before, errors were swallowed
// (the function returned undefined), so a failed INSERT still ended in a
// "201 Created" response with an empty body.

// GET all bookings (admin)
export const retrieveAllBookings = async () => {
    try {
        const [bookings] = await pool.query(`
            SELECT * FROM booking;
        `);
        return bookings;
    } catch (error) {
        console.error("Error happened in retrieveAllBookings query", error);
        throw error;
    }
}

// Departure time for a booking (via its tickets) — used to block cancelling past trips.
export const retrieveBookingDeparture = async (booking_id) => {
    try {
        const [rows] = await pool.query(`
            SELECT j.departure_date_time
            FROM ticket t
            JOIN journey_instance j ON j.journey_id = t.journey_id
            WHERE t.booking_id = ?
            LIMIT 1;
        `, [booking_id]);
        return rows[0]?.departure_date_time || null;
    } catch (error) {
        console.error("Error happened in retrieveBookingDeparture query", error);
        throw error;
    }
}

// GET booking
export const retrieveBooking = async (booking_id) => {
    try {
        const [booking] = await pool.query(`
            SELECT * FROM booking WHERE booking_id = ?;
        `, [booking_id]);
        return booking;
    } catch (error) {
        console.error("Error happened in retrieveBooking query", error);
        throw error;
    }
}

// GET user's bookings (client)
export const retrieveUserBookings = async (userId) => {
    try {
        const [bookings] = await pool.query(`
            SELECT * FROM booking WHERE user_id = ?;
        `, [userId]);
        return bookings;
    } catch (error) {
        console.error("Error happened in retrieveUserBookings query", error);
        throw error;
    }
}

// Ownership check based on the booking table ONLY.
// (retrieveUserBookingById joins ticket, so a booking that has no tickets yet
//  would look like "not found" and break the booking flow.)
export const userOwnsBooking = async (userId, bookingId) => {
    try {
        const [rows] = await pool.query(`
            SELECT 1 FROM booking WHERE booking_id = ? AND user_id = ? LIMIT 1;
        `, [bookingId, userId]);
        return rows.length > 0;
    } catch (error) {
        console.error("Error happened in userOwnsBooking query", error);
        throw error;
    }
}

// GET user's booking by ID (client)
export const retrieveUserBookingById = async (userId, bookingId) => {
    // userId=null means admin lookup (any owner's booking) — PDF FR-12.
    try {
        const [booking] = await pool.query(`
            SELECT full_name, B.booking_id, B.booking_date,
            B.total_amount, B.payment_status, B.payment_method, B.status,
            TK.passenger_name, TK.price_paid,
            s.seat_number, c.carriage_number, c.class,
            JI.journey_id, r.route_name, s1.station_name as origin,
            s2.station_name as destination,
            departure_date_time, arrival_date_time
            
            FROM users as U
            JOIN booking as B ON U.user_id = B.user_id
            JOIN ticket as TK on B.booking_id = TK.booking_id
            JOIN journey_instance as JI ON TK.journey_id = JI.journey_id
            JOIN route r ON r.route_id = JI.route_id
            JOIN station s1 ON r.origin_station_id = s1.station_id
            JOIN station s2 ON r.destination_station_id = s2.station_id
            JOIN seat s ON s.seat_id = TK.seat_id
            JOIN carriage c ON c.carriage_id = s.carriage_id
            WHERE B.booking_id = ? ${userId ? 'AND U.user_id = ?' : ''};
        `, userId ? [bookingId, userId] : [bookingId]);
        return booking;
    } catch (error) {
        console.error("Error happened in retrieveUserBookingById query", error);
        throw error;
    }
}

export const retrieveBookingHistory = async () => {
    try {
        const [users] = await pool.query(`
            SELECT full_name, B.booking_id, B.booking_date, 
            B.total_amount, B.payment_status, 
            JI.journey_id, r.route_name, s1.station_name as origin,
            s2.station_name as destination,
            departure_date_time, arrival_date_time
            
            FROM users as U
            JOIN booking as B ON U.user_id = B.user_id
            JOIN ticket as TK on B.booking_id = TK.booking_id
            JOIN journey_instance as JI ON TK.journey_id = JI.journey_id
            JOIN route r ON r.route_id = JI.route_id
            JOIN station s1 ON r.origin_station_id = s1.station_id
            JOIN station s2 ON r.destination_station_id = s2.station_id
            GROUP BY U.user_id, booking_id, TK.journey_id
            ORDER BY B.booking_date DESC;
        `);
        return users;
    } catch (error) {
        console.error("Error happened in retrieveBookingHistory query", error);
        throw error;
    }
}

export const retrieveBookingHistoryForUser = async (userId) => {
    try {
        const [userBookingHistory] = await pool.query(`
            SELECT full_name, B.booking_id, B.booking_date, 
            B.total_amount, B.payment_status, 
            JI.journey_id, r.route_name, s1.station_name as origin,
            s2.station_name as destination,
            departure_date_time, arrival_date_time
            
            FROM users as U
            JOIN booking as B ON U.user_id = B.user_id
            JOIN ticket as TK on B.booking_id = TK.booking_id
            JOIN journey_instance as JI ON TK.journey_id = JI.journey_id
            JOIN route r ON r.route_id = JI.route_id
            JOIN station s1 ON r.origin_station_id = s1.station_id
            JOIN station s2 ON r.destination_station_id = s2.station_id
            WHERE U.user_id = ?
            GROUP BY U.user_id, booking_id, TK.journey_id
            ORDER BY B.booking_date DESC;
        `, [userId]);
        return userBookingHistory;
    } catch (error) {
        console.error("Error happened in retrieveBookingHistoryForUser query", error);
        throw error;
    }
}

// Creating booking
// booking_date is NOT inserted: the column has DEFAULT CURRENT_TIMESTAMP.
// Passing undefined would insert NULL into a NOT NULL column and fail.
export const createBooking = async (booking) => {
    const {
        user_id,
        total_amount,
        payment_status,
        payment_method,
        payment_transaction_id,
        status
    } = booking;
    try {
        const [newBooking] = await pool.query(`
            INSERT INTO booking (user_id, total_amount, payment_status, payment_method, payment_transaction_id, status)
            VALUES (?, ?, ?, ?, ?, ?);
        `, [user_id, total_amount, payment_status, payment_method, payment_transaction_id, status]);
        return newBooking.insertId;
    } catch (error) {
        console.error("Error happened in createBooking query", error);
        throw error;
    }
}

// Transactional booking + tickets creation with double-booking prevention
export const createBookingWithTickets = async ({
    user_id,
    journey_id,
    seats,
    total_amount,
    payment_status,
    payment_method,
    payment_transaction_id,
    status
}) => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        if (!Array.isArray(seats) || seats.length === 0) {
            const err = new Error("No seats specified for this booking");
            err.statusCode = 400;
            throw err;
        }

        const seatIds = seats.map(s => s.seat_id);

        // Lock & check if any seat is already booked (and not cancelled) for this journey
        const [takenSeats] = await conn.query(
            `SELECT tk.seat_id, s.seat_number 
             FROM ticket tk
             JOIN seat s ON s.seat_id = tk.seat_id
             WHERE tk.journey_id = ? AND tk.seat_id IN (?) AND tk.status <> 'cancelled'
             FOR UPDATE`,
            [journey_id, seatIds]
        );

        if (takenSeats.length > 0) {
            const seatNames = takenSeats.map(ts => ts.seat_number || ts.seat_id).join(', ');
            const err = new Error(`Seat(s) ${seatNames} already reserved for this journey`);
            err.code = 'SEAT_ALREADY_BOOKED';
            err.statusCode = 409;
            throw err;
        }

        // Insert into booking table
        const [newBooking] = await conn.query(
            `INSERT INTO booking (user_id, total_amount, payment_status, payment_method, payment_transaction_id, status)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [user_id, total_amount, payment_status, payment_method, payment_transaction_id, status]
        );
        const bookingId = newBooking.insertId;

        // Insert or reactivate ticket for each seat
        const pricePerSeat = Number((Number(total_amount) / seats.length).toFixed(2));

        for (const seat of seats) {
            const { seat_id, passenger_name, passenger_national_id } = seat;

            // Only reactivate a ticket that was previously CANCELLED.
            // A 'valid' ticket means the seat is taken — the FOR UPDATE check above
            // already catches this, but being explicit here adds a safety layer.
            const [existing] = await conn.query(
                `SELECT ticket_id FROM ticket WHERE journey_id = ? AND seat_id = ? AND status = 'cancelled'`,
                [journey_id, seat_id]
            );

            if (existing.length > 0) {
                await conn.query(
                    `UPDATE ticket 
                     SET booking_id = ?, passenger_name = ?, passenger_national_id = ?, price_paid = ?, status = 'valid'
                     WHERE ticket_id = ?`,
                    [bookingId, passenger_name, passenger_national_id, pricePerSeat, existing[0].ticket_id]
                );
            } else {
                await conn.query(
                    `INSERT INTO ticket (booking_id, journey_id, seat_id, passenger_name, passenger_national_id, price_paid, status)
                     VALUES (?, ?, ?, ?, ?, ?, 'valid')`,
                    [bookingId, journey_id, seat_id, passenger_name, passenger_national_id, pricePerSeat]
                );
            }
        }

        await conn.commit();
        return bookingId;
    } catch (error) {
        await conn.rollback();
        console.error("Error in createBookingWithTickets transaction", error);
        throw error;
    } finally {
        conn.release();
    }
};

// Updating booking information (admin only)
export const updateBooking = async (booking) => {
    const { bookingId, total_amount, payment_status, payment_method } = booking;
    try {
        const [updatedBooking] = await pool.query(`
            UPDATE booking
            SET total_amount = ?, payment_status = ?, payment_method = ?
            WHERE booking_id = ?;
        `, [total_amount, payment_status, payment_method, bookingId]);
        return {
            info: updatedBooking.info,
            affectedRows: updatedBooking.affectedRows
        };
    } catch (error) {
        console.error("Error happened in updateBooking query", error);
        throw error;
    }
}

// Cancelling a booking + all its tickets, in ONE transaction:
// either both updates happen or neither does.
export const cancelBooking = async (bookingId) => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const [updatedBooking] = await conn.query(`
            UPDATE booking
            SET payment_status = 'cancelled', status = 'cancelled'
            WHERE booking_id = ?;
        `, [bookingId]);

        await conn.query(`
            UPDATE ticket
            SET status = 'cancelled'
            WHERE booking_id = ?;
        `, [bookingId]);

        await conn.commit();
        return {
            info: updatedBooking.info,
            affectedRows: updatedBooking.affectedRows
        };
    } catch (error) {
        await conn.rollback();
        console.error("Error happened in cancelBooking query", error);
        throw error;
    } finally {
        conn.release();
    }
}

// Deleting booking (admin only)
// Returns an object so handlers can check result.affectedRows
export const deleteBooking = async (bookingId) => {
    try {
        const [deletedBooking] = await pool.query(`
            DELETE FROM booking
            WHERE booking_id = ?;
        `, [bookingId]);
        return { affectedRows: deletedBooking.affectedRows };
    } catch (error) {
        console.error("Error happened in deleteBooking query", error);
        throw error;
    }
}