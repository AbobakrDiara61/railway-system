import express from 'express';
import { idParam } from '../middlewares/idParam.js';
import {
    getAllTrains,
    getTrainByStatus,
    getTrainByType,
    getTrainCounts,
    getTrainCapacity,
    createTrainHandler,
    updateTrainHandler,
    deleteTrainHandler,
} from '../controllers/train.controller.js';
import { protect } from '../middlewares/authMiddleware.js';
import { adminOnly, superAdminOnly } from '../middlewares/roleMiddleware.js';

const router = express.Router();
router.param('id', idParam);

// FR-13: Admin creates, reads, updates and filters; only Super Admin deletes.
router.use(protect, adminOnly);

router.get('/',               getAllTrains);
router.get('/counts',         getTrainCounts);
router.get('/capacity',       getTrainCapacity);
router.get('/type/:type',     getTrainByType);
router.get('/status/:status', getTrainByStatus);
router.post('/',              createTrainHandler);
router.put('/:id',            updateTrainHandler);
router.delete('/:id',         superAdminOnly, deleteTrainHandler);

export default router;
