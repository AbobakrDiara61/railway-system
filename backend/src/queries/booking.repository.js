import { query, queryOne, execute, transaction } from "../config/db.js";
import { badRequest, conflict } from "../utils/httpError.js";

// One row per booking (and journey) with its route, stations, train and seats.
// Used by passenger history (FR-10) and admin booking oversight (SF-19).
const BOOKING_SUMMARY_SELECT = `
    SELECT b.booking_id, b.user_id, b.booking_date, b.total_amount,
           b.payment_status, b.payment_method, b.status, b.status AS booking_status,
           u.full_name, u.email,
           j.journey_id, j.status AS journey_status, j.departure_date_time, j.arrival_date_time,
           t.train_number, t.type AS train_type, j.route_id, r.route_name, r.distance_km,
           s1.station_name AS origin, s2.station_name AS destination,
           s1.city AS origin_city, s2.city AS destination_city,
           COUNT(tk.ticket_id)                                         AS seat_count,
           CAST(SUM(tk.status <> 'cancelled') AS UNSIGNED)             AS valid_tickets,
           GROUP_CONCAT(s.seat_number ORDER BY s.seat_id SEPARATOR ', ') AS seats
    FROM booking b
    JOIN users u            ON u.user_id = b.user_id
    JOIN ticket tk          ON tk.booking_id = b.booking_id
    JOIN seat s             ON s.seat_id = tk.seat_id
    JOIN journey_instance j ON j.journey_id = tk.journey_id
    JOIN train t            ON t.train_id = j.train_id
    JOIN route r            ON r.route_id = j.route_id
    JOIN station s1         ON s1.station_id = r.origin_station_id
    JOIN station s2         ON s2.station_id = r.destination_station_id`;

const BOOKING_SUMMARY_GROUP = `
    GROUP BY b.booking_id, j.journey_id
    ORDER BY b.booking_date DESC, b.booking_id DESC`;

export const retrieveBookingHistory = () =>
    query(`${BOOKING_SUMMARY_SELECT} ${BOOKING_SUMMARY_GROUP}`);

export const retrieveBookingHistoryForUser = (userId) =>
    query(`${BOOKING_SUMMARY_SELECT} WHERE b.user_id = ? ${BOOKING_SUMMARY_GROUP}`, [userId]);

export const retrieveBooking = (bookingId) =>
    queryOne(`SELECT * FROM booking WHERE booking_id = ?`, [bookingId]);

// Departure time for a booking (via its tickets) — passengers cannot cancel past trips.
export const retrieveBookingDeparture = async (bookingId) =>
    (await queryOne(`
        SELECT j.departure_date_time
        FROM ticket tk
        JOIN journey_instance j ON j.journey_id = tk.journey_id
        WHERE tk.booking_id = ?
        LIMIT 1`, [bookingId]))?.departure_date_time ?? null;

/**
 * FR-12 ticket: one row per seat of the booking. `userId = null` is an admin
 * lookup (any owner); otherwise only the owner's booking matches.
 */
export const retrieveBookingTickets = (bookingId, userId = null) =>
    query(`
        SELECT b.booking_id, b.booking_date, b.total_amount, b.payment_status,
               b.payment_method, b.status, u.full_name,
               tk.ticket_id, tk.passenger_name, tk.price_paid, tk.status AS ticket_status,
               s.seat_number, c.carriage_number, c.class,
               j.journey_id, j.departure_date_time, j.arrival_date_time,
               t.train_number, t.type AS train_type, r.route_name,
               s1.station_name AS origin, s2.station_name AS destination
        FROM booking b
        JOIN users u            ON u.user_id = b.user_id
        JOIN ticket tk          ON tk.booking_id = b.booking_id
        JOIN seat s             ON s.seat_id = tk.seat_id
        JOIN carriage c         ON c.carriage_id = s.carriage_id
        JOIN journey_instance j ON j.journey_id = tk.journey_id
        JOIN train t            ON t.train_id = j.train_id
        JOIN route r            ON r.route_id = j.route_id
        JOIN station s1         ON s1.station_id = r.origin_station_id
        JOIN station s2         ON s2.station_id = r.destination_station_id
        WHERE b.booking_id = ? ${userId ? 'AND b.user_id = ?' : ''}
        ORDER BY s.seat_id`,
        userId ? [bookingId, userId] : [bookingId]);

/**
 * FR-09 steps 5–11, all in one transaction:
 * lock the requested seat rows, check they belong to the journey's train and
 * are not taken, then insert the booking and one ticket per seat.
 * UNIQUE(seat_id, journey_id, active_flag) on `ticket` is the last line of
 * defence against a concurrent double booking (NFR-R02).
 */
export const createBookingWithTickets = ({
    user_id, journey, seats, price_per_seat, total_amount,
    payment_status, payment_method, payment_transaction_id,
}) => transaction(async (conn) => {
    const seatIds = seats.map(s => s.seat_id);

    const [ownSeats] = await conn.query(
        `SELECT s.seat_id
         FROM seat s
         JOIN carriage c ON c.carriage_id = s.carriage_id
         WHERE s.seat_id IN (?) AND c.train_id = ?
         FOR UPDATE`,
        [seatIds, journey.train_id],
    );
    if (ownSeats.length !== seatIds.length)
        throw badRequest('One or more seats do not belong to this journey');

    const [taken] = await conn.query(
        `SELECT s.seat_number
         FROM ticket tk
         JOIN seat s ON s.seat_id = tk.seat_id
         WHERE tk.journey_id = ? AND tk.seat_id IN (?) AND tk.status <> 'cancelled'`,
        [journey.journey_id, seatIds],
    );
    if (taken.length > 0)
        throw conflict(`Seat(s) ${taken.map(t => t.seat_number).join(', ')} already reserved for this journey`);

    const [booking] = await conn.query(
        `INSERT INTO booking (user_id, total_amount, payment_status, payment_method, payment_transaction_id, status)
         VALUES (?, ?, ?, ?, ?, 'pending')`,
        [user_id, total_amount, payment_status, payment_method, payment_transaction_id],
    );

    try {
        await conn.query(
            `INSERT INTO ticket (booking_id, journey_id, seat_id, passenger_name, passenger_national_id, price_paid, status)
             VALUES ?`,
            [seats.map(s => [
                booking.insertId, journey.journey_id, s.seat_id,
                s.passenger_name, s.passenger_national_id, price_per_seat, 'valid',
            ])],
        );
    } catch (error) {
        // Another booking took one of these seats after the check above (NFR-R02)
        if (error.code === 'ER_DUP_ENTRY')
            throw conflict('One or more seats were just reserved by another passenger, please pick again');
        throw error;
    }
    return booking.insertId;
});

// FR-11: booking and all its tickets are cancelled atomically (NFR-R03).
export const cancelBooking = (bookingId) => transaction(async (conn) => {
    const [result] = await conn.query(
        `UPDATE booking SET status = 'cancelled', payment_status = 'cancelled' WHERE booking_id = ?`,
        [bookingId],
    );
    await conn.query(`UPDATE ticket SET status = 'cancelled' WHERE booking_id = ?`, [bookingId]);
    return result.affectedRows;
});

export const updateBooking = async ({ booking_id, total_amount, payment_status, payment_method }) =>
    (await execute(
        `UPDATE booking SET total_amount = ?, payment_status = ?, payment_method = ? WHERE booking_id = ?`,
        [total_amount, payment_status, payment_method, booking_id],
    )).affectedRows;

export const deleteBooking = async (bookingId) =>
    (await execute(`DELETE FROM booking WHERE booking_id = ?`, [bookingId])).affectedRows;
