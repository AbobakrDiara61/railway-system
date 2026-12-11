import { rateLimit } from 'express-rate-limit';

export const ROUTE_PLANNER_PATHS = new Set([
    '/api/routes/recommend',
    '/api/routes/delay-heatmap',
    '/api/ai/status',
    '/api/ai/model-info',
]);

// Global limiter: 100 requests / 15 min per IP for all existing endpoints
export const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => ROUTE_PLANNER_PATHS.has(req.path),
    message: { success: false, message: 'Too many requests, please try again later.' },
});

// Dedicated higher limiter (600 req / 15 min) ONLY for the Route Planner & AI endpoints
export const routePlannerLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many route planner requests, please slow down.' },
});

// Auth routes: stricter — 10 attempts per hour
export const authLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many auth attempts, please try again in an hour.' },
});
