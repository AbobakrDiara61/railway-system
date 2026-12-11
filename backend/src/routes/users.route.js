import express from 'express'
import {
    getAllUsers,
    getUserById,
    getUsersBookings,
    getReport,
    deleteUserById,
} from '../controllers/users.controller.js';
import { protect } from '../middlewares/authMiddleware.js';
import { adminOnly } from '../middlewares/roleMiddleware.js';

const router = express.Router();

// Fixed P-01: static routes before /:id
router.get('/',          protect, adminOnly, getAllUsers);
router.get('/bookings',  protect, adminOnly, getUsersBookings);  // ← before /:id
router.get('/report',    protect, adminOnly, getReport);         // ← before /:id
router.get('/:id',       protect, adminOnly, getUserById);
router.delete('/:id',    protect, adminOnly, deleteUserById);

export default router