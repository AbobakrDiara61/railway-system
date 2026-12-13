import { idParam } from '../middlewares/idParam.js';
import { Router } from 'express';
import {
    getAllCarriages,
    getCarriagesByTrain,
    getCarriageById,
    getCarriageClassCounts,
    getTrainCapacity,
    createCarriageHandler,
    updateCarriageHandler,
    deleteCarriageHandler,
} from '../controllers/carriage.controller.js';
import { protect } from '../middlewares/authMiddleware.js';
import { adminOnly } from '../middlewares/roleMiddleware.js';

const router = Router();
router.param('id', idParam);
router.param('trainId', idParam);

// FR-14: Admin and Super Admin.
router.use(protect, adminOnly);

router.get('/',                        getAllCarriages);
router.get('/classes',                 getCarriageClassCounts);
router.get('/train/:trainId',          getCarriagesByTrain);
router.get('/train/:trainId/capacity', getTrainCapacity);
router.get('/:id',                     getCarriageById);
router.post('/',                       createCarriageHandler);
router.put('/:id',                     updateCarriageHandler);
router.delete('/:id',                  deleteCarriageHandler);

export default router;
