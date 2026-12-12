import express from 'express'
import dotenv from 'dotenv'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import pool from './config/db.js'
import { globalLimiter } from './middlewares/rateLimiters.js'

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

dotenv.config({ quiet: true });

const app = express();

// ── Security headers (S-01) ───────────────────────────────────
app.use(helmet());

app.use(globalLimiter);
app.use(express.json());
app.use(cookieParser());

// ── CORS (S-01) ───────────────────────────────────────────────
// Fixed: was hardcoded; now reads from CORS_ORIGIN env var
app.use(cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    credentials: true,
}));

// ── Health check ──────────────────────────────────────────────
app.get('/api/health', async (req, res) => {
    try {
        await pool.query('SELECT 1');
        res.status(200).json({ status: 'OK', database: 'connected' });
    } catch (err) {
        res.status(503).json({ status: 'ERROR', database: 'disconnected' }); // sweep: don't leak DB error text
    }
});

// ── Routes ────────────────────────────────────────────────────
app.use('/api/auth',      authRoutes);  // authLimiter applied per-route in auth.route.js (login/register/OTP only)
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

// ── Health check (for Docker / uptime) ────────────────────────
app.get(['/health', '/api/health'], (req, res) => res.json({ success: true, message: "Rail Egypt backend is running" }));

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
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});