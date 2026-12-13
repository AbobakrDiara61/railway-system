import { query, queryOne, execute, transaction } from "../config/db.js";

export const retrieveAllTickets = () =>
    query(`SELECT * FROM ticket ORDER BY ticket_id DESC`);

export const retrieveTicketById = (ticketId) =>
    queryOne(`SELECT * FROM ticket WHERE ticket_id = ?`, [ticketId]);

// Explicit booking columns: `SELECT *` over both tables made the two `status`
// columns overwrite each other in the result object.
export const retrieveTicketsBookingDetails = () =>
    query(`
        SELECT t.*,
               b.user_id, b.booking_date, b.total_amount,
               b.payment_status, b.payment_method,
               b.payment_transaction_id, b.status AS booking_status
        FROM ticket t
        JOIN booking b ON b.booking_id = t.booking_id
        ORDER BY t.ticket_id DESC`);

/**
 * Admin correction of one ticket, in one transaction with its booking:
 * cancelling takes the ticket's price off the booking total and cancels a
 * booking that has no valid ticket left; revalidating adds the price back.
 * The ticket row is kept either way (NFR-R04).
 */
export const updateTicketStatus = (ticketId, status) => transaction(async (conn) => {
    const [[ticket]] = await conn.query(
        `SELECT booking_id, price_paid, status FROM ticket WHERE ticket_id = ? FOR UPDATE`, [ticketId]);
    if (!ticket || ticket.status === status) return;

    await conn.query(`UPDATE ticket SET status = ? WHERE ticket_id = ?`, [status, ticketId]);
    const change = status === 'cancelled' ? -ticket.price_paid : ticket.price_paid;
    await conn.query(
        `UPDATE booking SET total_amount = GREATEST(total_amount + ?, 0) WHERE booking_id = ?`,
        [change, ticket.booking_id]);
    if (status === 'cancelled')
        await conn.query(
            `UPDATE booking SET status = 'cancelled', payment_status = 'cancelled'
             WHERE booking_id = ? AND status <> 'cancelled'
               AND NOT EXISTS (SELECT 1 FROM ticket WHERE booking_id = ? AND status <> 'cancelled')`,
            [ticket.booking_id, ticket.booking_id]);
});

export const deleteTicket = async (ticketId) =>
    (await execute(`DELETE FROM ticket WHERE ticket_id = ?`, [ticketId])).affectedRows;
