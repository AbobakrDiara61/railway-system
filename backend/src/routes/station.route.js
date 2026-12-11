import express from 'express'
import {
    createStationHandler,
    updateStationHandler,
    deleteStationnHandler,  // typo is in the controller export; kept to match
    getStationById,
    getAllStations,
    getReport
} from '../controllers/station.controller.js'
import { protect } from '../middlewares/authMiddleware.js'
import { adminOnly } from '../middlewares/roleMiddleware.js'

const router = express.Router();

// Fixed P-01: static routes must come BEFORE /:id
// otherwise Express matches "report" as an id param
router.post('/',        protect, adminOnly, createStationHandler);
router.put('/',         protect, adminOnly, updateStationHandler);
router.get('/report',   protect, adminOnly, getReport);          // ← must be before /:id
router.get('/',         protect, getAllStations);
router.get('/:id',      protect, getStationById);
router.delete('/:id',   protect, adminOnly, deleteStationnHandler);

export default router