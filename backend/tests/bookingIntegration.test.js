import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import pool from '../src/config/db.js';
import {
    createBookingWithTickets,
    cancelBooking,
    retrieveBooking,
    retrieveBookingHistoryForUser,
    retrieveUserBookingById,
} from '../src/queries/booking.repository.js';
import { addTicketToBooking, cancelTicket } from '../src/queries/ticket.repository.js';
import { retrieveScheduledTrainJourneys } from '../src/queries/train.repository.js';

// These tests write real rows, but only inside a transaction that is always
// rolled back, so the database is left exactly as it was.

const insert = async (conn, sql, params) => (await conn.query(sql, params))[0].insertId;

const at = (dayOffset, hour) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hour, 0, 0, 0);
    return d;
};

let db;
try {
    const conn = await pool.getConnection();
    db = conn;
} catch {
    db = null;
}

const skip = db ? false : 'database not reachable (see backend/.env)';

async function withFixture(fn) {
    const conn = db;
    const tag = `it${Date.now().toString(36)}`;
    try {
        await conn.beginTransaction();

        const user = async (name) =>
            insert(
                conn,
                `INSERT INTO users (first_name, last_name, email, password_hash, role, is_verified)
                 VALUES (?, 'Test', ?, 'not-a-real-hash', 'passenger', TRUE)`,
                [name, `${name}.${tag}@example.test`]
            );
        const alice = await user('alice');
        const bob = await user('bob');

        const train = async (n) =>
            insert(
                conn,
                `INSERT INTO train (train_number, type, driver_name, status) VALUES (?, 'express', 'Test', 'active')`,
                [`IT-${tag}-${n}`]
            );
        const trainA = await train('a');
        const trainB = await train('b');

        const carriage = async (trainId) =>
            insert(conn, `INSERT INTO carriage (train_id, carriage_number, capacity, class) VALUES (?, 'C1', 20, 'economy')`, [trainId]);
        const carriageA = await carriage(trainA);
        const carriageB = await carriage(trainB);

        const seat = async (carriageId, number) =>
            insert(conn, `INSERT INTO seat (carriage_id, seat_number, seat_type) VALUES (?, ?, 'window')`, [carriageId, number]);
        const seat1 = await seat(carriageA, '1A');
        const seat2 = await seat(carriageA, '1B');
        const seatOtherTrain = await seat(carriageB, '1A');

        const [[firstStation]] = await conn.query('SELECT station_id FROM station ORDER BY station_id LIMIT 1');
        const originStation = firstStation
            ? firstStation.station_id
            : await insert(conn, `INSERT INTO station (station_name, city, state) VALUES (?, ?, 'Test')`, [`Origin ${tag}`, `Origin ${tag}`]);
        const destinationStation = await insert(
            conn,
            `INSERT INTO station (station_name, city, state) VALUES (?, ?, 'Test')`,
            [`Destination ${tag}`, `Destination ${tag}`]
        );
        // 100 km at the economy rate (EGP 0.50/km) = EGP 50.00 per seat
        const routeId = await insert(
            conn,
            `INSERT INTO route (route_name, origin_station_id, destination_station_id, distance_km) VALUES (?, ?, ?, 100)`,
            [`IT route ${tag}`, originStation, destinationStation]
        );

        const journey = async (departure, arrival, status) =>
            insert(
                conn,
                `INSERT INTO journey_instance (train_id, route_id, departure_date_time, arrival_date_time, status)
                 VALUES (?, ?, ?, ?, ?)`,
                [trainA, routeId, departure, arrival, status]
            );
        const fx = {
            conn,
            alice,
            bob,
            seat1,
            seat2,
            seatOtherTrain,
            journeyFuture: await journey(at(1, 8), at(1, 10), 'scheduled'),
            journeyPast: await journey(at(-1, 8), at(-1, 10), 'scheduled'),
            journeyCancelled: await journey(at(1, 12), at(1, 14), 'cancelled'),
        };

        await fn(fx);
    } finally {
        await conn.rollback();
    }
}

const rejects = (promise, code, statusCode) =>
    assert.rejects(promise, (err) => err.code === code && err.statusCode === statusCode);

const ticketsOf = async (conn, journeyId) =>
    (await conn.query('SELECT seat_id, status, price_paid FROM ticket WHERE journey_id = ? ORDER BY ticket_id', [journeyId]))[0];

after(async () => {
    if (db) db.release();
    await pool.end();
});

test('a booking stores the server-computed fare and one ticket per seat', { skip }, async () => {
    await withFixture(async ({ conn, alice, seat1, seat2, journeyFuture }) => {
        const bookingId = await createBookingWithTickets(
            {
                user_id: alice,
                journey_id: journeyFuture,
                seats: [
                    { seat_id: seat1, passenger_name: 'Nour Hassan', passenger_national_id: '29900000000001' },
                    { seat_id: seat2, passenger_name: 'Omar Farouk', passenger_national_id: '29900000000002' },
                ],
                payment_method: 'wallet',
                payment_transaction_id: 'TXN-TEST-1',
            },
            conn
        );

        const booking = (await retrieveBooking(bookingId, conn))[0];
        assert.equal(Number(booking.total_amount), 100);
        assert.equal(booking.payment_status, 'pending');
        assert.equal(booking.status, 'pending');

        const tickets = await ticketsOf(conn, journeyFuture);
        assert.deepEqual(
            tickets.map((t) => [t.seat_id, t.status, Number(t.price_paid)]),
            [[seat1, 'valid', 50], [seat2, 'valid', 50]]
        );
    });
});

test('a seat cannot be sold twice on the same journey', { skip }, async () => {
    await withFixture(async ({ conn, alice, bob, seat1, journeyFuture }) => {
        const seat = [{ seat_id: seat1, passenger_name: 'A', passenger_national_id: '1' }];
        await createBookingWithTickets({ user_id: alice, journey_id: journeyFuture, seats: seat, payment_method: 'cash', payment_transaction_id: 'T1' }, conn);

        await rejects(
            createBookingWithTickets({ user_id: bob, journey_id: journeyFuture, seats: seat, payment_method: 'cash', payment_transaction_id: 'T2' }, conn),
            'SEAT_ALREADY_BOOKED',
            409
        );
        const [[bobCount]] = await conn.query('SELECT COUNT(*) AS c FROM booking WHERE user_id = ?', [bob]);
        assert.equal(bobCount.c, 0, 'a refused booking must not leave a booking row behind');
    });
});

test('a cancelled seat can be booked again and both passengers keep their history', { skip }, async () => {
    await withFixture(async ({ conn, alice, bob, seat1, journeyFuture }) => {
        const [[column]] = await conn.query(
            `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ticket' AND COLUMN_NAME = 'active_seat_key'`
        );
        assert.equal(column.c, 1, 'migration 005 (migrations/005_keep_cancelled_tickets.sql) is not applied');

        const first = await createBookingWithTickets(
            { user_id: alice, journey_id: journeyFuture, seats: [{ seat_id: seat1, passenger_name: 'Alice', passenger_national_id: '1' }], payment_method: 'cash', payment_transaction_id: 'T1' },
            conn
        );
        await cancelBooking(first, conn);

        const second = await createBookingWithTickets(
            { user_id: bob, journey_id: journeyFuture, seats: [{ seat_id: seat1, passenger_name: 'Bob', passenger_national_id: '2' }], payment_method: 'cash', payment_transaction_id: 'T2' },
            conn
        );

        // Two ticket rows for the same seat: the cancelled one and the new one
        const tickets = await ticketsOf(conn, journeyFuture);
        assert.deepEqual(tickets.map((t) => t.status), ['cancelled', 'valid']);

        // Alice still sees her cancelled trip
        const aliceHistory = await retrieveBookingHistoryForUser(alice, conn);
        assert.equal(aliceHistory.length, 1);
        assert.equal(aliceHistory[0].booking_id, first);
        assert.equal(aliceHistory[0].booking_status, 'cancelled');
        assert.equal(Number(aliceHistory[0].tickets), 1, 'the cancelled ticket is still counted as history');
        assert.equal(Number(aliceHistory[0].valid_tickets), 0);
        assert.equal(aliceHistory[0].seats, null);
        assert.equal((await retrieveUserBookingById(alice, first, conn)).length, 1);

        // Bob sees his, with the seat
        const bobHistory = await retrieveBookingHistoryForUser(bob, conn);
        assert.equal(bobHistory.length, 1);
        assert.equal(bobHistory[0].booking_id, second);
        assert.equal(bobHistory[0].booking_status, 'pending');
        assert.equal(Number(bobHistory[0].tickets), 1);
        assert.equal(Number(bobHistory[0].valid_tickets), 1);
        assert.equal(bobHistory[0].seats, '1A');

        // And Bob cannot read Alice's booking
        assert.equal((await retrieveUserBookingById(bob, first, conn)).length, 0);
    });
});

test('a journey that has left, is cancelled or is unknown cannot be booked', { skip }, async () => {
    await withFixture(async ({ conn, alice, seat1, journeyPast, journeyCancelled }) => {
        const base = { user_id: alice, seats: [{ seat_id: seat1, passenger_name: 'A', passenger_national_id: '1' }], payment_method: 'cash', payment_transaction_id: 'T' };
        await rejects(createBookingWithTickets({ ...base, journey_id: journeyPast }, conn), 'JOURNEY_DEPARTED', 409);
        await rejects(createBookingWithTickets({ ...base, journey_id: journeyCancelled }, conn), 'JOURNEY_NOT_BOOKABLE', 409);
        await rejects(createBookingWithTickets({ ...base, journey_id: 999999999 }, conn), undefined, 404);
        // A refused booking must not leave a booking row behind for this passenger
        // (the table itself may hold other passengers' bookings)
        const [[count]] = await conn.query('SELECT COUNT(*) AS c FROM booking WHERE user_id = ?', [alice]);
        assert.equal(Number(count.c), 0);
    });
});

test('the journey list offers only scheduled trips that have not left yet', { skip }, async () => {
    await withFixture(async ({ conn, journeyFuture, journeyPast, journeyCancelled }) => {
        // journeyPast is still 'scheduled' in the table although it left yesterday
        const offered = await retrieveScheduledTrainJourneys(conn);
        const ids = offered.map((row) => row.journey_id);
        assert.ok(ids.includes(journeyFuture), 'the trip to come is offered');
        assert.ok(!ids.includes(journeyPast), 'a trip that has left is not offered');
        assert.ok(!ids.includes(journeyCancelled), 'a cancelled trip is not offered');
    });
});

test('a seat that is not on the journey\'s train is refused', { skip }, async () => {
    await withFixture(async ({ conn, alice, seatOtherTrain, journeyFuture }) => {
        await rejects(
            createBookingWithTickets(
                { user_id: alice, journey_id: journeyFuture, seats: [{ seat_id: seatOtherTrain, passenger_name: 'A', passenger_national_id: '1' }], payment_method: 'cash', payment_transaction_id: 'T' },
                conn
            ),
            'SEAT_NOT_ON_TRAIN',
            400
        );
    });
});

test('adding a ticket uses the server price and keeps the booking total right', { skip }, async () => {
    await withFixture(async ({ conn, alice, bob, seat1, seat2, journeyFuture }) => {
        const bookingId = await createBookingWithTickets(
            { user_id: alice, journey_id: journeyFuture, seats: [{ seat_id: seat1, passenger_name: 'A', passenger_national_id: '1' }], payment_method: 'cash', payment_transaction_id: 'T' },
            conn
        );
        const details = { booking_id: bookingId, journey_id: journeyFuture, passenger_name: 'Guest', passenger_national_id: '9' };

        const ticketId = await addTicketToBooking({ ...details, seat_id: seat2 }, conn);
        const [[ticket]] = await conn.query('SELECT price_paid, status FROM ticket WHERE ticket_id = ?', [ticketId]);
        assert.equal(Number(ticket.price_paid), 50);
        assert.equal(ticket.status, 'valid');
        assert.equal(Number((await retrieveBooking(bookingId, conn))[0].total_amount), 100);

        await rejects(addTicketToBooking({ ...details, seat_id: seat1 }, conn), 'SEAT_ALREADY_BOOKED', 409);

        await cancelBooking(bookingId, conn);
        await rejects(addTicketToBooking({ ...details, seat_id: seat2 }, conn), 'BOOKING_CANCELLED', 409);
    });
});

test('cancelling one ticket lowers the total, and the last one cancels the booking', { skip }, async () => {
    await withFixture(async ({ conn, alice, seat1, seat2, journeyFuture }) => {
        const bookingId = await createBookingWithTickets(
            {
                user_id: alice,
                journey_id: journeyFuture,
                seats: [
                    { seat_id: seat1, passenger_name: 'A', passenger_national_id: '1' },
                    { seat_id: seat2, passenger_name: 'B', passenger_national_id: '2' },
                ],
                payment_method: 'cash',
                payment_transaction_id: 'T',
            },
            conn
        );
        const [firstTicket] = (await conn.query('SELECT ticket_id FROM ticket WHERE booking_id = ? ORDER BY ticket_id', [bookingId]))[0];
        const [secondTicket] = (await conn.query('SELECT ticket_id FROM ticket WHERE booking_id = ? ORDER BY ticket_id DESC', [bookingId]))[0];

        assert.equal(await cancelTicket(firstTicket.ticket_id, conn), 1);
        let booking = (await retrieveBooking(bookingId, conn))[0];
        assert.equal(Number(booking.total_amount), 50);
        assert.equal(booking.status, 'pending');

        assert.equal(await cancelTicket(secondTicket.ticket_id, conn), 1);
        booking = (await retrieveBooking(bookingId, conn))[0];
        assert.equal(Number(booking.total_amount), 0);
        assert.equal(booking.status, 'cancelled');
        assert.equal(booking.payment_status, 'cancelled');

        // The two cancelled tickets stay on the booking as its history
        const [[remaining]] = await conn.query('SELECT COUNT(*) AS c FROM ticket WHERE booking_id = ?', [bookingId]);
        assert.equal(remaining.c, 2);
        await rejects(cancelTicket(secondTicket.ticket_id, conn), 'TICKET_ALREADY_CANCELLED', 400);
    });
});
