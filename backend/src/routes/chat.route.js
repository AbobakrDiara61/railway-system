import { Router } from 'express';
import { chatHandler } from '../controllers/chatbot.controller.js';
import { protect } from '../middlewares/authMiddleware.js';
import { chatLimiter } from '../middlewares/rateLimiters.js';

const router = Router();

// POST /api/chat
// Signed-in users only; each user has its own request budget
router.post('/', protect, chatLimiter, chatHandler);

export default router;
