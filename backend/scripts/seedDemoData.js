/**
 * Demo accounts and their bookings and tickets. Development only.
 *
 * Run after seedRouteNetwork.js, which creates the journeys these bookings use:
 *   node scripts/seedDemoData.js            (or: npm run seed:demo from the repository root)
 *
 * - Creates three accounts in the reserved domain @demo.railegypt.test:
 *   two passengers and one administrator.
 * - Adds bookings that show every situation the system can be in: seats booked
 *   together, payment by wallet, a trip the operator cancelled after it was
 *   booked, a booking that was cancelled and whose seat another passenger then
 *   took, a sold-out journey, and past trips.
 * - Idempotent: every demo booking carries a transaction id of its own, so a
 *   second run adds nothing. It never touches records that are not demo records.
 * - Refuses to run when NODE_ENV is production.
 *
 * Password: set DEMO_PASSWORD in backend/.env or in the shell. Without it a
 * random password is generated and printed once, when an account is created.
 *
 * All of it is simulated demo data. See docs/data-guide.md.
 */

import dotenv from 'dotenv';
import path from 'path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env'), quiet: true });

import bcrypt from 'bcryptjs';
import pool from '../src/config/db.js';
import { pricePerSeat } from '../src/config/pricing.js';

if (process.env.NODE_ENV === 'production') {
    console.error('Demo accounts are for development only: NODE_ENV is "production", nothing was done.');
    process.exit(1);
}

// Reserved domain: every record with it is demo data (see removeDemoData.js)
export const DEMO_DOMAIN = 'demo.railegypt.test';

const DEMO_USERS = [
    {
        key: 'nour',
        first_name: 'Nour', last_name: 'Hassan',
        email: `nour.hassan@${DEMO_DOMAIN}`,
        role: 'passenger', national_id: '29901011234567', phone: '+20 100 111 2233', city: 'Cairo',
    },
    {
        key: 'omar',
        first_name: 'Omar', last_name: 'Farouk',
        email: `omar.farouk@${DEMO_DOMAIN}`,
        role: 'passenger', national_id: '29805061234581', phone: '+20 100 222 3344', city: 'Giza',
    },
    {
        key: 'admin',
        first_name: 'Demo', last_name: 'Admin',
        email: `admin@${DEMO_DOMAIN}`,
        role: 'admin',
    },
];

const pad2 = (n) => String(n).padStart(2, '0');
const toMySqlDateTime = (d) =>
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ` +
    `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
const dateKey = (d) => toMySqlDateTime(d).slice(0, 10);
const addDays = (d, days) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

/** A timetable trip: the journey of a route at a departure time on a date. */
async function findTrip(conn, { routeName, dep, date }) {
    const [rows] = await conn.query(
        `SELECT j.journey_id, j.departure_date_time, j.arrival_date_time, j.status, j.train_id, r.distance_km
         FROM journey_instance j
         JOIN route r ON r.route_id = j.route_id
         WHERE r.route_name = ?
           AND DATE(j.departure_date_time) = ?
           AND TIME(j.departure_date_time) = ?
         ORDER BY j.journey_id
         LIMIT 1`,
        [routeName, dateKey(date), `${dep}:00`]
    );
    return rows[0] ?? null;
}

/** Seats of the journey's train that no valid ticket holds, lowest numbers first. */
async function freeSeats(conn, journey, count) {
    const [rows] = await conn.query(
        `SELECT s.seat_id, s.seat_number
         FROM journey_instance j
         JOIN carriage c ON c.train_id = j.train_id
         JOIN seat s ON s.carriage_id = c.carriage_id
         WHERE j.journey_id = ?
           AND NOT EXISTS (
               SELECT 1 FROM ticket tk
               WHERE tk.seat_id = s.seat_id AND tk.journey_id = j.journey_id AND tk.status <> 'cancelled'
           )
         ORDER BY s.seat_number
         LIMIT ?`,
        [journey.journey_id, count]
    );
    return rows;
}

/**
 * One demo booking. `transactionId` identifies it, so the scenario runs once.
 * `cancelled` books and then cancels, which leaves a cancelled booking with its
 * cancelled ticket as history.
 */
async function book(conn, { user, journey, seats, method, transactionId, cancelled = false, past = false }) {
    const [[existing]] = await conn.query('SELECT booking_id FROM booking WHERE payment_transaction_id = ? LIMIT 1', [transactionId]);
    if (existing) return false;

    const pricePerSeatBooked = pricePerSeat(Number(journey.distance_km) || 0, 'economy');
    // A past trip was paid for and travelled; an upcoming one is saved with payment pending,
    // which is how the application records its simulated payment
    const paymentStatus = cancelled ? 'cancelled' : past ? 'paid' : 'pending';
    const status = cancelled ? 'cancelled' : past ? 'completed' : 'pending';
    const bookingDate = past ? toMySqlDateTime(addDays(new Date(journey.departure_date_time), -3)) : toMySqlDateTime(new Date());

    const [created] = await conn.query(
        `INSERT INTO booking (user_id, booking_date, total_amount, payment_status, payment_method, payment_transaction_id, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [user.user_id, bookingDate, pricePerSeatBooked * seats.length, paymentStatus, method, transactionId, status]
    );
    for (const seat of seats) {
        await conn.query(
            `INSERT INTO ticket (booking_id, journey_id, seat_id, passenger_name, passenger_national_id, price_paid, status)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [created.insertId, journey.journey_id, seat.seat_id, `${user.first_name} ${user.last_name}`, user.national_id, pricePerSeatBooked, cancelled ? 'cancelled' : 'valid']
        );
    }
    return true;
}

async function ensureDemoUsers(conn, password) {
    const users = {};
    let created = 0;
    for (const u of DEMO_USERS) {
        const [rows] = await conn.query('SELECT user_id, password_hash FROM users WHERE email = ? LIMIT 1', [u.email]);
        const hash = await bcrypt.hash(password, 10);
        if (rows.length === 0) {
            const [res] = await conn.query(
                `INSERT INTO users (first_name, last_name, email, password_hash, role, is_verified, national_id, phone, city)
                 VALUES (?, ?, ?, ?, ?, TRUE, ?, ?, ?)`,
                [u.first_name, u.last_name, u.email, hash, u.role, u.national_id ?? null, u.phone ?? null, u.city ?? null]
            );
            users[u.key] = { ...u, user_id: res.insertId };
            created++;
        } else {
            // With DEMO_PASSWORD set, the accounts always get that password, so a
            // forgotten one can simply be replaced by running the seed again
            if (!(await bcrypt.compare(password, rows[0].password_hash))) {
                await conn.query('UPDATE users SET password_hash = ? WHERE user_id = ?', [hash, rows[0].user_id]);
            }
            users[u.key] = { ...u, user_id: rows[0].user_id };
        }
    }
    return { users, created };
}

(async () => {
    // A password from the environment, or one made up here and shown once
    const chosenPassword = process.env.DEMO_PASSWORD;
    const password = chosenPassword || crypto.randomBytes(12).toString('base64url');

    const daysAhead = (() => {
        const i = process.argv.indexOf('--days-ahead');
        const value = i === -1 ? Number(process.argv.find((a) => a.startsWith('--days-ahead='))?.split('=')[1]) : Number(process.argv[i + 1]);
        return Number.isInteger(value) && value > 0 ? value : 7;
    })();

    const conn = await pool.getConnection();
    const added = { trips: 0, operatorCancelled: 0, cancelledAndRebooked: 0, soldOut: 0, past: 0 };
    try {
        await conn.beginTransaction();

        const { users, created } = await ensureDemoUsers(conn, password);
        const nour = users.nour;
        const omar = users.omar;

        // ── Past trips: paid and travelled, on completed journeys ──
        const pastTrips = [
            { user: nour, routeName: 'Cairo - Alexandria', seats: 1, method: 'credit_card' },
            { user: nour, routeName: 'Cairo - Luxor', seats: 2, method: 'wallet' },
            { user: omar, routeName: 'Cairo - Tanta', seats: 1, method: 'cash', cancelled: true },
        ];
        for (const [i, trip] of pastTrips.entries()) {
            const [[journey]] = await conn.query(
                `SELECT j.journey_id, j.departure_date_time, r.distance_km
                 FROM journey_instance j JOIN route r ON r.route_id = j.route_id
                 WHERE r.route_name = ? AND j.status = 'completed' AND j.arrival_date_time < NOW()
                 ORDER BY j.departure_date_time DESC LIMIT 1`,
                [trip.routeName]
            );
            if (!journey) continue;
            const seats = await freeSeats(conn, journey, trip.seats);
            if (await book(conn, { ...trip, journey, seats, transactionId: `DEMO-P${i + 1}`, past: true })) added.past++;
        }

        // ── Trips to come, for every day of the seeded window ──
        const today = new Date();
        const soon = new Date(Date.now() + 2 * 60 * 60 * 1000); // never book a trip that leaves in under two hours
        for (let offset = 1; offset <= daysAhead; offset++) {
            const date = addDays(today, offset);

            // Two seats booked together, payment by card
            const luxor = await findTrip(conn, { routeName: 'Cairo - Luxor', dep: '08:00', date });
            if (luxor && new Date(luxor.departure_date_time) > soon) {
                const seats = await freeSeats(conn, luxor, 2);
                if (seats.length === 2 && (await book(conn, { user: nour, journey: luxor, seats, method: 'credit_card', transactionId: `DEMO-TWO-SEATS-${luxor.journey_id}` }))) added.trips++;
            }

            // One seat, payment by wallet
            const alexandria = await findTrip(conn, { routeName: 'Cairo - Alexandria', dep: '08:00', date });
            if (alexandria && new Date(alexandria.departure_date_time) > soon) {
                const seats = await freeSeats(conn, alexandria, 1);
                if (seats.length === 1 && (await book(conn, { user: omar, journey: alexandria, seats, method: 'wallet', transactionId: `DEMO-WALLET-${alexandria.journey_id}` }))) added.trips++;
            }

            // The operator cancelled this trip (see the seed's weekday rules) after it was booked
            const cancelledTrip = await findTrip(conn, { routeName: 'Cairo - Alexandria', dep: '13:00', date });
            if (cancelledTrip && cancelledTrip.status === 'cancelled') {
                const seats = await freeSeats(conn, cancelledTrip, 1);
                if (seats.length === 1 && (await book(conn, { user: omar, journey: cancelledTrip, seats, method: 'credit_card', transactionId: `DEMO-OPERATOR-CANCELLED-${cancelledTrip.journey_id}` }))) added.operatorCancelled++;
            }

            // Nour cancelled seat 4A on the direct Cairo -> Aswan train; Omar then took the same seat
            const aswan = await findTrip(conn, { routeName: 'Cairo - Aswan', dep: '07:00', date });
            if (aswan && new Date(aswan.departure_date_time) > soon) {
                const [seat4A] = await conn.query(
                    `SELECT s.seat_id, s.seat_number FROM journey_instance j
                     JOIN carriage c ON c.train_id = j.train_id JOIN seat s ON s.carriage_id = c.carriage_id
                     WHERE j.journey_id = ? AND s.seat_number = '4A'`,
                    [aswan.journey_id]
                );
                if (seat4A.length === 1) {
                    if (await book(conn, { user: nour, journey: aswan, seats: seat4A, method: 'credit_card', transactionId: `DEMO-CANCELLED-${aswan.journey_id}`, cancelled: true })) added.cancelledAndRebooked++;
                    if (await book(conn, { user: omar, journey: aswan, seats: seat4A, method: 'wallet', transactionId: `DEMO-REBOOKED-${aswan.journey_id}` })) added.cancelledAndRebooked++;
                }
            }

            // On Wednesdays the 07:30 Cairo -> Giza shuttle is sold out: one booking holds every seat
            if (date.getDay() === 3) {
                const giza = await findTrip(conn, { routeName: 'Cairo - Giza', dep: '07:30', date });
                if (giza && new Date(giza.departure_date_time) > soon) {
                    const seats = await freeSeats(conn, giza, 20);
                    if (seats.length === 20 && (await book(conn, { user: omar, journey: giza, seats, method: 'cash', transactionId: `DEMO-SOLD-OUT-${giza.journey_id}` }))) added.soldOut++;
                }
            }
        }

        await conn.commit();

        console.log('\n=== DEMO ACCOUNTS AND BOOKINGS (simulated demo data) ===');
        for (const u of DEMO_USERS) console.log(`  ${u.role.padEnd(10)} ${u.email}`);
        if (created > 0 && !chosenPassword) console.log(`\n  Generated password (shown once): ${password}`);
        else if (created > 0) console.log('\n  Password: the value of DEMO_PASSWORD.');
        else if (chosenPassword) console.log('\n  The accounts already existed; DEMO_PASSWORD was applied to them.');
        else console.log('\n  The accounts already existed; their password is unchanged (set DEMO_PASSWORD to choose one).');
        console.log(
            `\n  Bookings added: ${added.trips} trips to come, ${added.operatorCancelled} on an operator-cancelled journey, ` +
            `${added.cancelledAndRebooked} cancelled-and-rebooked, ${added.soldOut} sold-out journey, ${added.past} past trips.`
        );
        process.exit(0);
    } catch (err) {
        await conn.rollback();
        console.error('Demo data seed failed:', err);
        process.exit(1);
    } finally {
        conn.release();
    }
})();
