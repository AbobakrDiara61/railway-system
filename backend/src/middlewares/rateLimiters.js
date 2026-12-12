import { rateLimit } from 'express-rate-limit';

export const ROUTE_PLANNER_PATHS = new Set([
    '/api/routes/recommend',
    '/api/routes/delay-heatmap',
    '/api/ai/status',
    '/api/ai/model-info',
]);

// The assistant has its own budget, so a conversation cannot use up the global one
export const CHAT_PATHS = new Set(['/api/chat']);

// Shared limiter for every endpoint that has no limiter of its own.
// The limit is per IP address, so it must leave room for normal use of the app: one
// page asks for several requests, and React's development mode sends each of them
// twice. With 100 per 15 minutes an ordinary browsing session ran out and the next
// request (for example a registration) was refused. Sign-in, registration and the
// other auth changes keep their own strict limit, the planner and the assistant
// have theirs. Override with GLOBAL_RATE_LIMIT_MAX.
export const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.GLOBAL_RATE_LIMIT_MAX) || 600,
    standardHeaders: true,
    legacyHeaders: false,
    // Reading the session is harmless and happens on every page load, so it must not
    // use up the budget; /api/auth has its own limiter for the requests that change something
    skip: (req) =>
        ROUTE_PLANNER_PATHS.has(req.path) ||
        CHAT_PATHS.has(req.path) ||
        (req.method === 'GET' && req.path.startsWith('/api/auth/')),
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

// Auth routes: stricter — 10 attempts per hour.
// GET requests (session check, own profile) are not attempts: the frontend sends them on
// page loads, so counting them signed users out. The global limiter still covers them.
export const authLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.method === 'GET',
    message: { success: false, message: 'Too many auth attempts, please try again in an hour.' },
});

// Assistant: 30 messages a minute, counted per signed-in user (it runs after protect).
export const chatLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `${req.ip}|${req.user?.user_id ?? 'anonymous'}`,
    // The key is "IP address + user", not a bare IP address, so that check does not apply
    validate: { keyGeneratorIpFallback: false },
    message: { success: false, message: 'Too many messages, please wait a minute.' },
});
