import express from 'express'
import {
    createTicketHandler,
    updateTicketHandler,
    deleteTicketHandler,
    cancelTicketHandler,
    getTicketById,
    getAllTickets,
    getTicketsBookingDetails
} from '../controllers/ticket.controller.js';
import { protect } from '../middlewares/authMiddleware.js';
import { adminOnly } from '../middlewares/roleMiddleware.js';

const router = express.Router();

router.post('/', protect, createTicketHandler);
router.put('/', protect, adminOnly, updateTicketHandler);
router.put('/cancel/:id', protect, cancelTicketHandler);
router.delete('/:id', protect, adminOnly, deleteTicketHandler);
router.get('/', protect, adminOnly, getAllTickets);
// IMPORTANT: '/bookings' must be declared BEFORE '/:id',
// otherwise Express treats "bookings" as an id and never reaches this route.
router.get('/bookings', protect, adminOnly, getTicketsBookingDetails);
router.get('/:id', protect, getTicketById);

export default router