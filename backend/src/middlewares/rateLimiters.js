import { rateLimit } from 'express-rate-limit';

const limiter = (windowMs, max, message, options = {}) => rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message },
    ...options,
});

const FIFTEEN_MINUTES = 15 * 60 * 1000;

// Per client IP (see `trust proxy` in index.js). An admin dashboard alone makes
// ~8 requests per load, so the general budget must allow normal browsing.
export const globalLimiter       = limiter(FIFTEEN_MINUTES, Number(process.env.GLOBAL_RATE_LIMIT_MAX) || 1000,
    'Too many requests, please try again later.',
    // The assistant has its own budget, so a conversation cannot use up the global one.
    { skip: (req) => req.path === '/api/chat' });
export const routePlannerLimiter = limiter(FIFTEEN_MINUTES, 600,  'Too many route planner requests, please slow down.');
// Brute-forceable endpoints (login, register, OTP, password reset).
// AUTH_RATE_LIMIT_MAX exists only so the system-coverage run can send every suite to one server.
export const authLimiter         = limiter(60 * 60 * 1000, Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
    'Too many attempts, please try again in an hour.');
// Change password: 10 guesses of the current password per 15 minutes per signed-in user, so a
// stolen session cannot be used to brute-force the password (DEF-29). Runs after `protect`.
export const passwordChangeLimiter = limiter(FIFTEEN_MINUTES, 10, 'Too many attempts, please try again later.', {
    keyGenerator: (req) => `user:${req.user?.user_id}`,
    validate: { keyGeneratorIpFallback: false },
});
// Journey assistant: 30 messages a minute per signed-in user (runs after `protect`).
export const chatLimiter         = limiter(60 * 1000, 30, 'Too many messages, please wait a minute.', {
    keyGenerator: (req) => `${req.ip}|${req.user?.user_id ?? 'anonymous'}`,
    validate: { keyGeneratorIpFallback: false }, // the key is IP + user, not a bare IP
});
