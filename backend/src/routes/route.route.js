import { idParam } from '../middlewares/idParam.js';
import { Router } from 'express';
import {
    getAllRoutes,
    getRoutesWithStations,
    getRouteById,
    createRouteHandler,
    updateRouteHandler,
    deleteRouteHandler,
} from '../controllers/route.controller.js';
import { recommendRoutesHandler, getDelayHeatmapHandler } from '../controllers/routePlanner.controller.js';
import { protect } from '../middlewares/authMiddleware.js';
import { adminOnly } from '../middlewares/roleMiddleware.js';
import { routePlannerLimiter } from '../middlewares/rateLimiters.js';

const router = Router();
router.param('id', idParam);

router.use(protect);

// Smart Route Planner (static paths before /:id)
router.get('/recommend',     routePlannerLimiter, recommendRoutesHandler);
router.get('/delay-heatmap', routePlannerLimiter, getDelayHeatmapHandler);

router.get('/',        getAllRoutes);
router.get('/details', getRoutesWithStations);
router.get('/:id',     getRouteById);
router.post('/',       adminOnly, createRouteHandler);   // FR-16: Admin
router.put('/:id',     adminOnly, updateRouteHandler);     // FR-16: Admin
router.delete('/:id',  adminOnly, deleteRouteHandler);

export default router;
