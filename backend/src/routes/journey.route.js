import express from 'express';
import { idParam } from '../middlewares/idParam.js';
import {
    searchJourneysHandler,
    getAllJourneys,
    getJourneysReports,
    getJourneysCountPerTrain,
    getJourneyById,
    getJourneySeats,
    createJourneyHandler,
    updateJourneyHandler,
    deleteJourneyHandler,
} from '../controllers/journey.controller.js';
import { protect } from '../middlewares/authMiddleware.js';
import { adminOnly, superAdminOnly } from '../middlewares/roleMiddleware.js';

const router = express.Router();
router.param('id', idParam);

// FR-20: guests cannot search or view seats — every journey route needs a login.
router.use(protect);

router.get('/search',    searchJourneysHandler);
router.get('/',          getAllJourneys);
router.get('/count',     adminOnly, getJourneysCountPerTrain);
router.get('/reports',   adminOnly, getJourneysReports);
router.get('/:id/seats', getJourneySeats);
router.get('/:id',       getJourneyById);
router.post('/',         adminOnly, createJourneyHandler);
router.put('/:id',       superAdminOnly, updateJourneyHandler);
router.delete('/:id',    superAdminOnly, deleteJourneyHandler);

export default router;
