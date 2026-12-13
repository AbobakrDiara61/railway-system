import express from 'express';
import { idParam } from '../middlewares/idParam.js';
import {
    createBookingHandler,
    getBookingHistory,
    getBookingHistoryForUser,
    getBookingById,
    cancelBookingHandler,
    updateBookingHandler,
    deleteBookingHandler,
} from '../controllers/booking.controller.js';
import { protect } from '../middlewares/authMiddleware.js';
import { adminOnly } from '../middlewares/roleMiddleware.js';

const router = express.Router();
router.param('id', idParam);

router.post('/',            protect, createBookingHandler);
router.get('/history/user', protect, getBookingHistoryForUser);
router.get('/history',      protect, adminOnly, getBookingHistory);
router.get('/:id',          protect, getBookingById);        // owner or admin (checked in handler)
router.put('/:id/cancel',   protect, cancelBookingHandler);  // owner or admin (checked in handler)
router.put('/:id',          protect, adminOnly, updateBookingHandler);
router.delete('/:id',       protect, adminOnly, deleteBookingHandler);

export default router;
