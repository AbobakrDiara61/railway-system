import pool from "../config/db.js";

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

// Cancelling ticket
// Takes a plain id (the controller passes the id). Before, it destructured
// { ticket_id } from a number, got undefined, and never updated any row.
export const cancelTicket = async (ticketId) => {
    try {
        const [ticket] = await pool.query(`
            UPDATE ticket SET status = 'cancelled' WHERE ticket_id = ?;
        `, [ticketId]);
        return {
            info: ticket.info,
            affectedRows: ticket.affectedRows
        };
    } catch (error) {
        console.error("Error happened in cancelTicket query", error);
        throw error;
    }
}

// Creating ticket
export const createTicket = async (ticket) => {
    const {
        booking_id,
        journey_id,
        seat_id,
        passenger_name,
        passenger_national_id,
        price_paid,
        status
    } = ticket;
    try {
        const [newTicket] = await pool.query(`
            INSERT INTO ticket (booking_id, journey_id, seat_id, passenger_name, passenger_national_id, price_paid, status)
            VALUES (?, ?, ?, ?, ?, ?, ?);
        `, [booking_id, journey_id, seat_id, passenger_name, passenger_national_id, price_paid, status]);
        return newTicket.insertId;
    } catch (error) {
        console.error("Error happened in createTicket query", error);
        throw error;
    }
}

// Updating ticket (admin only)
export const updateTicket = async (ticket) => {
    const { status, ticket_id } = ticket;
    try {
        const [updatedTicket] = await pool.query(`
            UPDATE ticket
            SET status = ?
            WHERE ticket_id = ?;
        `, [status, ticket_id]);
        return {
            info: updatedTicket.info,
            affectedRows: updatedTicket.affectedRows
        };
    } catch (error) {
        console.error("Error happened in updateTicket query", error);
        throw error;
    }
}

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