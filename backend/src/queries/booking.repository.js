import pool from "../config/db.js";
import { totalBookingPrice } from "../config/pricing.js";
import { httpError, isSeatTakenError, seatTakenError } from "../utils/errors.js";

// NOTE: every function logs AND re-throws. Before, errors were swallowed
// (the function returned undefined), so a failed INSERT still ended in a
// "201 Created" response with an empty body.

/**
 * Run `work` inside a transaction. With a connection from the caller, the
 * caller owns the transaction (the tests use this to roll everything back).
 */
const inTransaction = async (conn, work) => {
    if (conn) return work(conn);
    const own = await pool.getConnection();
    try {
        await own.beginTransaction();
        const result = await work(own);
        await own.commit();
        return result;
    } catch (error) {
        await own.rollback();
        throw error;
    } finally {
        own.release();
    }
};

/**
 * Inside a transaction: the journey must still be sellable, every seat must be
 * in a carriage of the journey's train, and no seat may hold a valid ticket.
 * Throws an error with `statusCode` (404, 409 or 400) otherwise.
 * Returns the journey (with distance_km) and the matched seats.
 */
export const assertSeatsAreBookable = async (conn, journeyId, seatIds) => {
    const [[journey]] = await conn.query(
        `SELECT j.status, j.departure_date_time, r.distance_km
         FROM journey_instance j
         JOIN route r ON r.route_id = j.route_id
         WHERE j.journey_id = ?`,
        [journeyId]
    );
    if (!journey) throw httpError(404, "Journey not found");
    if (journey.status !== "scheduled")
        throw httpError(409, `This journey is ${journey.status} and cannot be booked`, "JOURNEY_NOT_BOOKABLE");
    if (new Date(journey.departure_date_time).getTime() <= Date.now())
        throw httpError(409, "This journey has already departed", "JOURNEY_DEPARTED");

    const [seats] = await conn.query(
        `SELECT s.seat_id, s.seat_number
         FROM seat s
         JOIN carriage c ON c.carriage_id = s.carriage_id
         JOIN journey_instance j ON j.train_id = c.train_id
         WHERE j.journey_id = ? AND s.seat_id IN (?)`,
        [journeyId, seatIds]
    );
    if (seats.length !== new Set(seatIds).size)
        throw httpError(400, "One or more seats are not on this journey's train", "SEAT_NOT_ON_TRAIN");

    // Lock the tickets that already hold these seats on this journey
    const [taken] = await conn.query(
        `SELECT tk.seat_id, s.seat_number
         FROM ticket tk
         JOIN seat s ON s.seat_id = tk.seat_id
         WHERE tk.journey_id = ? AND tk.seat_id IN (?) AND tk.status <> 'cancelled'
         FOR UPDATE`,
        [journeyId, seatIds]
    );
    if (taken.length > 0) throw seatTakenError(taken.map((t) => t.seat_number));

    return { journey, seats };
};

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

// GET booking
export const retrieveBooking = async (booking_id, conn = pool) => {
    try {
        const [booking] = await conn.query(`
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

// One row per booking and journey, with what the passenger screens and the
// assistant need: booking and journey status, train, seats and passengers.
const BOOKING_VIEW = `
    SELECT U.full_name, B.booking_id, B.booking_date, B.status AS booking_status,
           B.total_amount, B.payment_status, B.payment_method,
           JI.journey_id, JI.status AS journey_status, JI.route_id,
           R.route_name, R.distance_km,
           S1.station_name AS origin, S1.city AS origin_city,
           S2.station_name AS destination, S2.city AS destination_city,
           T.train_number, T.type AS train_type,
           JI.departure_date_time, JI.arrival_date_time,
           COUNT(TK.ticket_id) AS tickets,
           SUM(CASE WHEN TK.status <> 'cancelled' THEN 1 ELSE 0 END) AS valid_tickets,
           GROUP_CONCAT(CASE WHEN TK.status <> 'cancelled' THEN S.seat_number END
                       ORDER BY S.seat_number SEPARATOR ', ') AS seats,
           GROUP_CONCAT(CASE WHEN TK.status <> 'cancelled' THEN TK.passenger_name END
                       ORDER BY S.seat_number SEPARATOR ', ') AS passengers
    FROM users AS U
    JOIN booking AS B ON U.user_id = B.user_id
    JOIN ticket AS TK ON B.booking_id = TK.booking_id
    JOIN journey_instance AS JI ON TK.journey_id = JI.journey_id
    JOIN train AS T ON T.train_id = JI.train_id
    JOIN seat AS S ON S.seat_id = TK.seat_id
    JOIN route AS R ON R.route_id = JI.route_id
    JOIN station AS S1 ON R.origin_station_id = S1.station_id
    JOIN station AS S2 ON R.destination_station_id = S2.station_id`;

// GET user's booking by ID (client). Scoped to the user, so it doubles as the
// ownership check for cancelling.
export const retrieveUserBookingById = async (userId, bookingId, conn = pool) => {
    try {
        const [booking] = await conn.query(`
            ${BOOKING_VIEW}
            WHERE U.user_id = ? AND B.booking_id = ?
            GROUP BY U.user_id, B.booking_id, TK.journey_id;
        `, [userId, bookingId]);
        return booking;
    } catch (error) {
        console.error("Error happened in retrieveUserBookingById query", error);
        throw error;
    }
}

export const retrieveBookingHistory = async () => {
    try {
        const [users] = await pool.query(`
            ${BOOKING_VIEW}
            GROUP BY U.user_id, B.booking_id, TK.journey_id
            ORDER BY U.full_name DESC;
        `);
        return users;
    } catch (error) {
        console.error("Error happened in retrieveBookingHistory query", error);
        throw error;
    }
}

// Newest trip first
export const retrieveBookingHistoryForUser = async (userId, conn = pool) => {
    try {
        const [userBookingHistory] = await conn.query(`
            ${BOOKING_VIEW}
            WHERE U.user_id = ?
            GROUP BY U.user_id, B.booking_id, TK.journey_id
            ORDER BY B.booking_date DESC, B.booking_id DESC;
        `, [userId]);
        return userBookingHistory;
    } catch (error) {
        console.error("Error happened in retrieveBookingHistoryForUser query", error);
        throw error;
    }
}

// Transactional booking + tickets creation with double-booking prevention.
// The fare is computed here from the journey's route: the client never supplies it.
export const createBookingWithTickets = async ({
    user_id,
    journey_id,
    seats,
    payment_method,
    payment_transaction_id
}, conn = null) => {
    if (!Array.isArray(seats) || seats.length === 0) {
        throw httpError(400, "No seats specified for this booking");
    }

    return inTransaction(conn, async (c) => {
        const { journey, seats: matched } = await assertSeatsAreBookable(c, journey_id, seats.map((s) => s.seat_id));
        const seatNumbers = Object.fromEntries(matched.map((s) => [s.seat_id, s.seat_number]));

        const total_amount = totalBookingPrice(Number(journey.distance_km) || 0, 'economy', seats.length);

        // Insert into booking table
        const [newBooking] = await c.query(
            `INSERT INTO booking (user_id, total_amount, payment_status, payment_method, payment_transaction_id, status)
             VALUES (?, ?, 'pending', ?, ?, 'pending')`,
            [user_id, total_amount, payment_method, payment_transaction_id]
        );
        const bookingId = newBooking.insertId;
        const pricePerSeat = Number((total_amount / seats.length).toFixed(2));

        // A cancelled ticket keeps its row (migration 005), so every booking
        // inserts its own ticket instead of reusing the old one.
        for (const seat of seats) {
            try {
                await c.query(
                    `INSERT INTO ticket (booking_id, journey_id, seat_id, passenger_name, passenger_national_id, price_paid, status)
                     VALUES (?, ?, ?, ?, ?, ?, 'valid')`,
                    [bookingId, journey_id, seat.seat_id, seat.passenger_name, seat.passenger_national_id, pricePerSeat]
                );
            } catch (error) {
                // Two requests for the same seat can pass the check above together;
                // the unique key is the final judge.
                if (isSeatTakenError(error)) throw seatTakenError([seatNumbers[seat.seat_id] ?? seat.seat_id]);
                throw error;
            }
        }
        return bookingId;
    });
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
export const cancelBooking = async (bookingId, conn = null) =>
    inTransaction(conn, async (c) => {
        const [updatedBooking] = await c.query(`
            UPDATE booking
            SET payment_status = 'cancelled', status = 'cancelled'
            WHERE booking_id = ?;
        `, [bookingId]);

        await c.query(`
            UPDATE ticket
            SET status = 'cancelled'
            WHERE booking_id = ?;
        `, [bookingId]);

        return {
            info: updatedBooking.info,
            affectedRows: updatedBooking.affectedRows
        };
    });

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
