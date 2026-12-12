import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import pool from '../src/config/db.js';
import { sanitizeUser } from '../src/queries/users.repository.js';
import { normalizeSeats, createBookingHandler } from '../src/controllers/booking.controller.js';
import { clipText, toPositiveInt } from '../src/utils/validation.js';
import { isReferencedRowError, isSeatTakenError } from '../src/utils/errors.js';

// ── helpers ────────────────────────────────────────────────────────────────

// The handlers import the pool, so the process can only exit once it is closed
after(async () => {
    await pool.end();
});

function mockRes() {
    const out = { statusCode: 200, body: null };
    return {
        out,
        status(code) { out.statusCode = code; return this; },
        json(payload) { out.body = payload; return this; },
    };
}

const PASSENGER = { user_id: 7, full_name: 'Test Passenger', national_id: '29901011234567' };

const callCreate = async (body) => {
    const res = mockRes();
    await createBookingHandler({ body, user: PASSENGER }, res);
    return res.out;
};

const validBody = (patch = {}) => ({
    journey_id: 1,
    seats: [{ seat_id: 11, passenger_name: 'Nour Hassan', passenger_national_id: '29901011234567' }],
    payment_method: 'credit_card',
    payment_transaction_id: 'TXN-1',
    ...patch,
});

// ── validators ─────────────────────────────────────────────────────────────

test('toPositiveInt accepts integer ids only', () => {
    assert.equal(toPositiveInt(11), 11);
    assert.equal(toPositiveInt('11'), 11);
    for (const bad of ['11abc', 1.5, 0, -3, '', null, undefined, [11], true]) {
        assert.equal(toPositiveInt(bad), null, `expected null for ${String(bad)}`);
    }
});

test('clipText trims, caps the length and rejects non-strings', () => {
    assert.equal(clipText('  Nour  '), 'Nour');
    assert.equal(clipText('x'.repeat(60), 50).length, 50);
    assert.equal(clipText(123), '');
    assert.equal(clipText({ name: 'x' }), '');
});

test('error helpers recognise a taken seat and a referenced row', () => {
    const dup = (text) => ({ code: 'ER_DUP_ENTRY', sqlMessage: text });
    assert.equal(isSeatTakenError(dup("Duplicate entry '1:5' for key 'ticket.uq_active_seat_journey'")), true);
    assert.equal(isSeatTakenError(dup("Duplicate entry '5-1' for key 'uq_seat_journey'")), true);
    assert.equal(isSeatTakenError(dup("Duplicate entry 'a@b.c' for key 'users.email'")), false);
    assert.equal(isSeatTakenError(new Error('ER_DUP_ENTRY')), false);
    assert.equal(isReferencedRowError({ errno: 1451 }), true);
    assert.equal(isReferencedRowError({ errno: 1062 }), false);
});

// ── users ──────────────────────────────────────────────────────────────────

test('sanitizeUser removes the password hash and the one-time code', () => {
    const safe = sanitizeUser({
        user_id: 3,
        full_name: 'Nour Hassan',
        role: 'passenger',
        password_hash: '$2a$10$secret',
        OTPCode: '123456',
        OTPCodeExpiryDate: 1760000000000,
    });
    assert.deepEqual(safe, { user_id: 3, full_name: 'Nour Hassan', role: 'passenger' });
    assert.equal(sanitizeUser(undefined), undefined);
});

// ── booking request validation ─────────────────────────────────────────────

test('normalizeSeats falls back to the account holder and flags bad seat ids', () => {
    const seats = normalizeSeats(
        { seat_ids: ['4', 'x', 0] },
        { ...PASSENGER, national_id: null }
    );
    assert.deepEqual(seats.map((s) => s.seat_id), [4, null, null]);
    assert.equal(seats[0].passenger_name, 'Test Passenger');
    assert.equal(seats[0].passenger_national_id, 'ID-AUTO-7-4');
    assert.equal(normalizeSeats({}, PASSENGER), null);
});

test('createBookingHandler rejects requests that must not reach the database', async () => {
    const cases = [
        [validBody({ payment_method: 'bitcoin' }), 400],
        [validBody({ payment_transaction_id: '' }), 400],
        [validBody({ payment_transaction_id: 'x'.repeat(151) }), 400],
        // A booking without seats or journey is not a booking
        [validBody({ journey_id: undefined, seats: undefined }), 400],
        [validBody({ seats: [] }), 400],
        [validBody({ journey_id: '1abc' }), 400],
        [validBody({ seats: [{ seat_id: 'abc' }] }), 400],
        [validBody({ seats: [{ seat_id: 1.5 }] }), 400],
        [validBody({ seats: [{ seat_id: 11 }, { seat_id: 11 }] }), 400],
    ];
    for (const [body, expected] of cases) {
        const out = await callCreate(body);
        assert.equal(out.statusCode, expected, JSON.stringify(body));
        assert.equal(out.body.success, false);
        assert.ok(out.body.message);
    }
});
