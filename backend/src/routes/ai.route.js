import { Router } from 'express';
import { protect } from '../middlewares/authMiddleware.js';
import { routePlannerLimiter } from '../middlewares/rateLimiters.js';
import {
    getAiStatusHandler,
    getAiModelInfoHandler,
} from '../controllers/routePlanner.controller.js';

const router = Router();

// GET /api/ai/status — reports Python AI availability and fallback mode
router.get('/status', protect, routePlannerLimiter, getAiStatusHandler);

// GET /api/ai/model-info — passthrough for trained model metrics & feature importances
router.get('/model-info', protect, routePlannerLimiter, getAiModelInfoHandler);

export default router;
