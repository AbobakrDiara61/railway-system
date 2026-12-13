import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import pool from './config/db.js';
import { globalLimiter } from './middlewares/rateLimiters.js';
import { notFoundHandler, errorHandler } from './middlewares/errorHandler.js';

import authRoutes     from './routes/auth.route.js';
import trainRoutes    from './routes/train.route.js';
import routeRoutes    from './routes/route.route.js';
import journeyRoutes  from './routes/journey.route.js';
import carriageRoutes from './routes/carriage.route.js';
import seatRoutes     from './routes/seat.route.js';
import usersRoutes    from './routes/users.route.js';
import stationRoutes  from './routes/station.route.js';
import bookingRoutes  from './routes/booking.route.js';
import ticketRoutes   from './routes/ticket.route.js';
import aiRoutes       from './routes/ai.route.js';
import chatRoutes     from './routes/chat.route.js';
import { startJourneyLifecycle } from './services/journeyLifecycle.service.js';

dotenv.config({ quiet: true });

// Without a real signing secret anyone could forge tokens: refuse to start, and warn on the demo default.
const JWT_SECRET = process.env.JWT_ACCESS_SECRET;
if (!JWT_SECRET) throw new Error('JWT_ACCESS_SECRET is not set');
if (JWT_SECRET === 'change-me-in-production' || JWT_SECRET.length < 32)
    console.warn('WARNING: JWT_ACCESS_SECRET is weak or the demo default; set JWT_SECRET in .env before deploying.');

const app = express();

// Behind the nginx proxy (Docker): use X-Forwarded-For so rate limits are per client, not per proxy.
app.set('trust proxy', 1);

app.use(helmet());
app.use(cors({
    origin: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map(o => o.trim()),
    credentials: true,
}));
app.use(globalLimiter);
app.use(express.json());
app.use(cookieParser());

app.get(['/health', '/api/health'], async (req, res) => {
    try {
        await pool.query('SELECT 1');
        res.json({ success: true, message: 'Rail Egypt backend is running', data: { database: 'connected' } });
    } catch {
        res.status(503).json({ success: false, message: 'Database unavailable' });
    }
});

app.use('/api/auth',      authRoutes);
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

app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 4000;
const server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    startJourneyLifecycle(); // arrived journeys become 'completed' (every 5 minutes)
});
// A second dev session would otherwise print "Server running" and serve nothing.
server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE'
        ? `Port ${PORT} is already in use: stop the other backend or set PORT to a free port.`
        : `Server failed to start: ${err.code ?? err.message}`);
    process.exit(1);
});
