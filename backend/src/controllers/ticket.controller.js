import {
    createTicket,
    updateTicket,
    deleteTicket,
    cancelTicket,
    retrieveTicketById,
    retrieveAllTickets,
    retrieveTicketsBookingDetails
} from "../queries/ticket.repository.js";
import { retrieveUserBookingById } from "../queries/booking.repository.js";
import { retrieveJourneyById } from "../queries/journey.repository.js";
import { pricePerSeat } from "../config/pricing.js";

const ADMIN_ROLES = ['admin', 'super_admin'];

// true when a value is missing or an empty string (0 is a valid value)
const isBlank = (v) => v === undefined || v === null || v === '';

// Admins can touch any booking; a passenger only their own.
const ownsBooking = async (user, booking_id) => {
    if (ADMIN_ROLES.includes(user.role)) return true;
    const own = await retrieveUserBookingById(user.user_id, booking_id);
    return own.length > 0;
};

const createTicketHandler = async (req, res) => {
    try {
        // Take ONLY the fields we need (no passing req.body straight to the DB)
        const {
            booking_id,
            journey_id,
            seat_id,
            passenger_name,
            passenger_national_id,
            price_paid,
            status = 'valid'
        } = req.body;

        if (
            isBlank(booking_id) || isBlank(journey_id) || isBlank(seat_id) ||
            isBlank(passenger_name) || isBlank(passenger_national_id)
        )
            return res.status(400).json({ success: false, message: "All fields are required" });

        // Sweep fix: price is ALWAYS server-calculated (PDF C-04) — any
        // client-supplied price_paid/status is ignored on this endpoint.
        const journey = await retrieveJourneyById(journey_id);
        if (!journey)
            return res.status(404).json({ success: false, message: "Journey not found" });
        const price = pricePerSeat(Number(journey.distance_km) || 0, 'economy');

        // The booking must belong to the logged-in user
        if (!(await ownsBooking(req.user, booking_id)))
            return res.status(404).json({ success: false, message: "Booking not found" });

        const id = await createTicket({
            booking_id, journey_id, seat_id,
            passenger_name, passenger_national_id,
            price_paid: price, status: 'valid'
        });
        const newTicket = await retrieveTicketById(id);
        return res.status(201).json({ success: true, message: "Ticket created successfully", ticket: newTicket });
    } catch (error) {
        // Duplicate key: the seat is taken (BR: no double-booking) -> 409, not 500
        if (error.code === 'ER_DUP_ENTRY') {
            const msg = String(error.sqlMessage || '');
            if (msg.includes('uq_seat_journey'))
                return res.status(409).json({ success: false, message: "Seat already reserved for this journey" });
            return res.status(409).json({ success: false, message: "Duplicate ticket data (check passenger national ID)" });
        }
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

        const result = await updateTicket({ status, ticket_id });
        if (result.affectedRows === 0)
            return res.status(404).json({ success: false, message: "Ticket not found" });
        const updatedTicket = await retrieveTicketById(ticket_id);
        return res.status(200).json({ success: true, message: "Ticket updated successfully", ticket: updatedTicket });
    } catch (error) {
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

        const result = await cancelTicket(id);
        if (result.affectedRows === 0)
            return res.status(404).json({ success: false, message: "Ticket not found" });
        const cancelledTicket = await retrieveTicketById(id);
        return res.status(200).json({ success: true, message: "Ticket cancelled successfully", ticket: cancelledTicket });
    } catch (error) {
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