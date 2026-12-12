import pool from "../config/db.js";
import { pricePerSeat } from "../config/pricing.js";
import { assertSeatsAreBookable } from "./booking.repository.js";
import { httpError, isSeatTakenError, seatTakenError } from "../utils/errors.js";

// Run `work` in a transaction: on the caller's connection (the caller then owns
// the transaction), otherwise on a new one that is committed or rolled back.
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

// NOTE: every function logs AND re-throws (see booking.repository.js).
// This is what lets the controller turn a duplicate seat into a 409.

export const retrieveAllTickets = async () => {
    try {
        const [tickets] = await pool.query(`
            SELECT * FROM ticket;
        `);
        return tickets;
    } catch (error) {
        console.error("Error happened in retrieveAllTickets query", error);
        throw error;
    }
}

// GET ticket
export const retrieveTicketById = async (ticketId) => {
    try {
        const [ticket] = await pool.query(`
            SELECT * FROM ticket WHERE ticket_id = ?;
        `, [ticketId]);
        return ticket;
    } catch (error) {
        console.error("Error happened in retrieveTicketById query", error);
        throw error;
    }
}

// Explicit columns: "SELECT *" over ticket + booking made the two "status"
// (and "booking_id") columns overwrite each other in the result object.
export const retrieveTicketsBookingDetails = async () => {
    try {
        const [result] = await pool.query(`
            SELECT T.*,
                   B.user_id, B.booking_date, B.total_amount,
                   B.payment_status, B.payment_method,
                   B.payment_transaction_id, B.status AS booking_status
            FROM ticket T
            JOIN booking B ON T.booking_id = B.booking_id;
        `);
        return result;
    } catch (error) {
        console.error("Error happened in retrieveTicketsBookingDetails query", error);
        throw error;
    }
}

// Cancelling one ticket, in one transaction: the seat is released (the row
// stays with the booking as its history), the booking total drops by what the
// ticket cost, and a booking left without a valid ticket is cancelled too.
// Returns 1, or 0 when there is no such ticket.
export const cancelTicket = async (ticketId, conn = null) =>
    inTransaction(conn, async (c) => {
        const [[ticket]] = await c.query(
            `SELECT ticket_id, booking_id, price_paid, status FROM ticket WHERE ticket_id = ? FOR UPDATE`,
            [ticketId]
        );
        if (!ticket) return 0;
        if (ticket.status === 'cancelled')
            throw httpError(400, "Ticket is already cancelled", "TICKET_ALREADY_CANCELLED");

        await c.query(`UPDATE ticket SET status = 'cancelled' WHERE ticket_id = ?`, [ticketId]);
        await c.query(
            `UPDATE booking SET total_amount = GREATEST(total_amount - ?, 0) WHERE booking_id = ?`,
            [ticket.price_paid, ticket.booking_id]
        );
        await c.query(
            `UPDATE booking
             SET payment_status = 'cancelled', status = 'cancelled'
             WHERE booking_id = ? AND status <> 'cancelled'
               AND NOT EXISTS (
                   SELECT 1 FROM ticket
                   WHERE ticket.booking_id = ? AND status <> 'cancelled'
               )`,
            [ticket.booking_id, ticket.booking_id]
        );
        return 1;
    });

// Adding one ticket to an existing booking, in one transaction with the
// booking's total. The price comes from the journey's route: the client never
// supplies it. Returns the new ticket id.
export const addTicketToBooking = async (
    { booking_id, journey_id, seat_id, passenger_name, passenger_national_id },
    conn = null
) =>
    inTransaction(conn, async (c) => {
        const [[booking]] = await c.query(
            `SELECT status FROM booking WHERE booking_id = ? FOR UPDATE`,
            [booking_id]
        );
        if (!booking) throw httpError(404, "Booking not found");
        if (booking.status === 'cancelled')
            throw httpError(409, "This booking is cancelled", "BOOKING_CANCELLED");

        // Journey sellable, seat on its train, seat free (and locked)
        const { journey } = await assertSeatsAreBookable(c, journey_id, [seat_id]);

        const price = pricePerSeat(Number(journey.distance_km) || 0, "economy");
        let ticketId;
        try {
            const [result] = await c.query(
                `INSERT INTO ticket (booking_id, journey_id, seat_id, passenger_name, passenger_national_id, price_paid, status)
                 VALUES (?, ?, ?, ?, ?, ?, 'valid')`,
                [booking_id, journey_id, seat_id, passenger_name, passenger_national_id, price]
            );
            ticketId = result.insertId;
        } catch (error) {
            if (isSeatTakenError(error)) throw seatTakenError([seat_id]);
            throw error;
        }
        await c.query(
            `UPDATE booking SET total_amount = total_amount + ? WHERE booking_id = ?`,
            [price, booking_id]
        );
        return ticketId;
    });

// Updating ticket (admin only). A cancellation is the only change the data
// model keeps consistent, so it is the only one allowed: the booking total
// follows and an emptied booking is cancelled. A cancelled seat is released
// and can be booked again instead of being "restored".
// Returns 1, or 0 when there is no such ticket.
export const updateTicket = async ({ status, ticket_id }) => {
    if (status !== 'cancelled')
        throw httpError(400, "A ticket can only be set to 'cancelled'");
    return cancelTicket(ticket_id);
};

// Deleting ticket (admin only)
// Returns an object so handlers can check result.affectedRows
export const deleteTicket = async (ticketId) => {
    try {
        const [deletedTicket] = await pool.query(`
            DELETE FROM ticket
            WHERE ticket_id = ?;
        `, [ticketId]);
        return { affectedRows: deletedTicket.affectedRows };
    } catch (error) {
        console.error("Error happened in deleteTicket query", error);
        throw error;
    }
}