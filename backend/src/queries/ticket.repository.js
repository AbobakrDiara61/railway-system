import { query, queryOne, execute } from "../config/db.js";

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

export const updateTicketStatus = async (ticketId, status) =>
    (await execute(`UPDATE ticket SET status = ? WHERE ticket_id = ?`, [status, ticketId])).affectedRows;

export const deleteTicket = async (ticketId) =>
    (await execute(`DELETE FROM ticket WHERE ticket_id = ?`, [ticketId])).affectedRows;
