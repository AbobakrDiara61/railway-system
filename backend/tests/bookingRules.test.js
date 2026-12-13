// Unit tests: booking rules (services/bookingRules.js) — FR-09, FR-11, UO-10.
// [EP] equivalence partitioning, [BVA] boundary value analysis, [DT] decision table.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    parseSeats, assertJourneyBookable, assertCancellable, MAX_SEATS_PER_BOOKING,
} from '../src/services/bookingRules.js';

const NOW = new Date('2026-12-13T10:00:00');
const seat = (id, extra = {}) => ({ seat_id: id, passenger_name: ' Mona Ali ', passenger_national_id: '29901011234567', ...extra });
const seats = (n) => Array.from({ length: n }, (_, i) => seat(i + 1));
const status = (fn) => { try { fn(); return 'ok'; } catch (err) { return err.statusCode; } };

test('UT-BKG-01 [BVA] seat count: 0 rejected, 1 and 10 accepted, 11 rejected', () => {
    assert.equal(status(() => parseSeats([])), 400);
    assert.equal(parseSeats(seats(1)).length, 1);
    assert.equal(parseSeats(seats(MAX_SEATS_PER_BOOKING)).length, 10);
    assert.equal(status(() => parseSeats(seats(MAX_SEATS_PER_BOOKING + 1))), 400);
});

test('UT-BKG-02 [EP] a seat listed twice counts once, so 11 entries with one duplicate is valid', () => {
    const list = [...seats(10), seat(10)];
    assert.equal(parseSeats(list).length, 10);
});

test('UT-BKG-03 [EP] seat list type: missing, null and non-array are invalid partitions', () => {
    for (const bad of [undefined, null, 'seat 1', { seat_id: 1 }]) assert.equal(status(() => parseSeats(bad)), 400);
});

test('UT-BKG-04 [EP] passenger fields: missing name, bad national ID, bad seat id are rejected', () => {
    assert.equal(status(() => parseSeats([seat(1, { passenger_name: '  ' })])), 400);
    assert.equal(status(() => parseSeats([seat(1, { passenger_national_id: '123' })])), 400);
    assert.equal(status(() => parseSeats([seat(0)])), 400);
    assert.equal(status(() => parseSeats([seat('abc')])), 400);
    assert.equal(status(() => parseSeats([seat(2.5)])), 400);
});

test('UT-BKG-05 [EP] valid seats are normalised (numbers, trimmed text)', () => {
    assert.deepEqual(parseSeats([seat('12')]), [{ seat_id: 12, passenger_name: 'Mona Ali', passenger_national_id: '29901011234567' }]);
});

test('UT-BKG-06 [DT] journey open for booking: journey status × departure time × train status', () => {
    const future = '2026-12-14T08:00:00';
    const past = '2026-12-12T08:00:00';
    // [rule, journey status, departure, train status, expected]
    const table = [
        ['R1', 'scheduled', future, 'active',      'ok'],
        ['R2', 'scheduled', future, 'delayed',     'ok'],
        ['R3', 'scheduled', future, 'maintenance', 400],
        ['R4', 'scheduled', future, 'inactive',    400],
        ['R5', 'scheduled', past,   'active',      400],
        ['R6', 'active',    future, 'active',      400],
        ['R7', 'completed', past,   'active',      400],
        ['R8', 'cancelled', future, 'active',      400],
    ];
    for (const [rule, js, dep, ts, expected] of table)
        assert.equal(status(() => assertJourneyBookable({ status: js, departure_date_time: dep, train_status: ts }, NOW)), expected, rule);
});

test('UT-BKG-07 [BVA] booking closes exactly at departure: 1 minute before is open, at departure is closed', () => {
    const journey = (dep) => ({ status: 'scheduled', departure_date_time: dep, train_status: 'active' });
    assert.equal(status(() => assertJourneyBookable(journey(new Date(NOW.getTime() + 60_000)), NOW)), 'ok');
    assert.equal(status(() => assertJourneyBookable(journey(NOW), NOW)), 400);
});

test('UT-BKG-08 [DT] cancellation: booking state × who asks × departure (FR-11, UO-10)', () => {
    const passenger = { user_id: 5, role: 'passenger' };
    const admin = { user_id: 1, role: 'admin' };
    const mine = { booking_id: 9, user_id: 5, status: 'confirmed' };
    const future = '2026-12-14T08:00:00';
    const past = '2026-12-12T08:00:00';
    // [rule, booking, user, departure, expected]
    const table = [
        ['R1', null,                                 passenger, future, 404],
        ['R2', { ...mine, user_id: 6 },              passenger, future, 404], // not yours = same 404
        ['R3', { ...mine, status: 'cancelled' },     passenger, future, 400],
        ['R4', mine,                                 passenger, past,   400],
        ['R5', mine,                                 passenger, future, 'ok'],
        ['R6', { ...mine, user_id: 6 },              admin,     future, 'ok'],
        ['R7', mine,                                 admin,     past,   'ok'],
        ['R8', { ...mine, status: 'cancelled' },     admin,     future, 400],
    ];
    for (const [rule, booking, user, departure, expected] of table)
        assert.equal(status(() => assertCancellable({ booking, user, departure, now: NOW })), expected, rule);
});

test('UT-BKG-09 [BVA] passenger cancellation closes at departure time', () => {
    const args = (departure) => ({ booking: { user_id: 5, status: 'confirmed' }, user: { user_id: 5, role: 'passenger' }, departure, now: NOW });
    assert.equal(status(() => assertCancellable(args(new Date(NOW.getTime() + 1000)))), 'ok');
    assert.equal(status(() => assertCancellable(args(NOW))), 400);
});
