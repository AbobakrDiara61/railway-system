import { rateLimit } from 'express-rate-limit';

const limiter = (windowMs, max, message) => rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message },
});

const FIFTEEN_MINUTES = 15 * 60 * 1000;

// Per client IP (see `trust proxy` in index.js). An admin dashboard alone makes
// ~8 requests per load, so the general budget must allow normal browsing.
export const globalLimiter       = limiter(FIFTEEN_MINUTES, 1000, 'Too many requests, please try again later.');
export const routePlannerLimiter = limiter(FIFTEEN_MINUTES, 600,  'Too many route planner requests, please slow down.');
// Brute-forceable endpoints (login, register, OTP, password reset).
export const authLimiter         = limiter(60 * 60 * 1000, 20, 'Too many attempts, please try again in an hour.');
