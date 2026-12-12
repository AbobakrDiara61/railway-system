import { Router } from 'express';
import {
    getAllSeats,
    getSeatsCountsPerCarriage,
    getSeatCarriageTrainDetails,
    getSeatsAvailability,
} from '../controllers/seat.controller.js';
import { protect } from '../middlewares/authMiddleware.js';
import { adminOnly } from '../middlewares/roleMiddleware.js';

const router = Router();

router.use(protect);

router.get('/availability',        getSeatsAvailability);
router.get('/',                    adminOnly, getAllSeats);
router.get('/counts-per-carriage', adminOnly, getSeatsCountsPerCarriage);
router.get('/train-details',       adminOnly, getSeatCarriageTrainDetails);

export default router;
