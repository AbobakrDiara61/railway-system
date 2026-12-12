import {
    addTicketToBooking,
    updateTicket,
    deleteTicket,
    cancelTicket,
    retrieveTicketById,
    retrieveAllTickets,
    retrieveTicketsBookingDetails
} from "../queries/ticket.repository.js";
import { userOwnsBooking } from "../queries/booking.repository.js";
import { isSeatTakenError } from "../utils/errors.js";
import { clipText, toPositiveInt } from "../utils/validation.js";

// Errors that carry one of these were raised on purpose and describe themselves.
const isExpectedError = (error) =>
    error.code === "SEAT_ALREADY_BOOKED" || [400, 404, 409].includes(error.statusCode);

const respondError = (res, error) =>
    res.status(error.statusCode || 409).json({ success: false, code: error.code, message: error.message });

const ADMIN_ROLES = ['admin', 'super_admin'];

// true when a value is missing or an empty string (0 is a valid value)
const isBlank = (v) => v === undefined || v === null || v === '';

// Admins can touch any booking; a passenger only their own. Checked against
// the booking table alone, so a booking that has no ticket yet still counts.
const ownsBooking = async (user, booking_id) =>
    ADMIN_ROLES.includes(user.role) ? true : userOwnsBooking(user.user_id, booking_id);

const createTicketHandler = async (req, res) => {
    try {
        // price_paid and status are deliberately not read: the server sets both.
        const { booking_id, journey_id, seat_id, passenger_name, passenger_national_id } = req.body;

        const parsedBookingId = toPositiveInt(booking_id);
        const parsedJourneyId = toPositiveInt(journey_id);
        const parsedSeatId = toPositiveInt(seat_id);
        const name = clipText(passenger_name);
        const nationalId = clipText(passenger_national_id, 50);

        if (!parsedBookingId || !parsedJourneyId || !parsedSeatId || !name || !nationalId)
            return res.status(400).json({
                success: false,
                message: "booking_id, journey_id, seat_id, passenger_name and passenger_national_id are required",
            });

        // The booking must belong to the logged-in user
        if (!(await ownsBooking(req.user, parsedBookingId)))
            return res.status(404).json({ success: false, message: "Booking not found" });

        // Journey, seat and price are all checked and computed in the transaction
        const id = await addTicketToBooking({
            booking_id: parsedBookingId,
            journey_id: parsedJourneyId,
            seat_id: parsedSeatId,
            passenger_name: name,
            passenger_national_id: nationalId,
        });
        const newTicket = await retrieveTicketById(id);
        return res.status(201).json({ success: true, message: "Ticket created successfully", ticket: newTicket });
    } catch (error) {
        if (isSeatTakenError(error))
            return res.status(409).json({ success: false, message: "Seat already reserved for this journey" });
        if (isExpectedError(error)) return respondError(res, error);
        console.error({ message: "Error happened in createTicketHandler", error });
        return res.status(500).json({ success: false, message: "Failed to create ticket." });
    }
}

// Admin only (enforced in the route)
const updateTicketHandler = async (req, res) => {
    try {
        const { status, ticket_id } = req.body;
        if (isBlank(status) || isBlank(ticket_id))
            return res.status(400).json({ success: false, message: "All fields are required" });

        const changed = await updateTicket({ status, ticket_id });
        if (!changed)
            return res.status(404).json({ success: false, message: "Ticket not found" });
        const updatedTicket = await retrieveTicketById(ticket_id);
        return res.status(200).json({ success: true, message: "Ticket updated successfully", ticket: updatedTicket });
    } catch (error) {
        if (isExpectedError(error)) return respondError(res, error);
        console.error({ message: "Error happened in updateTicketHandler", error });
        return res.status(500).json({ success: false, message: "Failed to update ticket." });
    }
}

const deleteTicketHandler = async (req, res) => {
    try {
        const { id } = req.params;
        if (!id)
            return res.status(400).json({ success: false, message: "Ticket ID is required" });

        const result = await deleteTicket(id);
        if (result.affectedRows === 0)
            return res.status(404).json({ success: false, message: "Ticket not found" });

        return res.status(200).json({ success: true, message: "Ticket deleted successfully" });
    } catch (error) {
        console.error({ message: "Error happened in deleteTicketHandler", error });
        return res.status(500).json({ success: false, message: "Failed to delete ticket." });
    }
}

const cancelTicketHandler = async (req, res) => {
    try {
        const { id } = req.params;
        if (!id)
            return res.status(400).json({ success: false, message: "Ticket ID is required" });

        // Ownership check: only the ticket's booking owner (or an admin) can cancel
        const ticket = await retrieveTicketById(id);
        if (ticket.length === 0 || !(await ownsBooking(req.user, ticket[0].booking_id)))
            return res.status(404).json({ success: false, message: "Ticket not found" });
        if (ticket[0].status === 'cancelled')
            return res.status(400).json({ success: false, message: "Ticket is already cancelled" });

        const cancelled = await cancelTicket(id);
        if (!cancelled)
            return res.status(404).json({ success: false, message: "Ticket not found" });
        const cancelledTicket = await retrieveTicketById(id);
        return res.status(200).json({ success: true, message: "Ticket cancelled successfully", ticket: cancelledTicket });
    } catch (error) {
        if (isExpectedError(error)) return respondError(res, error);
        console.error({ message: "Error happened in cancelTicketHandler", error });
        return res.status(500).json({ success: false, message: "Failed to cancel ticket." });
    }
}

const getTicketById = async (req, res) => {
    try {
        const { id } = req.params;
        if (!id)
            return res.status(400).json({ success: false, message: "Ticket ID is required" });

        const ticket = await retrieveTicketById(id);
        // Same 404 for "doesn't exist" and "not yours", so ids can't be probed
        if (ticket.length === 0 || !(await ownsBooking(req.user, ticket[0].booking_id)))
            return res.status(404).json({ success: false, message: "Ticket not found" });

        return res.status(200).json({ success: true, message: "Ticket found successfully", ticket });
    } catch (error) {
        console.error({ message: "Error happened in getTicketById", error });
        return res.status(500).json({ success: false, message: "Failed to get ticket." });
    }
}

// An empty list is a normal result, so these return 200 + [] instead of 404.
const getAllTickets = async (req, res) => {
    try {
        const tickets = await retrieveAllTickets();
        return res.status(200).json({ success: true, message: "All tickets found successfully", tickets });
    } catch (error) {
        console.error({ message: "Error happened in getAllTickets", error });
        return res.status(500).json({ success: false, message: "Failed to get tickets." });
    }
}

const getTicketsBookingDetails = async (req, res) => {
    try {
        const ticketsBookingDetails = await retrieveTicketsBookingDetails();
        return res.status(200).json({ success: true, message: "All tickets booking details found successfully", ticketsBookingDetails });
    } catch (error) {
        console.error({ message: "Error happened in getTicketsBookingDetails", error });
        return res.status(500).json({ success: false, message: "Failed to get ticket's booking details." });
    }
}

export {
    createTicketHandler,
    updateTicketHandler,
    deleteTicketHandler,
    cancelTicketHandler,
    getTicketById,
    getAllTickets,
    getTicketsBookingDetails
};