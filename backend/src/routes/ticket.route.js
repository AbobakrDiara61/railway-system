import express from 'express';
import {
    getTicketById,
    getAllTickets,
    getTicketsBookingDetails,
    updateTicketHandler,
    deleteTicketHandler,
} from '../controllers/ticket.controller.js';
import { protect } from '../middlewares/authMiddleware.js';
import { adminOnly } from '../middlewares/roleMiddleware.js';

const router = express.Router();

router.get('/',         protect, adminOnly, getAllTickets);
router.get('/bookings', protect, adminOnly, getTicketsBookingDetails);
router.get('/:id',      protect, getTicketById);
router.put('/:id',      protect, adminOnly, updateTicketHandler);
router.delete('/:id',   protect, adminOnly, deleteTicketHandler);

export default router;
