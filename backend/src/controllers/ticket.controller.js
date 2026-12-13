import {
    retrieveAllTickets,
    retrieveTicketById,
    retrieveTicketsBookingDetails,
    updateTicketStatus,
    deleteTicket,
} from '../queries/ticket.repository.js';
import { retrieveBooking } from '../queries/booking.repository.js';
import { isAdmin } from '../middlewares/roleMiddleware.js';
import { ok } from '../utils/http.js';
import { badRequest, notFound, orNotFound } from '../utils/httpError.js';
import { oneOf } from '../utils/validate.js';

// Tickets are created and cancelled through their booking (FR-09 / FR-11);
// these endpoints only read them, plus admin corrections.

const TICKET_STATUSES = ['valid', 'cancelled'];

// GET /api/tickets/:id — owner or admin; same 404 for "missing" and "not yours".
export const getTicketById = async (req, res) => {
    const ticket = await retrieveTicketById(req.params.id);
    const booking = ticket && await retrieveBooking(ticket.booking_id);
    if (!booking || (!isAdmin(req.user) && booking.user_id !== req.user.user_id))
        throw notFound('Ticket not found');
    return ok(res, ticket);
};

export const getAllTickets = async (req, res) => ok(res, await retrieveAllTickets());

export const getTicketsBookingDetails = async (req, res) => ok(res, await retrieveTicketsBookingDetails());

// PUT /api/tickets/:id — admin
export const updateTicketHandler = async (req, res) => {
    const status = oneOf(req.body.status, TICKET_STATUSES, 'status');
    const ticket = orNotFound(await retrieveTicketById(req.params.id), 'Ticket not found');
    if (status === 'valid' && (await retrieveBooking(ticket.booking_id))?.status === 'cancelled')
        throw badRequest('Cannot revalidate a ticket of a cancelled booking');
    await updateTicketStatus(req.params.id, status);
    return ok(res, await retrieveTicketById(req.params.id), 'Ticket updated successfully');
};

// DELETE /api/tickets/:id — admin
export const deleteTicketHandler = async (req, res) => {
    orNotFound(await deleteTicket(req.params.id), 'Ticket not found');
    return ok(res, null, 'Ticket deleted successfully');
};
