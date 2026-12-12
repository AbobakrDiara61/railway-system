import express from 'express'
import dotenv from 'dotenv'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import pool from './config/db.js'
import { globalLimiter, authLimiter } from './middlewares/rateLimiters.js'

// ── Route imports ─────────────────────────────────────────────
import trainRoutes    from './routes/train.route.js'
import routeRoutes    from './routes/route.route.js'
import journeyRoutes  from './routes/journey.route.js'
import carriageRoutes from './routes/carriage.route.js'
import seatRoutes     from './routes/seat.route.js'
import usersRoutes    from './routes/users.route.js';
import stationRoutes  from './routes/station.route.js';
import bookingRoutes  from './routes/booking.route.js';
import ticketRoutes   from './routes/ticket.route.js';
import authRoutes     from './routes/auth.route.js';
import aiRoutes       from './routes/ai.route.js';
import chatRoutes     from './routes/chat.route.js';

dotenv.config({ quiet: true });

const app = express();

// ── Security headers (S-01) ───────────────────────────────────
app.use(helmet());

// ── CORS (S-01) ───────────────────────────────────────────────
// Reads from CORS_ORIGIN env var. It runs before the rate limiters so that a
// 429 also carries the CORS headers and the browser can read its message.
app.use(cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    credentials: true,
}));

app.use(globalLimiter);
app.use(express.json());
app.use(cookieParser());

// ── Health check ──────────────────────────────────────────────
app.get('/api/health', async (req, res) => {
    try {
        await pool.query('SELECT 1');
        res.status(200).json({ status: 'OK', database: 'connected' });
    } catch (err) {
        res.status(503).json({ status: 'ERROR', database: 'disconnected' });
    }
});

// ── Routes ────────────────────────────────────────────────────
app.use('/api/auth',      authLimiter, authRoutes);  // stricter limit on auth
app.use('/api/trains',    trainRoutes);
app.use('/api/routes',    routeRoutes);
app.use('/api/journeys',  journeyRoutes);
app.use('/api/carriages', carriageRoutes);
app.use('/api/seats',     seatRoutes);
app.use('/api/users',     usersRoutes);
app.use('/api/stations',  stationRoutes);
app.use('/api/bookings',  bookingRoutes);
app.use('/api/tickets',   ticketRoutes);
app.use('/api/ai',        aiRoutes);
app.use('/api/chat',      chatRoutes);

// ── 404 handler ───────────────────────────────────────────────
app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Route not found' });
});

// ── Global error handler (S-06) ───────────────────────────────
// Do NOT leak internal error details to the client in production
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    const isDev = process.env.NODE_ENV !== 'production';
    res.status(err.statusCode || 500).json({
        success: false,
        message: isDev ? (err.message || 'Internal server error') : 'Internal server error',
    });
});

// ── Start ─────────────────────────────────────────────────────
// Fixed S-01: was defaulting to port 5000; backend must run on PORT (default 4000)
const PORT = process.env.PORT || 4000;
const server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
// Without this, a second dev session prints "Server running on port 4000" and then
// sits there without serving anything (the listen callback fires before the
// EADDRINUSE error arrives). Say why it is stopping instead.
server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`Port ${PORT} is already in use — another backend is probably running. Stop it first, or set PORT to a free port.`);
        process.exit(1);
    }
    console.error('Server failed to start:', err.code ?? err.message);
    process.exit(1);
});