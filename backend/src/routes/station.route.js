import express from 'express';
import { idParam } from '../middlewares/idParam.js';
import {
    createStationHandler,
    updateStationHandler,
    deleteStationHandler,
    getStationById,
    getAllStations,
    getReport,
} from '../controllers/station.controller.js';
import { protect } from '../middlewares/authMiddleware.js';
import { adminOnly } from '../middlewares/roleMiddleware.js';

const router = express.Router();
router.param('id', idParam);

// Station names are public: the guest home page uses them for the search form.
router.get('/',       getAllStations);
router.get('/report', protect, adminOnly, getReport);
router.get('/:id',    getStationById);
router.post('/',      protect, adminOnly, createStationHandler);
router.put('/:id',    protect, adminOnly, updateStationHandler);
router.delete('/:id', protect, adminOnly, deleteStationHandler);

export default router;
